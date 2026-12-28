import { createLogger, optionalEnv, pemFromB64, requireEnv } from "@trustlend/common";
import { createApp } from "./app";

try {
  process.loadEnvFile(); // reads sim/.env when it exists
} catch {
  // no .env file: use the real environment
}

const log = createLogger("sim");
const app = createApp({ publicKeyPem: pemFromB64(requireEnv("JWT_PUBLIC_KEY_B64")) });

const port = Number(optionalEnv("PORT", "4006"));
app.listen(port, () => log.info("sim listening", { port }));