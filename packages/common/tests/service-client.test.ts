import { describe, expect, it, vi } from "vitest";
import { createServiceClient } from "../src/service-client";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup(responses: Array<Response | Error>) {
  let clock = 0;
  let tokensIssued = 0;
  const calls: Array<{ url: string; headers: Record<string, string>; body?: string }> = [];
  const fetchImpl = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body as string | undefined });
    if (url.endsWith("/auth/service-token")) {
      tokensIssued += 1;
      return json(200, { token: `token-${tokensIssued}`, expiresIn: 300 });
    }
    const next = responses.shift();
    if (!next) throw new Error("no response queued");
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof fetch;
  const client = createServiceClient({
    serviceName: "lending",
    serviceKey: "lending-key",
    identityUrl: "http://identity",
    fetchImpl,
    now: () => clock,
  });
  const serviceCalls = () => calls.filter((c) => !c.url.endsWith("/auth/service-token"));
  const tokenCalls = () => calls.filter((c) => c.url.endsWith("/auth/service-token"));
  return {
    client,
    serviceCalls,
    tokenCalls,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe("service client", () => {
  it("asks identity for a token once and reuses it", async () => {
    const t = setup([json(200, { ok: 1 }), json(200, { ok: 2 })]);
    await t.client.call("http://svc", "/a");
    await t.client.call("http://svc", "/b");
    expect(t.tokenCalls()).toHaveLength(1);
    expect(t.tokenCalls()[0].headers["X-Service-Key"]).toBe("lending-key");
  });

  it("gets a new token shortly before the old one expires", async () => {
    const t = setup([json(200, {}), json(200, {})]);
    await t.client.call("http://svc", "/a");
    t.advance(271_000);
    await t.client.call("http://svc", "/b");
    expect(t.tokenCalls()).toHaveLength(2);
  });

  it("sends the token, correlation id and on-behalf-of header", async () => {
    const t = setup([json(200, {})]);
    await t.client.call("http://svc", "/a", { correlationId: "abc", onBehalfOf: "user-1" });
    const h = t.serviceCalls()[0].headers;
    expect(h.Authorization).toBe("Bearer token-1");
    expect(h["X-Correlation-Id"]).toBe("abc");
    expect(h["X-On-Behalf-Of"]).toBe("user-1");
  });

  it("sends a JSON body", async () => {
    const t = setup([json(200, {})]);
    await t.client.call("http://svc", "/a", { body: { a: 1 } });
    expect(t.serviceCalls()[0].body).toBe('{"a":1}');
    expect(t.serviceCalls()[0].headers["Content-Type"]).toBe("application/json");
  });

  it("retries once on a 500", async () => {
    const t = setup([json(500, { error: { code: "INTERNAL_ERROR", message: "x" } }), json(200, { ok: true })]);
    expect(await t.client.call("http://svc", "/a")).toEqual({ ok: true });
    expect(t.serviceCalls()).toHaveLength(2);
  });

  it("gets a fresh token and retries once after a 401", async () => {
    const t = setup([json(401, {}), json(200, { ok: true })]);
    expect(await t.client.call("http://svc", "/a")).toEqual({ ok: true });
    expect(t.tokenCalls()).toHaveLength(2);
    expect(t.serviceCalls()[1].headers.Authorization).toBe("Bearer token-2");
  });

  it("passes an upstream 404 through with its code", async () => {
    const t = setup([json(404, { error: { code: "NOT_FOUND", message: "nope" } })]);
    await expect(t.client.call("http://svc", "/a")).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("turns an upstream 403 into a 502", async () => {
    const t = setup([json(403, { error: { code: "FORBIDDEN", message: "no" } })]);
    await expect(t.client.call("http://svc", "/a")).rejects.toMatchObject({ status: 502, code: "UPSTREAM_ERROR" });
  });

  it("returns 502 after two network failures", async () => {
    const t = setup([new Error("down"), new Error("down")]);
    await expect(t.client.call("http://svc", "/a")).rejects.toMatchObject({ status: 502, code: "UPSTREAM_ERROR" });
  });
});
describe("service client business errors", () => {
  it("passes a business 403 such as CONSENT_NOT_ACTIVE through", async () => {
    const t = setup([json(403, { error: { code: "CONSENT_NOT_ACTIVE", message: "Consent is not active" } })]);
    await expect(t.client.call("http://svc", "/a")).rejects.toMatchObject({ status: 403, code: "CONSENT_NOT_ACTIVE" });
  });
});