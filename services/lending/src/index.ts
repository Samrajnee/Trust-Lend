import { createLogger, createServiceClient, optionalEnv, pemFromB64, requireEnv } from "@trustlend/common";
import { createApp } from "./app";
import { createConsentGateway, createScoringGateway } from "./gateways";
import { createPgPool } from "./pg";
import { createPgApplicationRepo } from "./repo";

try {
  process.loadEnvFile(); // reads services/lending/.env when it exists
} catch {
  // no .env file: use the real environment
}

const log = createLogger("lending");
const client = createServiceClient({
  serviceName: "lending",
  serviceKey: requireEnv("SERVICE_KEY"),
  identityUrl: optionalEnv("IDENTITY_URL", "http://localhost:4001"),
});
const app = createApp({
  repo: createPgApplicationRepo(createPgPool(requireEnv("DATABASE_URL"))),
  consent: createConsentGateway(client, optionalEnv("CONSENT_URL", "http://localhost:4003")),
  scoring: createScoringGateway(client, optionalEnv("SCORING_URL", "http://localhost:4007")),
  publicKeyPem: pemFromB64(requireEnv("JWT_PUBLIC_KEY_B64")),
});

const port = Number(optionalEnv("PORT", "4004"));
app.listen(port, () => log.info("lending listening", { port }));