import { createLogger, optionalEnv, pemFromB64, requireEnv } from "@trustlend/common";
import { createApp } from "./app";
import { createPgPool } from "./pg";
import { createPgOnboardingRepo } from "./repo";

try {
  process.loadEnvFile(); // reads this service's .env when it exists
} catch {
  // no .env file: use the real environment
}

const log = createLogger("lender-onboarding");
const app = createApp({
  repo: createPgOnboardingRepo(createPgPool(requireEnv("DATABASE_URL"))),
  publicKeyPem: pemFromB64(requireEnv("JWT_PUBLIC_KEY_B64")),
});

const port = Number(optionalEnv("PORT", "4008"));
app.listen(port, () => log.info("lender-onboarding listening", { port }));
