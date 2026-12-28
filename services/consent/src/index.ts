import { createLogger, createServiceClient, optionalEnv, pemFromB64, requireEnv } from "@trustlend/common";
import { createApp } from "./app";
import { createPgPool } from "./pg";
import { createPgConsentRepo } from "./repo";
import { createSimGateway } from "./sim-gateway";

try {
  process.loadEnvFile(); // reads services/consent/.env when it exists
} catch {
  // no .env file: use the real environment
}

const log = createLogger("consent");
const client = createServiceClient({
  serviceName: "consent",
  serviceKey: requireEnv("SERVICE_KEY"),
  identityUrl: optionalEnv("IDENTITY_URL", "http://localhost:4001"),
});
const app = createApp({
  repo: createPgConsentRepo(createPgPool(requireEnv("DATABASE_URL"))),
  sim: createSimGateway(client, optionalEnv("SIM_URL", "http://localhost:4006")),
  publicKeyPem: pemFromB64(requireEnv("JWT_PUBLIC_KEY_B64")),
});

const port = Number(optionalEnv("PORT", "4003"));
app.listen(port, () => log.info("consent listening", { port }));