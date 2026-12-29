import { randomUUID } from "node:crypto";
import { AppError } from "./errors";
import { createLogger } from "./logger";

const log = createLogger("service-client");

export interface ServiceClientOptions {
  serviceName: string;
  serviceKey: string;
  identityUrl: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

export interface CallOptions {
  method?: string;
  body?: unknown;
  correlationId?: string;
  /** Goes in X-On-Behalf-Of. For the audit log only, never for access decisions. */
  onBehalfOf?: string;
}

export type ServiceClient = ReturnType<typeof createServiceClient>;

export function createServiceClient(options: ServiceClientOptions) {
  const doFetch = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const timeoutMs = options.timeoutMs ?? 10_000;
  let cached: { token: string; refreshAt: number } | null = null;

  async function getToken(correlationId: string): Promise<string> {
    if (cached && now() < cached.refreshAt) return cached.token;
    const res = await doFetch(`${options.identityUrl}/auth/service-token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Service-Key": options.serviceKey,
        "X-Correlation-Id": correlationId,
      },
      body: JSON.stringify({ service: options.serviceName }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new AppError(502, "UPSTREAM_ERROR", `Could not get a service token (status ${res.status})`);
    }
    const data = (await res.json()) as { token: string; expiresIn: number };
    cached = { token: data.token, refreshAt: now() + (data.expiresIn - 30) * 1000 };
    return data.token;
  }

  async function call<T = unknown>(baseUrl: string, path: string, callOptions: CallOptions = {}): Promise<T> {
    const correlationId = callOptions.correlationId ?? randomUUID();
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const token = await getToken(correlationId);
        const headers: Record<string, string> = {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": correlationId,
        };
        if (callOptions.onBehalfOf) headers["X-On-Behalf-Of"] = callOptions.onBehalfOf;
        const hasBody = callOptions.body !== undefined;
        if (hasBody) headers["Content-Type"] = "application/json";
        const res = await doFetch(baseUrl + path, {
          method: callOptions.method ?? (hasBody ? "POST" : "GET"),
          headers,
          body: hasBody ? JSON.stringify(callOptions.body) : undefined,
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (res.status === 401 && attempt === 1) {
          cached = null; // the token may have been rejected: get a fresh one and try once more
          continue;
        }
        if (res.status >= 500 && attempt === 1) continue;
        const text = await res.text();
        let data: unknown = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          // not JSON
        }
        if (!res.ok) {
          const failureCode = (data as { error?: { code?: string } } | null)?.error?.code;
          if ((res.status === 401 || res.status === 403) && (!failureCode || failureCode === "UNAUTHORIZED" || failureCode === "FORBIDDEN")) {
            log.error("service call refused", { baseUrl, path, status: res.status, correlationId });
            throw new AppError(502, "UPSTREAM_ERROR", "Another service refused this service's credentials");
          }
          if (res.status >= 500) throw new AppError(502, "UPSTREAM_ERROR", "Upstream service error");
          const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
          throw new AppError(res.status, err?.code ?? "UPSTREAM_ERROR", err?.message ?? `Upstream returned ${res.status}`);
        }
        return data as T;
      } catch (e) {
        if (e instanceof AppError) throw e;
        if (attempt === 2) {
          log.error("service call failed", { baseUrl, path, correlationId, error: String(e) });
          throw new AppError(502, "UPSTREAM_ERROR", "Service call failed");
        }
        log.warn("service call failed, retrying", { baseUrl, path, correlationId, error: String(e) });
      }
    }
    throw new AppError(502, "UPSTREAM_ERROR", "Service call failed");
  }

  return { call };
}