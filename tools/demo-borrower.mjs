const MARK = "demo-borrower";
const BASE = { identity: "http://localhost:4001", consent: "http://localhost:4003", lending: "http://localhost:4004", audit: "http://localhost:4005", sim: "http://localhost:4006", scoring: "http://localhost:4007" };
const runId = "demo-" + Date.now().toString(36);
const results = [];
const line = (t) => console.log(t);
const short = (d, n = 1400) => { const s = typeof d === "string" ? d : JSON.stringify(d, null, 2); return s.length > n ? s.slice(0, n) + "\n  ...(cut)" : s; };
const step = (n, t) => line("\n== Step " + n + ": " + t);
const ok = (t) => { results.push(true); line("  [ok] " + t); };
const bad = (t) => { results.push(false); line("  [!!] " + t); };
const info = (t) => line("       " + t);
const check = (cond, good, badMsg) => (cond ? ok(good) : bad(badMsg));
function die(msg, data) { line("\n  [!!] " + msg); if (data !== undefined) line(short(data)); line("\nStopped. Fix the problem above and run again."); process.exit(1); }
const code = (r) => r.data?.error?.code ?? "";

async function call(base, path, { method = "GET", token, body } = {}) {
  const headers = { "X-Correlation-Id": runId };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;
  try {
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  } catch (e) {
    return { status: 0, data: String(e.cause?.code ?? e.message) };
  }
}

const officerEmail = process.env.OFFICER_EMAIL ?? "officer@trustlend.test";
const officerPassword = process.env.OFFICER_PASSWORD ?? process.env.SEED_PASSWORD;
if (!officerPassword) { line("Set OFFICER_PASSWORD first (see the instructions)."); process.exit(1); }
line("TrustLend borrower flow test, run id " + runId);

step(1, "Are the services running?");
let down = 0;
for (const [name, url] of Object.entries(BASE)) {
  const r = await call(url, "/health");
  if (r.status === 200) ok(name + " is up");
  else { down++; bad(name + " is not answering (" + r.status + " " + short(r.data, 80) + ")"); }
}
if (down) die("Start the services listed above, wait until they are ready, then run again.");

step(2, "Applicant registers and logs in");
const email = `riya.${Date.now().toString(36)}@example.com`;
const password = "Passw0rd!";
const reg = await call(BASE.identity, "/auth/register", { method: "POST", body: { fullName: "Riya Sharma", email, password } });
if (reg.status >= 300) die("Register failed", reg.data);
ok("registered, role " + reg.data.role);
const login = await call(BASE.identity, "/auth/login", { method: "POST", body: { email, password } });
if (login.status !== 200) die("Login failed", login.data);
const token = login.data.token;
ok("logged in, user " + JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub);

step(3, "Applicant gives consent (30 days, mock account acc-riya)");
const cons = await call(BASE.consent, "/consents", { method: "POST", token, body: { purpose: "loan_scoring", accountId: "acc-riya", durationDays: 30 } });
if (cons.status >= 300) die("Consent failed", cons.data);
const consentId = cons.data.id ?? cons.data.consent?.id;
if (!consentId) die("No consent id in the response", cons.data);
ok("consent " + consentId + ", status " + (cons.data.status ?? "?"));
info(short(cons.data, 500));

step(4, "Quote (full assessment, saves nothing)");
const q = await call(BASE.lending, "/quotes", { method: "POST", token, body: { consentId, amountPaise: 5000000, tenureMonths: 12 } });
if (q.status !== 200) die("Quote failed", q.data);
ok("quote returned");
info(short(q.data));

step(5, "Applicant submits an application");
let app;
outer: for (const amountPaise of [5000000, 4000000, 3000000, 2000000, 1000000]) {
  const qq = await call(BASE.lending, "/quotes", { method: "POST", token, body: { consentId, amountPaise, tenureMonths: 12 } });
  const plans = qq.data?.assessment?.plans ?? {};
  info("Rs " + amountPaise / 100 + " quote: " + Object.entries(plans).map(([n, pl]) => n + " affordable=" + pl.affordable + " worstShare=" + (pl.worstShareOfLeftover * 100).toFixed(1) + "%").join(" | ") + " | leftover Rs " + (qq.data?.assessment?.monthlyLeftoverPaise ?? 0) / 100);
  for (const planType of ["income_cycle", "equal"]) {
    const r = await call(BASE.lending, "/applications", { method: "POST", token, body: { consentId, amountPaise, tenureMonths: 12, planType } });
    if (r.status < 300) { app = r.data; ok("application accepted: Rs " + amountPaise / 100 + ", plan " + planType); break outer; }
    if (code(r) === "NOT_AFFORDABLE") { info("   " + planType + ": refused, " + (r.data?.error?.message ?? "")); continue; }
    die("Application failed", r.data);
  }
}
if (!app) die("Every amount and plan was refused as not affordable");
const appId = app.id ?? app.application?.id;
if (!appId) die("No application id in the response", app);
check(app.status === "PENDING_OFFICER", "status is PENDING_OFFICER", "status is " + app.status);

step(6, "Officer reviews and approves");
const off = await call(BASE.identity, "/auth/login", { method: "POST", body: { email: officerEmail, password: officerPassword } });
if (off.status !== 200) die("Officer login failed (is OFFICER_PASSWORD right, and did the identity seed run?)", off.data);
const officerToken = off.data.token;
const queue = await call(BASE.lending, "/officer/applications?status=PENDING_OFFICER", { token: officerToken });
if (queue.status !== 200) die("Officer queue failed", queue.data);
const list = Array.isArray(queue.data) ? queue.data : queue.data.applications ?? queue.data.items ?? [];
check(list.some((a) => a.id === appId), "the application is in the officer queue (" + list.length + " pending)", "the application is NOT in the officer queue");
const dec = await call(BASE.lending, `/applications/${appId}/decision`, { method: "POST", token: officerToken, body: { decision: "approve", reason: "Income verified and plan is affordable (demo run " + runId + ")" } });
if (dec.status >= 300) die("Decision failed", dec.data);
ok("approved");
const after = await call(BASE.lending, `/applications/${appId}`, { token });
check(after.data?.status === "APPROVED", "applicant now sees APPROVED", "applicant sees " + after.data?.status);

step(7, "Safety checks");
const n1 = await call(BASE.lending, "/officer/applications", { token });
check(n1.status === 403, "applicant token on the officer route gives 403", "got " + n1.status);
const n2 = await call(BASE.lending, "/applications");
check(n2.status === 401, "no token gives 401", "got " + n2.status);
const rev = await call(BASE.consent, `/consents/${consentId}/revoke`, { method: "POST", token });
check(rev.status < 300, "consent revoked", "revoke gave " + rev.status + " " + short(rev.data, 200));
const q2 = await call(BASE.lending, "/quotes", { method: "POST", token, body: { consentId, amountPaise: 5000000, tenureMonths: 12 } });
check(q2.status >= 400 && /CONSENT/.test(code(q2)), "quote after revoke is refused (" + q2.status + " " + code(q2) + ")", "quote after revoke gave " + q2.status + " " + code(q2));

step(8, "Audit log");
let a;
for (let attempt = 1; attempt <= 8; attempt++) {
  a = await call(BASE.audit, "/audit/events?limit=200", { token: officerToken });
  const evs = a.data?.events ?? [];
  const acts = evs.filter((e) => e.correlationId === runId).map((e) => e.action);
  if (a.status !== 200 || ["loan.application_submitted", "loan.approved", "consent.revoked"].every((w) => acts.includes(w))) break;
  await new Promise((r) => setTimeout(r, 1500));
}
if (a.status !== 200) { bad("could not read the audit log: " + a.status); info(short(a.data, 300)); }
else {
  const all = Array.isArray(a.data) ? a.data : a.data.events ?? a.data.items ?? a.data.entries ?? [];
  const mine = all.filter((e) => e.correlationId === runId);
  info(all.length + " entries returned, " + mine.length + " from this run");
  for (const e of mine) info("  " + e.service + "  " + e.action);
  const actions = mine.map((e) => e.action);
  for (const want of ["loan.application_submitted", "loan.approved", "consent.revoked", "score.computed"]) check(actions.includes(want), "audit has " + want, "audit is missing " + want + " (maybe on another page, or not emitted)");
}
const v = await call(BASE.audit, "/audit/verify", { token: officerToken });
check(v.status === 200, "chain verify answered", "verify gave " + v.status);
info(short(v.data, 400));

const fails = results.filter((r) => !r).length;
line("\n" + (fails ? "FINISHED WITH " + fails + " PROBLEM(S)" : "ALL CHECKS PASSED") + " (" + results.length + " checks, run id " + runId + ")");
process.exit(fails ? 1 : 0);