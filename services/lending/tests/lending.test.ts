import { generateKeyPairSync, randomUUID } from "node:crypto";
import { AppError, signServiceToken, signToken } from "@trustlend/common";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { Application, ApplicationRepo, FeaturesResult, ScoreResult, Txn } from "../src/types";

const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const OFFICER = "33333333-3333-4333-8333-333333333333";
const CONSENT_ID = "44444444-4444-4444-8444-444444444444";

const TXNS: Txn[] = ["06", "07", "08", "09", "10", "11"].flatMap((m) => [
  { date: `2026-${m}-05`, amountPaise: 5_000_000, balancePaise: 6_000_000, category: "salary" },
  { date: `2026-${m}-10`, amountPaise: -2_000_000, balancePaise: 4_000_000, category: "rent" },
]);
const FEATURES: FeaturesResult = { avgMonthlyIncomePaise: 5_000_000, incomeStability: 1, surplusRatio: 0.4, lowBalanceDays: 0 };
const SCORE: ScoreResult = { score: 720, riskBand: "medium", confidence: 0.82, reasons: [] };

function memoryRepo(): ApplicationRepo & { rows: Application[] } {
  const rows: Application[] = [];
  return {
    rows,
    async create(a) {
      rows.push(a);
    },
    async findById(id) {
      return rows.find((r) => r.id === id) ?? null;
    },
    async listByUser(userId) {
      return rows.filter((r) => r.userId === userId);
    },
    async listByStatus(status) {
      return rows.filter((r) => r.status === status);
    },
    async decide(id, status, officerId, reason, at) {
      const r = rows.find((x) => x.id === id);
      if (!r || r.status !== "PENDING_OFFICER") return null;
      r.status = status;
      r.decidedBy = officerId;
      r.decisionReason = reason;
      r.decidedAt = at;
      return r;
    },
  };
}

function setup() {
  const repo = memoryRepo();
  const owner: { id: string | null } = { id: null };
  const consent = { statement: vi.fn(async (_id: string, _c: string, userId: string) => ({ userId: owner.id ?? userId, transactions: TXNS })) };
  const scoring = { features: vi.fn(async () => FEATURES), score: vi.fn(async () => SCORE) };
  const emitAudit = vi.fn(async () => true);
  const app = createApp({ repo, consent, scoring, publicKeyPem: keys.publicKey, now: () => new Date("2026-12-29T10:00:00.000Z"), emitAudit });
  return { app, repo, consent, scoring, emitAudit, owner };
}
type Ctx = ReturnType<typeof setup>;

const asUser = (role: "applicant" | "officer" | "admin", id = USER_A) => signToken(keys.privateKey, { id, role });
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
const quoteBody = { consentId: CONSENT_ID, amountPaise: 5_000_000, tenureMonths: 12 };
const applyBody = { ...quoteBody, planType: "equal" };

async function apply(ctx: Ctx, body: object = applyBody, id = USER_A) {
  return request(ctx.app).post("/applications").set(bearer(await asUser("applicant", id))).send(body);
}

describe("lending: quotes", () => {
  it("health returns ok", async () => {
    expect((await request(setup().app).get("/health")).body).toEqual({ status: "ok", service: "lending" });
  });

  it("returns both plans without saving anything", async () => {
    const ctx = setup();
    const res = await request(ctx.app).post("/quotes").set(bearer(await asUser("applicant"))).send(quoteBody);
    expect(res.status).toBe(200);
    expect(res.body.assessment.plans.equal.schedule).toHaveLength(12);
    expect(res.body.assessment.plans.income_cycle.affordable).toBe(true);
    expect(ctx.repo.rows).toHaveLength(0);
    expect(ctx.consent.statement).toHaveBeenCalledWith(CONSENT_ID, expect.any(String), USER_A);
  });

  it("rejects an amount outside the allowed range", async () => {
    const res = await request(setup().app).post("/quotes").set(bearer(await asUser("applicant"))).send({ ...quoteBody, amountPaise: 500 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("refuses a consent that belongs to someone else", async () => {
    const ctx = setup();
    ctx.owner.id = USER_B;
    const res = await request(ctx.app).post("/quotes").set(bearer(await asUser("applicant"))).send(quoteBody);
    expect(res.status).toBe(403);
  });

  it("passes on an inactive consent", async () => {
    const ctx = setup();
    ctx.consent.statement.mockRejectedValueOnce(new AppError(403, "CONSENT_NOT_ACTIVE", "Consent is not active"));
    const res = await request(ctx.app).post("/quotes").set(bearer(await asUser("applicant"))).send(quoteBody);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CONSENT_NOT_ACTIVE");
  });

  it("refuses other roles and service tokens", async () => {
    const ctx = setup();
    expect((await request(ctx.app).post("/quotes").send(quoteBody)).status).toBe(401);
    expect((await request(ctx.app).post("/quotes").set(bearer(await asUser("officer"))).send(quoteBody)).status).toBe(403);
    const svc = await signServiceToken(keys.privateKey, "marketplace");
    expect((await request(ctx.app).post("/quotes").set(bearer(svc)).send(quoteBody)).status).toBe(403);
  });
});

describe("lending: applications", () => {
  it("saves an application for an officer and audits it", async () => {
    const ctx = setup();
    const res = await apply(ctx);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("PENDING_OFFICER");
    expect(ctx.repo.rows).toHaveLength(1);
    expect(ctx.emitAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "loan.application_submitted", actorId: USER_A }));
  });

  it("refuses an unaffordable application and saves nothing", async () => {
    const ctx = setup();
    const res = await apply(ctx, { ...applyBody, amountPaise: 50_000_000 });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("NOT_AFFORDABLE");
    expect(ctx.repo.rows).toHaveLength(0);
  });

  it("allows only one open application per person", async () => {
    const ctx = setup();
    await apply(ctx);
    const second = await apply(ctx);
    expect(second.status).toBe(409);
    expect((await apply(ctx, applyBody, USER_B)).status).toBe(201);
  });

  it("shows applicants only their own applications", async () => {
    const ctx = setup();
    const id = (await apply(ctx)).body.id as string;
    const mine = await request(ctx.app).get("/applications").set(bearer(await asUser("applicant")));
    expect(mine.body.applications).toHaveLength(1);
    expect((await request(ctx.app).get(`/applications/${id}`).set(bearer(await asUser("applicant", USER_B)))).status).toBe(404);
    const officer = await request(ctx.app).get(`/applications/${id}`).set(bearer(await asUser("officer", OFFICER)));
    expect(officer.status).toBe(200);
    expect(officer.body.userId).toBe(USER_A);
  });

  it("returns 404 for a malformed id", async () => {
    const res = await request(setup().app).get("/applications/nope").set(bearer(await asUser("applicant")));
    expect(res.status).toBe(404);
  });
});

describe("lending: officer decisions", () => {
  it("lists the queue for officers only", async () => {
    const ctx = setup();
    await apply(ctx);
    const forApplicant = await request(ctx.app).get("/officer/applications").set(bearer(await asUser("applicant")));
    expect(forApplicant.status).toBe(403);
    const forOfficer = await request(ctx.app).get("/officer/applications").set(bearer(await asUser("officer", OFFICER)));
    expect(forOfficer.body.applications).toHaveLength(1);
    const approved = await request(ctx.app).get("/officer/applications?status=APPROVED").set(bearer(await asUser("officer", OFFICER)));
    expect(approved.body.applications).toHaveLength(0);
  });

  it("approves with a written reason, audits it, and shows the applicant the decision", async () => {
    const ctx = setup();
    const id = (await apply(ctx)).body.id as string;
    const res = await request(ctx.app)
      .post(`/applications/${id}/decision`)
      .set(bearer(await asUser("officer", OFFICER)))
      .send({ decision: "approve", reason: "Steady income and a low repayment share." });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("APPROVED");
    expect(ctx.emitAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "loan.approved", actorId: OFFICER }));
    const view = await request(ctx.app).get(`/applications/${id}`).set(bearer(await asUser("applicant")));
    expect(view.body.decision.reason).toContain("Steady income");
  });

  it("rejects with a reason and audits it", async () => {
    const ctx = setup();
    const id = (await apply(ctx)).body.id as string;
    const res = await request(ctx.app)
      .post(`/applications/${id}/decision`)
      .set(bearer(await asUser("officer", OFFICER)))
      .send({ decision: "reject", reason: "Statement shows irregular recent activity." });
    expect(res.body.status).toBe("REJECTED");
    expect(ctx.emitAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "loan.rejected" }));
  });

  it("needs a reason of at least ten characters", async () => {
    const ctx = setup();
    const id = (await apply(ctx)).body.id as string;
    const res = await request(ctx.app)
      .post(`/applications/${id}/decision`)
      .set(bearer(await asUser("officer", OFFICER)))
      .send({ decision: "approve", reason: "ok" });
    expect(res.status).toBe(400);
  });

  it("will not decide twice, and applicants cannot decide", async () => {
    const ctx = setup();
    const id = (await apply(ctx)).body.id as string;
    const send = async (role: "officer" | "applicant") =>
      request(ctx.app)
        .post(`/applications/${id}/decision`)
        .set(bearer(await asUser(role, role === "officer" ? OFFICER : USER_A)))
        .send({ decision: "approve", reason: "Looks fine to me, thanks." });
    expect((await send("applicant")).status).toBe(403);
    expect((await send("officer")).status).toBe(200);
    expect((await send("officer")).status).toBe(409);
  });
});