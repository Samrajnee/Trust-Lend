import { randomUUID } from "node:crypto";
import {
  AppError,
  correlationMiddleware,
  emitAuditEvent,
  errorHandler,
  notFoundHandler,
  requireAuth,
  requireService,
  type AuthUser,
} from "@trustlend/common";
import express from "express";
import { z } from "zod";
import type { OnboardingRepo, Organisation } from "./types";

export interface AppDeps {
  repo: OnboardingRepo;
  publicKeyPem: string;
  now?: () => Date;
  emitAudit?: typeof emitAuditEvent;
}

const registerSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  kind: z.enum(["bank", "institution", "individual"]),
  acceptDeclarations: z.literal(true),
});
const decisionSchema = z.strictObject({
  decision: z.enum(["verify", "reject"]),
  reason: z.string().trim().min(10).max(500),
});
const statusQuery = z.object({ status: z.enum(["PENDING", "VERIFIED", "REJECTED"]).default("PENDING") });

const orgView = (o: Organisation) => ({
  id: o.id,
  name: o.name,
  kind: o.kind,
  status: o.status,
  createdAt: o.createdAt,
  decision: o.decidedAt ? { reason: o.decisionReason, decidedAt: o.decidedAt } : null,
});
const adminView = (o: Organisation) => ({
  ...orgView(o),
  ownerUserId: o.ownerUserId,
  declarationsAcceptedAt: o.declarationsAcceptedAt,
});

export function createApp(deps: AppDeps) {
  const clock = deps.now ?? (() => new Date());
  const emit = deps.emitAudit ?? emitAuditEvent;
  const isUuid = (v: string) => z.uuid().safeParse(v).success;

  const app = express();
  app.use(correlationMiddleware);
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "lender-onboarding" });
  });

  app.post("/organisations", requireAuth(deps.publicKeyPem, ["lender"]), async (req, res) => {
    const user = res.locals.user as AuthUser;
    const body = registerSchema.parse(req.body);
    if (await deps.repo.findByOwner(user.id)) throw new AppError(409, "CONFLICT", "You already have an organisation");
    const at = clock().toISOString();
    const org: Organisation = {
      id: randomUUID(),
      name: body.name,
      kind: body.kind,
      status: "PENDING",
      ownerUserId: user.id,
      declarationsAcceptedAt: at,
      createdAt: at,
      decidedAt: null,
      decidedBy: null,
      decisionReason: null,
    };
    await deps.repo.createOrganisation(org);
    void emit({
      service: "lender-onboarding",
      action: "lenderonboarding.organisation_registered",
      actorId: user.id,
      correlationId: String(res.locals.correlationId),
      payload: { organisationId: org.id, kind: org.kind },
    });
    res.status(201).json(orgView(org));
  });

  app.get("/organisations/mine", requireAuth(deps.publicKeyPem, ["lender"]), async (_req, res) => {
    const user = res.locals.user as AuthUser;
    const org = await deps.repo.findByOwner(user.id);
    if (!org) throw new AppError(404, "NOT_FOUND", "You do not have an organisation yet");
    res.json(orgView(org));
  });

  app.get("/admin/organisations", requireAuth(deps.publicKeyPem, ["admin"]), async (req, res) => {
    const { status } = statusQuery.parse(req.query);
    const orgs = await deps.repo.listByStatus(status, 100);
    res.json({ organisations: orgs.map(adminView) });
  });

  app.post("/admin/organisations/:id/decision", requireAuth(deps.publicKeyPem, ["admin"]), async (req, res) => {
    const user = res.locals.user as AuthUser;
    const id = req.params.id;
    const body = decisionSchema.parse(req.body);
    const org = isUuid(id) ? await deps.repo.findOrganisation(id) : null;
    if (!org) throw new AppError(404, "NOT_FOUND", "Organisation not found");
    const status = body.decision === "verify" ? "VERIFIED" : "REJECTED";
    const done = await deps.repo.decide(org.id, status, user.id, body.reason, clock().toISOString());
    if (!done) throw new AppError(409, "CONFLICT", "This organisation has already been decided");
    void emit({
      service: "lender-onboarding",
      action: status === "VERIFIED" ? "lenderonboarding.organisation_verified" : "lenderonboarding.organisation_rejected",
      actorId: user.id,
      correlationId: String(res.locals.correlationId),
      payload: { organisationId: org.id },
    });
    const updated = await deps.repo.findOrganisation(org.id);
    res.json(adminView(updated ?? org));
  });

  // Internal routes: service tokens only (see contracts/conventions.md, section 6).
  app.get("/internal/organisations/:id", requireService(deps.publicKeyPem, ["marketplace"]), async (req, res) => {
    const id = req.params.id;
    const org = isUuid(id) ? await deps.repo.findOrganisation(id) : null;
    if (!org) throw new AppError(404, "NOT_FOUND", "Organisation not found");
    res.json({ id: org.id, name: org.name, kind: org.kind, status: org.status });
  });

  app.get("/internal/users/:userId/organisation", requireService(deps.publicKeyPem, ["marketplace"]), async (req, res) => {
    const userId = req.params.userId;
    const org = isUuid(userId) ? await deps.repo.findByOwner(userId) : null;
    if (!org) throw new AppError(404, "NOT_FOUND", "This user does not have an organisation");
    res.json({ userId, organisationId: org.id, name: org.name, kind: org.kind, organisationStatus: org.status });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
