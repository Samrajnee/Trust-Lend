import { createPrivateKey, createPublicKey } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { AppError } from "./errors";

export const JWT_ISSUER = "trustlend-identity";
export const JWT_AUDIENCE = "trustlend";
export const SERVICE_TOKEN_SECONDS = 300;

export type Role = "applicant" | "officer" | "admin" | "lender";
export interface AuthUser {
  id: string;
  role: Role;
}
export interface ServiceCaller {
  service: string;
}
const ROLES: Role[] = ["applicant", "officer", "admin", "lender"];

/** Keys live in .env as base64 of the PEM text (one line, no newline problems). */
export function pemFromB64(b64: string): string {
  return Buffer.from(b64, "base64").toString("utf8");
}

export async function signToken(privateKeyPem: string, user: AuthUser, expiresIn = "1h"): Promise<string> {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "RS256" })
    .setSubject(user.id)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(createPrivateKey(privateKeyPem));
}

/** A short-lived token that identifies a calling service. Only identity should call this. */
export async function signServiceToken(
  privateKeyPem: string,
  service: string,
  expiresInSeconds = SERVICE_TOKEN_SECONDS,
): Promise<string> {
  return new SignJWT({ role: "service" })
    .setProtectedHeader({ alg: "RS256" })
    .setSubject(service)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${expiresInSeconds}s`)
    .sign(createPrivateKey(privateKeyPem));
}

async function verifyJwt(publicKeyPem: string, token: string): Promise<JWTPayload> {
  try {
    const { payload } = await jwtVerify(token, createPublicKey(publicKeyPem), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ["RS256"],
    });
    return payload;
  } catch {
    throw new AppError(401, "UNAUTHORIZED", "Invalid or expired token");
  }
}

/** Verifies a USER token. A valid service token is refused with 403. */
export async function verifyToken(publicKeyPem: string, token: string): Promise<AuthUser> {
  const payload = await verifyJwt(publicKeyPem, token);
  if (payload.role === "service") {
    throw new AppError(403, "FORBIDDEN", "Service tokens cannot call this endpoint");
  }
  const role = payload.role as Role;
  if (!payload.sub || !ROLES.includes(role)) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid or expired token");
  }
  return { id: payload.sub, role };
}

/** Verifies a SERVICE token. A valid user token is refused with 403. */
export async function verifyServiceToken(publicKeyPem: string, token: string): Promise<ServiceCaller> {
  const payload = await verifyJwt(publicKeyPem, token);
  if (payload.role !== "service") {
    throw new AppError(403, "FORBIDDEN", "Only service tokens can call this endpoint");
  }
  if (!payload.sub) throw new AppError(401, "UNAUTHORIZED", "Invalid or expired token");
  return { service: payload.sub };
}

function bearerToken(req: Request): string {
  const header = req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new AppError(401, "UNAUTHORIZED", "Missing bearer token");
  return token;
}

/** Express middleware for public routes. Puts the user in res.locals.user. */
export function requireAuth(publicKeyPem: string, roles?: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = await verifyToken(publicKeyPem, bearerToken(req));
    if (roles && !roles.includes(user.role)) throw new AppError(403, "FORBIDDEN", "Role not allowed");
    res.locals.user = user;
    next();
  };
}

/** Express middleware for /internal routes. Puts the caller in res.locals.service. */
export function requireService(publicKeyPem: string, allowedCallers: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const caller = await verifyServiceToken(publicKeyPem, bearerToken(req));
    if (!allowedCallers.includes(caller.service)) {
      throw new AppError(403, "FORBIDDEN", "This service is not allowed to call this endpoint");
    }
    res.locals.service = caller;
    next();
  };
}