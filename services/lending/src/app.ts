import { randomUUID } from "node:crypto";
import {
  AppError,
  correlationMiddleware,
  emitAuditEvent,
  errorHandler,
  notFoundHandler,
  requireAuth,
  type AuthUser,
} from "@trustlend/common";
import { addMonthsClamped } from "@trustlend/finance";
import express from "express";
import { z } from "zod";
import { POLICY, assess } from "./policy";
import type { Application, ApplicationRepo, Assessment, ConsentGateway, ScoringGateway } from "./types";

export interface AppDeps {
  repo: ApplicationRepo;
  consent: ConsentGateway;
  scoring: ScoringGateway;
  publicKeyPem: string;
  now?: () => Date;
  emitAudit?: typeof emitAuditEvent;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

const quoteShape = {
  consentId: z.uuid(),
  amountPaise: z.number().int().min(POLICY.minAmountPaise).max(POLICY.maxAmountPaise),
  tenureMonths: z.number().int().min(POLICY.minTenureMonths).max(POLICY.maxTenureMonths),
};
const quoteSchema = z.strictObject(quoteShape);
const applySchema = z.strictObject({ ...quoteShape, planType: z.enum(["equal", "income_cycle"]) });
const statusQuery = z.object({ status: z.enum(["PENDING_OFFICER", "APPROVED", "REJECTED"]).default("PENDING_OFFICER") });
const decisionSchema = z.strictObject({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().min(10).max(500),
});

const applicantView = (a: Application) => ({
  id: a.id,
  status: a.status,
  amountPaise: a.amountPaise,
  tenureMonths: a.tenureMonths,
  planType: a.planType,
  assessment: a.assessment,
  decision: a.decidedAt ? { reason: a.decisionReason, decidedAt: a.decidedAt } : null,
  createdAt: a.createdAt,
});
const officerView = (a: Application) => ({ ...applicantView(a), userId: a.userId, consentId: a.consentId, decidedBy: a.decidedBy });

export function createApp(deps: AppDeps) {
  const clock = deps.now ?? (() => new Date());
  const emit = deps.emitAudit ?? emitAuditEvent;
  const isUuid = (v: string) => z.uuid().safeParse(v).success;

  async function runAssessment(user: AuthUser, body: z.infer<typeof quoteSchema>, correlationId: string): Promise<Assessment> {
    const statement = await deps.consent.statement(body.consentId, correlationId, user.id);
    if (statement.userId !== user.id) throw new AppError(403, "FORBIDDEN", "This consent belongs to another user");
    if (statement.transactions.length === 0) throw new AppError(422, "NOT_ENOUGH_DATA", "The bank statement has no transactions");
    const features = await deps.scoring.features(statement.transactions, correlationId, user.id);
    const score = await deps.scoring.score(user.id, features, correlationId, user.id);
    try {
      return assess({
        transactions: statement.transactions,
        features,
        score,
        amountPaise: body.amountPaise,
        tenureMonths: body.tenureMonths,
        firstDueDate: addMonthsClamped(ymd(clock()), 1),
      });
    } catch (e) {
      if (e instanceof RangeError) throw new AppError(422, "PLAN_NOT_POSSIBLE", e.message);
      throw e;
    }
  }

  async function findFor(id: string, user: AuthUser): Promise<Application> {
    const a = isUuid(id) ? await deps.repo.findById(id) : null;
    // Another applicant's application looks the same as one that does not exist.
    if (!a || (user.role === "applicant" && a.userId !== user.id)) throw new AppError(404, "NOT_FOUND", "Application not found");
    return a;
  }

  const app = express();
  app.use(correlationMiddleware);
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "lending" });
  });

  app.post("/quotes", requireAuth(deps.publicKeyPem, ["applicant"]), async (req, res) => {
    const user = res.locals.user as AuthUser;
    const body = quoteSchema.parse(req.body);
    const assessment = await runAssessment(user, body, String(res.locals.correlationId));
    res.json({ amountPaise: body.amountPaise, tenureMonths: body.tenureMonths, assessment });
  });

  app.post("/applications", requireAuth(deps.publicKeyPem, ["applicant"]), async (req, res) => {
    const user = res.locals.user as AuthUser;
    const correlationId = String(res.locals.correlationId);
    const body = applySchema.parse(req.body);
    const open = (await deps.repo.listByUser(user.id)).find((a) => a.status === "PENDING_OFFICER");
    if (open) throw new AppError(409, "CONFLICT", "You already have an application waiting for an officer");

    const assessment = await runAssessment(user, body, correlationId);
    if (!assessment.plans[body.planType].affordable) {
      throw new AppError(
        422,
        "NOT_AFFORDABLE",
        `This plan is not affordable. The most you can borrow on these terms is ${assessment.maxAffordableAmountPaise} paise.`,
      );
    }
    const application: Application = {
      id: randomUUID(),
      userId: user.id,
      consentId: body.consentId,
      amountPaise: body.amountPaise,
      tenureMonths: body.tenureMonths,
      planType: body.planType,
      status: "PENDING_OFFICER",
      assessment,
      decidedBy: null,
      decisionReason: null,
      decidedAt: null,
      createdAt: clock().toISOString(),
    };
    await deps.repo.create(application);
    void emit({
      service: "lending",
      action: "loan.application_submitted",
      actorId: user.id,
      correlationId,
      payload: {
        applicationId: application.id,
        amountPaise: application.amountPaise,
        tenureMonths: application.tenureMonths,
        planType: application.planType,
        riskBand: assessment.score.riskBand,
      },
    });
    res.status(201).json(applicantView(application));
  });

  app.get("/applications", requireAuth(deps.publicKeyPem, ["applicant"]), async (_req, res) => {
    const user = res.locals.user as AuthUser;
    const all = await deps.repo.listByUser(user.id);
    res.json({ applications: all.map(applicantView) });
  });

  app.get("/applications/:id", requireAuth(deps.publicKeyPem, ["applicant", "officer", "admin"]), async (req, res) => {
    const user = res.locals.user as AuthUser;
    const a = await findFor(req.params.id, user);
    res.json(user.role === "applicant" ? applicantView(a) : officerView(a));
  });

  app.get("/officer/applications", requireAuth(deps.publicKeyPem, ["officer", "admin"]), async (req, res) => {
    const { status } = statusQuery.parse(req.query);
    const list = await deps.repo.listByStatus(status);
    res.json({ applications: list.map(officerView) });
  });

  app.post("/applications/:id/decision", requireAuth(deps.publicKeyPem, ["officer"]), async (req, res) => {
    const officer = res.locals.user as AuthUser;
    const correlationId = String(res.locals.correlationId);
    const body = decisionSchema.parse(req.body);
    const existing = await findFor(req.params.id, officer);
    if (existing.status !== "PENDING_OFFICER") throw new AppError(409, "CONFLICT", "This application has already been decided");
    const status = body.decision === "approve" ? "APPROVED" : "REJECTED";
    const updated = await deps.repo.decide(existing.id, status, officer.id, body.reason, clock().toISOString());
    if (!updated) throw new AppError(409, "CONFLICT", "This application has already been decided");
    void emit({
      service: "lending",
      action: status === "APPROVED" ? "loan.approved" : "loan.rejected",
      actorId: officer.id,
      correlationId,
      payload: { applicationId: updated.id, amountPaise: updated.amountPaise, tenureMonths: updated.tenureMonths },
    });
    res.json(officerView(updated));
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}