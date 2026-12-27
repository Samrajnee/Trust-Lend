import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";

function setup() {
  let current = new Date("2026-12-23T10:00:00.000Z");
  const app = createApp({ now: () => current });
  const advanceDays = (d: number) => {
    current = new Date(current.getTime() + d * 86_400_000);
  };
  return { app, advanceDays };
}
type App = ReturnType<typeof setup>["app"];

const consentBody = {
  accountId: "acc-riya",
  purpose: "loan_scoring",
  fromDate: "2026-06-01",
  toDate: "2026-11-30",
  expiresAt: "2026-12-30T10:00:00.000Z",
};

async function createConsent(app: App, body: object = consentBody) {
  return request(app).post("/aa/consents").send(body);
}

async function activeConsent(app: App): Promise<string> {
  const created = await createConsent(app);
  const handle = created.body.consentHandle as string;
  await request(app).post(`/aa/consents/${handle}/approve`);
  return handle;
}

describe("mock bank", () => {
  it("returns a statement for each demo account", async () => {
    const { app } = setup();
    for (const id of ["acc-riya", "acc-arjun", "acc-meera"]) {
      const res = await request(app).get(`/bank/accounts/${id}/statement`);
      expect(res.status).toBe(200);
      expect(res.body.transactions.length).toBeGreaterThan(20);
      expect(res.body.transactions.every((t: { amountPaise: number }) => Number.isInteger(t.amountPaise))).toBe(true);
    }
  });

  it("returns 404 for unknown accounts, including prototype names", async () => {
    const { app } = setup();
    for (const id of ["nobody", "constructor"]) {
      const res = await request(app).get(`/bank/accounts/${id}/statement`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("ACCOUNT_NOT_FOUND");
    }
  });

  it("rejects an invalid months value with 400", async () => {
    const { app } = setup();
    const res = await request(app).get("/bank/accounts/acc-riya/statement?months=0");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("mock account aggregator", () => {
  it("releases data in the consented range after approval", async () => {
    const { app } = setup();
    const handle = await activeConsent(app);
    const res = await request(app).get(`/aa/data/${handle}`);
    expect(res.status).toBe(200);
    expect(res.body.transactions.length).toBeGreaterThan(0);
    expect(
      res.body.transactions.every(
        (t: { date: string }) => t.date.slice(0, 10) >= "2026-06-01" && t.date.slice(0, 10) <= "2026-11-30",
      ),
    ).toBe(true);
  });

  it("refuses data before approval", async () => {
    const { app } = setup();
    const created = await createConsent(app);
    expect(created.status).toBe(201);
    const res = await request(app).get(`/aa/data/${created.body.consentHandle}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CONSENT_NOT_ACTIVE");
  });

  it("refuses data after revoke", async () => {
    const { app } = setup();
    const handle = await activeConsent(app);
    await request(app).post(`/aa/consents/${handle}/revoke`);
    const res = await request(app).get(`/aa/data/${handle}`);
    expect(res.status).toBe(403);
  });

  it("refuses data after the consent expires", async () => {
    const { app, advanceDays } = setup();
    const handle = await activeConsent(app);
    advanceDays(8);
    const res = await request(app).get(`/aa/data/${handle}`);
    expect(res.status).toBe(403);
    const status = await request(app).get(`/aa/consents/${handle}`);
    expect(status.body.status).toBe("EXPIRED");
  });

  it("does not let a revoked consent be approved again", async () => {
    const { app } = setup();
    const handle = await activeConsent(app);
    await request(app).post(`/aa/consents/${handle}/revoke`);
    const res = await request(app).post(`/aa/consents/${handle}/approve`);
    expect(res.status).toBe(409);
  });

  it("returns 404 for an unknown consent handle", async () => {
    const { app } = setup();
    const res = await request(app).get("/aa/consents/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("CONSENT_NOT_FOUND");
  });

  it("rejects bad consent requests", async () => {
    const { app } = setup();
    const missing = await createConsent(app, { purpose: "loan_scoring" });
    expect(missing.status).toBe(400);
    const backwards = await createConsent(app, { ...consentBody, fromDate: "2026-12-01", toDate: "2026-06-01" });
    expect(backwards.status).toBe(400);
    const unknown = await createConsent(app, { ...consentBody, accountId: "nobody" });
    expect(unknown.status).toBe(404);
  });
});
