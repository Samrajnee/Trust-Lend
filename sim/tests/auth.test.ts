import { generateKeyPairSync } from "node:crypto";
import { signServiceToken, signToken } from "@trustlend/common";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";

const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const app = createApp({ publicKeyPem: keys.publicKey });
const statement = "/bank/accounts/acc-riya/statement";

describe("sim service authentication", () => {
  it("keeps /health open", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
  });

  it("refuses a request without a token", async () => {
    const res = await request(app).get(statement);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("refuses a user token", async () => {
    const token = await signToken(keys.privateKey, { id: "u1", role: "applicant" });
    const res = await request(app).get(statement).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("refuses a service that is not on the allowed list", async () => {
    const token = await signServiceToken(keys.privateKey, "lending");
    const res = await request(app).get(statement).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("lets each allowed service through", async () => {
    for (const service of ["consent", "lender-onboarding", "ledger"]) {
      const token = await signServiceToken(keys.privateKey, service);
      const res = await request(app).get(statement).set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
    }
  });
});