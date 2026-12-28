import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const CALLERS = ["lending", "consent", "marketplace", "lender-onboarding", "ledger"];

function readEnv(file) {
  const map = new Map();
  if (!existsSync(file)) return map;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m) map.set(m[1], m[2]);
  }
  return map;
}

function writeEnv(file, updates) {
  const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).filter((l, i, a) => !(i === a.length - 1 && l === "")) : [];
  const done = new Set();
  const out = lines.map((line) => {
    const m = /^([A-Z0-9_]+)=/.exec(line);
    if (m && updates.has(m[1])) {
      done.add(m[1]);
      return m[1] + "=" + updates.get(m[1]);
    }
    return line;
  });
  for (const [k, v] of updates) if (!done.has(k)) out.push(k + "=" + v);
  writeFileSync(file, out.join("\n") + "\n");
}

const identityFile = "services/identity/.env";
if (!existsSync(identityFile)) {
  console.log("services/identity/.env not found");
  process.exit(1);
}
const identity = readEnv(identityFile);
const publicKey = identity.get("JWT_PUBLIC_KEY_B64");
if (!publicKey) {
  console.log("identity has no JWT_PUBLIC_KEY_B64");
  process.exit(1);
}

const existing = new Map();
for (const part of (identity.get("SERVICE_KEYS") ?? "").split(",")) {
  const i = part.indexOf(":");
  if (i > 0) existing.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
}

const keys = new Map();
for (const name of CALLERS) {
  const envFile = "services/" + name + "/.env";
  if (!existsSync(envFile)) {
    console.log("MISSING  " + envFile + " (skipped)");
    continue;
  }
  const key = readEnv(envFile).get("SERVICE_KEY") || existing.get(name) || randomBytes(24).toString("hex");
  keys.set(name, key);
  writeEnv(envFile, new Map([["SERVICE_KEY", key], ["IDENTITY_URL", "http://localhost:4001"]]));
  console.log(name + ": SERVICE_KEY and IDENTITY_URL set");
}

writeEnv(identityFile, new Map([["SERVICE_KEYS", [...keys].map(([n, k]) => n + ":" + k).join(",")]]));
console.log("identity: SERVICE_KEYS set (" + keys.size + " services)");

const simUpdates = new Map([["JWT_PUBLIC_KEY_B64", publicKey]]);
if (!readEnv("sim/.env").has("PORT")) simUpdates.set("PORT", "4006");
writeEnv("sim/.env", simUpdates);
console.log("sim: JWT_PUBLIC_KEY_B64 set");