import { generateKeyPairSync } from "node:crypto";
import { verifyServiceToken } from "@trustlend/common";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { parseServiceKeys } from "../src/service-keys";
import { createMemoryRepo } from "./memory-repo";

const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const SERVICE_KEYS = new Map([
  ["lending", "lending-secret-key"],
  ["consent", "consent-secret-key"],
]);

function makeApp(serviceKeys?: Map<string, string>) {
  const emitAudit = vi.fn(async () => true);
  const app = createApp({
    users: createMemoryRepo(),
    privateKeyPem: keys.privateKey,
    publicKeyPem: keys.publicKey,
    serviceKeys,
    emitAudit,
  });
  return { app, emitAudit };
}

describe("POST /auth/service-token", () => {
  it("issues a five-minute service token for a valid service and key", async () => {
    const { app, emitAudit } = makeApp(SERVICE_KEYS);
    const res = await request(app)
      .post("/auth/service-token")
      .set("X-Service-Key", "lending-secret-key")
      .send({ service: "lending" });
    expect(res.status).toBe(200);
    expect(res.body.expiresIn).toBe(300);
    expect(await verifyServiceToken(keys.publicKey, res.body.token)).toEqual({ service: "lending" });
    expect(emitAudit).not.toHaveBeenCalled();
  });

  it("refuses a wrong key with 401 and records the attempt", async () => {
    const { app, emitAudit } = makeApp(SERVICE_KEYS);
    const res = await request(app)
      .post("/auth/service-token")
      .set("X-Service-Key", "not-the-key")
      .send({ service: "lending" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(emitAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "service.token_denied" }));
  });

  it("refuses another service's key", async () => {
    const { app } = makeApp(SERVICE_KEYS);
    const res = await request(app)
      .post("/auth/service-token")
      .set("X-Service-Key", "consent-secret-key")
      .send({ service: "lending" });
    expect(res.status).toBe(401);
  });

  it("refuses an unknown service the same way as a wrong key", async () => {
    const { app } = makeApp(SERVICE_KEYS);
    const res = await request(app)
      .post("/auth/service-token")
      .set("X-Service-Key", "lending-secret-key")
      .send({ service: "mystery" });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("Invalid service credentials");
  });

  it("refuses a missing key", async () => {
    const { app } = makeApp(SERVICE_KEYS);
    const res = await request(app).post("/auth/service-token").send({ service: "lending" });
    expect(res.status).toBe(401);
  });

  it("refuses everything when no keys are configured", async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post("/auth/service-token")
      .set("X-Service-Key", "lending-secret-key")
      .send({ service: "lending" });
    expect(res.status).toBe(401);
  });

  it("rejects a bad body with 400", async () => {
    const { app } = makeApp(SERVICE_KEYS);
    const res = await request(app).post("/auth/service-token").set("X-Service-Key", "x").send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("parseServiceKeys", () => {
  it("parses name:key pairs", () => {
    const map = parseServiceKeys("lending:abc123,consent:def456");
    expect(map.get("lending")).toBe("abc123");
    expect(map.get("consent")).toBe("def456");
  });

  it("ignores blanks and spaces", () => {
    const map = parseServiceKeys(" lending:abc , ,");
    expect(map.size).toBe(1);
    expect(map.get("lending")).toBe("abc");
  });

  it("returns an empty map when nothing is set", () => {
    expect(parseServiceKeys(undefined).size).toBe(0);
  });

  it("rejects malformed entries", () => {
    expect(() => parseServiceKeys("lending")).toThrow();
    expect(() => parseServiceKeys("lending:")).toThrow();
    expect(() => parseServiceKeys(":abc")).toThrow();
  });
});