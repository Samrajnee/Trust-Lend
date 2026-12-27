import { generateKeyPairSync } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { requireService, signServiceToken, signToken, verifyServiceToken, verifyToken } from "../src/auth";

function makeKeys() {
  return generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
}

function fakeReq(token?: string) {
  return {
    header: (name: string) => (name.toLowerCase() === "authorization" && token ? `Bearer ${token}` : undefined),
  } as unknown as Request;
}
const fakeRes = () => ({ locals: {} }) as unknown as Response;

describe("service tokens", () => {
  it("round-trips the calling service name", async () => {
    const k = makeKeys();
    const token = await signServiceToken(k.privateKey, "lending");
    expect(await verifyServiceToken(k.publicKey, token)).toEqual({ service: "lending" });
  });

  it("carries role service and lasts five minutes", async () => {
    const k = makeKeys();
    const token = await signServiceToken(k.privateKey, "lending");
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    expect(payload.role).toBe("service");
    expect(payload.exp - payload.iat).toBe(300);
  });

  it("is refused by user verification with 403", async () => {
    const k = makeKeys();
    const token = await signServiceToken(k.privateKey, "lending");
    await expect(verifyToken(k.publicKey, token)).rejects.toMatchObject({ status: 403 });
  });

  it("is refused when a user token is used as a service token, with 403", async () => {
    const k = makeKeys();
    const token = await signToken(k.privateKey, { id: "u1", role: "applicant" });
    await expect(verifyServiceToken(k.publicKey, token)).rejects.toMatchObject({ status: 403 });
  });

  it("is refused when signed with another key, with 401", async () => {
    const a = makeKeys();
    const b = makeKeys();
    const token = await signServiceToken(a.privateKey, "lending");
    await expect(verifyServiceToken(b.publicKey, token)).rejects.toMatchObject({ status: 401 });
  });
});

describe("requireService middleware", () => {
  it("lets an allowed caller through and records it", async () => {
    const k = makeKeys();
    const token = await signServiceToken(k.privateKey, "lending");
    const next = vi.fn() as unknown as NextFunction;
    const res = fakeRes();
    await requireService(k.publicKey, ["lending"])(fakeReq(token), res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.locals.service).toEqual({ service: "lending" });
  });

  it("refuses a valid service that is not on the list, with 403", async () => {
    const k = makeKeys();
    const token = await signServiceToken(k.privateKey, "consent");
    const next = vi.fn() as unknown as NextFunction;
    await expect(requireService(k.publicKey, ["lending"])(fakeReq(token), fakeRes(), next)).rejects.toMatchObject({
      status: 403,
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("refuses a missing token with 401", async () => {
    const k = makeKeys();
    const next = vi.fn() as unknown as NextFunction;
    await expect(requireService(k.publicKey, ["lending"])(fakeReq(), fakeRes(), next)).rejects.toMatchObject({
      status: 401,
    });
  });
});