import { generateKeyPairSync, randomUUID } from "node:crypto";
import { AppError, signServiceToken, signToken } from "@trustlend/common";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { OnboardingRepo, Organisation } from "../src/types";

const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const LENDER_A = "11111111-1111-4111-8111-111111111111";
const LENDER_B = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";

function memoryRepo(): OnboardingRepo {
  const orgs: Organisation[] = [];
  return {
    async createOrganisation(org) {
      if (orgs.some((o) => o.ownerUserId === org.ownerUserId)) {
        throw new AppError(409, "CONFLICT", "You already have an organisation");
      }
      orgs.push({ ...org });
    },
    async findOrganisation(id) {
      const o = orgs.find((x) => x.id === id);
      return o ? { ...o } : null;
    },
    async findByOwner(userId) {
      const o = orgs.find((x) => x.ownerUserId === userId);
      return o ? { ...o } : null;
    },
    async listByStatus(status, limit) {
      return orgs.filter((o) => o.status === status).slice(0, limit).map((o) => ({ ...o }));
    },
    async decide(id, status, decidedBy, reason, at) {
      const o = orgs.find((x) => x.id === id);
      if (!o || o.status !== "PENDING") return false;
      o.status = status;
      o.decidedBy = decidedBy;
      o.decisionReason = reason;
      o.decidedAt = at;
      return true;
    },
  };
}

function setup() {
  const clock = new Date("2027-01-02T10:00:00.000Z");
  const repo = memoryRepo();
  const emitAudit = vi.fn(async () => true);
  const app = createApp({ repo, publicKeyPem: keys.publicKey, now: () => clock, emitAudit });
  return { app, emitAudit };
}
type Ctx = ReturnType<typeof setup>;

const token = (role: "lender" | "admin" | "applicant", id: string) => signToken(keys.privateKey, { id, role });
const service = (name: string) => signServiceToken(keys.privateKey, name);
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
const orgBody = { name: "Demo Finance Ltd", kind: "institution", acceptDeclarations: true };

async function register(ctx: Ctx, id = LENDER_A, body: object = orgBody) {
  return request(ctx.app).post("/organisations").set(bearer(await token("lender", id))).send(body);
}
async function decide(ctx: Ctx, orgId: string, body: object) {
  return request(ctx.app)
    .post(`/admin/organisations/${orgId}/decision`)
    .set(bearer(await token("admin", ADMIN)))
    .send(body);
}

describe("lender-onboarding service", () => {
  it("health returns ok", async () => {
    const res = await request(setup().app).get("/health");
    expect(res.body).toEqual({ status: "ok", service: "lender-onboarding" });
  });

  it("registers an organisation as PENDING and audits it", async () => {
    const ctx = setup();
    const res = await register(ctx);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("PENDING");
    expect(res.body.kind).toBe("institution");
    expect(ctx.emitAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "lenderonboarding.organisation_registered", actorId: LENDER_A }),
    );
  });

  it("requires the risk declarations to be accepted", async () => {
    const res = await register(setup(), LENDER_A, { ...orgBody, acceptDeclarations: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("lets only lenders register an organisation", async () => {
    const ctx = setup();
    expect((await request(ctx.app).post("/organisations").send(orgBody)).status).toBe(401);
    const asApplicant = await request(ctx.app).post("/organisations").set(bearer(await token("applicant", LENDER_A))).send(orgBody);
    expect(asApplicant.status).toBe(403);
    const asAdmin = await request(ctx.app).post("/organisations").set(bearer(await token("admin", ADMIN))).send(orgBody);
    expect(asAdmin.status).toBe(403);
    const asService = await request(ctx.app).post("/organisations").set(bearer(await service("marketplace"))).send(orgBody);
    expect(asService.status).toBe(403);
  });

  it("allows one organisation per person", async () => {
    const ctx = setup();
    await register(ctx);
    const second = await register(ctx);
    expect(second.status).toBe(409);
  });

  it("shows the caller's own organisation, or 404 when there is none", async () => {
    const ctx = setup();
    const none = await request(ctx.app).get("/organisations/mine").set(bearer(await token("lender", LENDER_A)));
    expect(none.status).toBe(404);
    await register(ctx);
    const mine = await request(ctx.app).get("/organisations/mine").set(bearer(await token("lender", LENDER_A)));
    expect(mine.status).toBe(200);
    expect(mine.body.name).toBe("Demo Finance Ltd");
    const other = await request(ctx.app).get("/organisations/mine").set(bearer(await token("lender", LENDER_B)));
    expect(other.status).toBe(404);
  });

  it("lets only admins list organisations", async () => {
    const ctx = setup();
    await register(ctx);
    const asLender = await request(ctx.app).get("/admin/organisations").set(bearer(await token("lender", LENDER_A)));
    expect(asLender.status).toBe(403);
    const res = await request(ctx.app).get("/admin/organisations").set(bearer(await token("admin", ADMIN)));
    expect(res.status).toBe(200);
    expect(res.body.organisations).toHaveLength(1);
    expect(res.body.organisations[0].ownerUserId).toBe(LENDER_A);
  });

  it("verifies or rejects with a written reason, once", async () => {
    const ctx = setup();
    const id = (await register(ctx)).body.id as string;
    const short = await decide(ctx, id, { decision: "verify", reason: "ok" });
    expect(short.status).toBe(400);

    const done = await decide(ctx, id, { decision: "verify", reason: "Licence and bank account checked" });
    expect(done.status).toBe(200);
    expect(done.body.status).toBe("VERIFIED");
    expect(ctx.emitAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "lenderonboarding.organisation_verified" }));

    const twice = await decide(ctx, id, { decision: "reject", reason: "Changed my mind about this one" });
    expect(twice.status).toBe(409);

    const other = (await register(ctx, LENDER_B)).body.id as string;
    const rejected = await decide(ctx, other, { decision: "reject", reason: "Could not verify the organisation" });
    expect(rejected.body.status).toBe("REJECTED");
    expect(rejected.body.decision.reason).toBe("Could not verify the organisation");

    const mine = await request(ctx.app).get("/organisations/mine").set(bearer(await token("lender", LENDER_A)));
    expect(mine.body.status).toBe("VERIFIED");
  });

  it("lets marketplace look up an organisation, and nobody else", async () => {
    const ctx = setup();
    const id = (await register(ctx)).body.id as string;
    const ok = await request(ctx.app).get(`/internal/organisations/${id}`).set(bearer(await service("marketplace")));
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe("PENDING");
    for (const name of ["lending", "consent"]) {
      const res = await request(ctx.app).get(`/internal/organisations/${id}`).set(bearer(await service(name)));
      expect(res.status).toBe(403);
    }
    expect((await request(ctx.app).get(`/internal/organisations/${id}`).set(bearer(await token("lender", LENDER_A)))).status).toBe(403);
    const market = bearer(await service("marketplace"));
    expect((await request(ctx.app).get(`/internal/organisations/${randomUUID()}`).set(market)).status).toBe(404);
    expect((await request(ctx.app).get("/internal/organisations/not-a-uuid").set(market)).status).toBe(404);
  });

  it("tells marketplace which organisation a user owns and whether it is verified", async () => {
    const ctx = setup();
    const id = (await register(ctx)).body.id as string;
    const market = bearer(await service("marketplace"));
    const before = await request(ctx.app).get(`/internal/users/${LENDER_A}/organisation`).set(market);
    expect(before.status).toBe(200);
    expect(before.body).toMatchObject({ organisationId: id, organisationStatus: "PENDING" });
    await decide(ctx, id, { decision: "verify", reason: "Licence and bank account checked" });
    const after = await request(ctx.app).get(`/internal/users/${LENDER_A}/organisation`).set(market);
    expect(after.body.organisationStatus).toBe("VERIFIED");
    expect((await request(ctx.app).get(`/internal/users/${LENDER_B}/organisation`).set(market)).status).toBe(404);
  });
});
