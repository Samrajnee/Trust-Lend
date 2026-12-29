import type { ServiceClient } from "@trustlend/common";
import type { ConsentGateway, FeaturesResult, ScoreResult, ScoringGateway, Txn } from "./types";

const pick = (f: FeaturesResult): FeaturesResult => ({
  avgMonthlyIncomePaise: f.avgMonthlyIncomePaise,
  incomeStability: f.incomeStability,
  surplusRatio: f.surplusRatio,
  lowBalanceDays: f.lowBalanceDays,
});

export function createConsentGateway(client: ServiceClient, baseUrl: string): ConsentGateway {
  return {
    async statement(consentId, correlationId, userId) {
      return client.call<{ userId: string; transactions: Txn[] }>(baseUrl, `/internal/consents/${consentId}/statement`, {
        correlationId,
        onBehalfOf: userId,
      });
    },
  };
}

export function createScoringGateway(client: ServiceClient, baseUrl: string): ScoringGateway {
  return {
    async features(transactions, correlationId, userId) {
      const r = await client.call<FeaturesResult>(baseUrl, "/features", {
        method: "POST",
        body: { transactions },
        correlationId,
        onBehalfOf: userId,
      });
      return pick(r);
    },
    async score(applicantId, features, correlationId, userId) {
      return client.call<ScoreResult>(baseUrl, "/score", {
        method: "POST",
        body: { applicantId, features: pick(features) },
        correlationId,
        onBehalfOf: userId,
      });
    },
  };
}