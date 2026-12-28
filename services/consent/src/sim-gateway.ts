import type { ServiceClient } from "@trustlend/common";
import type { SimGateway } from "./types";

/** Calls the sim service with a service token. Errors from sim keep their status and code. */
export function createSimGateway(client: ServiceClient, baseUrl: string): SimGateway {
  return {
    async createConsent(input, correlationId, userId) {
      return client.call<{ consentHandle: string }>(baseUrl, "/aa/consents", {
        method: "POST",
        body: input,
        correlationId,
        onBehalfOf: userId,
      });
    },
    async approve(handle, correlationId, userId) {
      await client.call(baseUrl, `/aa/consents/${handle}/approve`, { method: "POST", correlationId, onBehalfOf: userId });
    },
    async revoke(handle, correlationId, userId) {
      await client.call(baseUrl, `/aa/consents/${handle}/revoke`, { method: "POST", correlationId, onBehalfOf: userId });
    },
    async getData(handle, correlationId, userId) {
      return client.call<{ transactions: unknown[] }>(baseUrl, `/aa/data/${handle}`, { correlationId, onBehalfOf: userId });
    },
  };
}