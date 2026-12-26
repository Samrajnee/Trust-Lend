# TrustLend

**Fair, explainable lending for people with no credit history, built on consent and a tamper-evident audit trail.**

TrustLend is a final-year student prototype of a lending platform. An applicant is verified, gives time-limited consent to share bank data, is scored from real cash flow with plain-English reasons, and an officer makes the final decision. A second side of the platform onboards lenders, matches them to borrowers and settles repayments (simulated). Every important action is written to a hash-chained audit log that detects tampering.

> **Prototype notice:** all data and all money are synthetic. TrustLend is *inspired by* the Account Aggregator framework, RBI digital lending guidelines and the DPDP Act 2023. It makes no claim of compliance with any of them, and it never promises returns to lenders.

**Status as of 26 Dec 2026:** the login and audit foundations work end to end, and the scoring feature code is solid. The borrower pipeline is in progress, and the lender side is planned. See [Service status](#service-status).

---

## Why TrustLend

Gig workers and first-time earners often have steady income but no credit file, so lenders cannot score them. Their bank statements show real ability to repay, but sharing them needs trust and control. TrustLend scores from bank statements shared **only with consent**, explains every score, keeps a human in the loop for unclear cases, and records everything in a log nobody can quietly edit.

## What works today

- **Login and tokens:** register, log in, RS256-signed tokens, a public-key endpoint, and a `/auth/me` check.
- **Audit log:** a hash-chained log with a `verify` endpoint that names the exact entry where history was changed. Try it with `pnpm demo`.
- **Scoring features:** an API that turns a bank statement into four features (income, income stability, surplus, low-balance days) with strict validation and standard errors.
- **Synthetic bank statements:** a seeded generator with three profiles (steady salaried, gig worker, low-balance risky).
- **Screens with mock data:** landing, applicant dashboard, ID upload, consent, loan status, login and register.
- **Shared foundations:** common package (auth, errors, logging, audit client), API contracts, a service generator.

## Design goals

- **Consent first:** purpose, scope and expiry are recorded, and consent can be revoked.
- **Explainable:** every score comes with reasons a person can read.
- **Human in the loop:** unclear name matches and low-confidence scores go to a review queue. The AI explains, an officer decides.
- **Accountable:** every service writes to the same tamper-evident log.
- **Two-sided (planned):** verified lenders see anonymised listings, ranked matches with reasons, and funds move through simulated escrow.
- **Differentiators (in design):** a model fingerprint, a PII guard, repayment plans that follow the borrower's income cycle, and a duplicate-ID check. One further differentiator module will plug into the reserved slot in the architecture.

## The journeys

**Borrower (example: Riya)**
1. Signs up and logs in.
2. Enters ID details, which are screened against a watchlist.
3. Gives consent: what data, why, and for how long.
4. A mock bank statement is released, only while consent is active.
5. A model scores her cash flow and returns reasons.
6. An affordability check compares the EMI with her monthly leftover cash.
7. An officer approves or rejects, and a repayment plan is created.

**Lender (planned)**
1. Registers as a lender and signs risk declarations.
2. Bank account and identity are verified, and an officer approves.
3. Tops up a simulated wallet.
4. Browses ranked matches with a "why matched" explanation.
5. Commits funds, which are held in simulated escrow.
6. Receives a share of each repayment.

## Architecture

```mermaid
flowchart TD
  web["Web app (Next.js): applicant, lender, officer, admin"]
  subgraph borrower["Borrower side"]
    kyc["kyc: ID check, screening"]
    consent["consent: permission records"]
    scoring["scoring (Python): features, score, reasons"]
    lending["lending: loans, repayments"]
  end
  subgraph lenderside["Lender side (planned)"]
    lonb["lender-onboarding: KYC, declarations, bank check"]
    market["marketplace: listings, matching, commitments"]
    ledger["ledger: wallets, escrow, payouts"]
    usp["Differentiator slot (in design)"]
  end
  identity["identity: login, roles, tokens"]
  sim["sim: mock bank, Account Aggregator, payment rail"]
  audit["review-audit: hash-chained log, review queue"]

  web --> identity
  web --> kyc
  web --> consent
  web --> lending
  web --> lonb
  web --> market
  web --> ledger
  web --> audit
  consent --> sim
  lending --> consent
  lending --> scoring
  lending -- loan approved --> market
  market -- listing funded --> lending
  market --> lonb
  market --> consent
  market -- holds --> ledger
  lending -- disburse and collect --> ledger
  lonb --> sim
  ledger --> sim
  kyc -.events.-> audit
  consent -.events.-> audit
  lending -.events.-> audit
  lonb -.events.-> audit
  market -.events.-> audit
  ledger -.events.-> audit
  identity -.events.-> audit

  classDef active fill:#E1F3EC,stroke:#0B5A44,color:#0B5A44,stroke-width:2px;
  classDef partial fill:#FAEBD7,stroke:#B7791F,color:#6b4410;
  classDef planned fill:#f2f2f2,stroke:#999999,color:#555555,stroke-dasharray:4 3;
  class identity,audit active;
  class kyc,consent,lending,scoring,sim,web partial;
  class lonb,market,ledger,usp planned;
```

Green = **active** (works end to end). Amber = **partial** (runs, with some features built). Gray dashed = **planned**.

How the pieces fit together:
- Each service has **one job and its own database** (a separate Neon project). No service reads another's database.
- Services talk over **HTTP** using the agreed formats in [`contracts/`](contracts/).
- Login issues an **RS256-signed token**. Every other service verifies it with the public key, so no service needs the user's password.
- Every service sends events to **review-audit**, which links each entry to the previous one with a SHA-256 hash.

## Service status

| Service | Port | Tech | Status | Today | Next |
|---|---|---|---|---|---|
| **identity** | 4001 | TypeScript, Express 5, Postgres | Active | Register, login, signed tokens, key endpoint, `/auth/me` | `lender` role |
| **review-audit** | 4005 | TypeScript, Express 5, Postgres | Active | Hash-chained log, list, `/audit/verify` | Review queue, insert-only database role |
| **kyc** | 4002 | TypeScript | Skeleton | Health, token check, audit event | ID intake, fuzzy screening, document risk tier |
| **consent** | 4003 | TypeScript | Skeleton | Health, token check, audit event | Consent records, expiry, revoke, statement access |
| **lending** | 4004 | TypeScript | Skeleton | Health, token check, audit event | Affordability check, repayment plans, officer decision |
| **sim** | 4006 | TypeScript | Partial | Seeded statement generator | Mock bank, consent-gated Account Aggregator, payment rail |
| **scoring** | 4007 | Python, FastAPI | Partial | `/features` endpoint; `/score` is still a stub | Trained model, SHAP reasons, confidence |
| **web** | 3000 | Next.js, Tailwind | Partial | Shell, theme, screens with mock data | Wire to the services, officer and lender areas |
| **lender-onboarding** | 4008 | TypeScript | Planned | None | Lender profile, declarations, bank check, verification |
| **marketplace** | 4009 | TypeScript | Planned | None | Listings, matching, commitments |
| **ledger** | 4010 | TypeScript | Planned | None | Wallets, escrow, holds, payouts |

## Scoring service

- `GET /health`
- `POST /features`: takes a list of transactions (`date`, `amountPaise`, `balancePaise`, `category`) and returns `avgMonthlyIncomePaise`, `incomeStability`, `surplusRatio` and `lowBalanceDays`.
  - Every credit counts as income, because Account Aggregator data has no reliable categories.
  - `lowBalanceDays` counts every calendar day at or below Rs 500, carrying the balance forward on quiet days.
  - Transactions must be oldest first. Dates can be `YYYY-MM-DD` or a full ISO timestamp.
- `POST /score`: currently returns a fixed example in the final response shape.
- Errors use the platform's standard body, `{ "error": { "code", "message", "correlationId" } }`, and every response carries `X-Correlation-Id`.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js, React, Tailwind |
| Backend | TypeScript, Express 5, Zod, `pg` with plain SQL migrations |
| Scoring | Python, FastAPI, Pydantic (scikit-learn and SHAP planned) |
| Data | PostgreSQL on Neon, one project per service |
| Auth | RS256 tokens (`jose`), scrypt password hashing |
| Audit | SHA-256 hash chain |
| Process | pnpm workspaces, pull-request workflow, GitHub issues and project board |

## Repository layout

```
services/
  identity/         login, roles, tokens
  kyc/              ID check and screening
  consent/          consent records and statement access
  lending/          loans and repayments
  review-audit/     hash-chained audit log and review queue
  scoring/          Python scoring service
sim/                mock bank and mock Account Aggregator
web/                Next.js app
packages/common/    shared code: errors, logging, token helpers, audit client
contracts/          API conventions, OpenAPI files, event JSON Schema
tools/              key generator, demo script, service generator
ml/                 model training (in progress)
docs/, design/, tests/
```

Planned: `services/lender-onboarding`, `services/marketplace`, `services/ledger`, `packages/finance`.

## Getting started

**Requirements:** Node.js 22 or newer, pnpm 10, Python 3.12 or newer for scoring, and a free [Neon](https://neon.com) account.

On Windows, if `pnpm` fails to start, run `corepack disable` and then `npm install -g pnpm@10`.

```bash
git clone https://github.com/WayMark-Foundation/Trust-Lend.git
cd Trust-Lend
pnpm install
```

**1. Create databases.** One Neon project each for `identity` and `review-audit`.

**2. Generate keys.** `node tools/gen-keys.mjs` prints the signing keys and a service key. Keep them private.

**3. Create a `.env` file in each service folder** (git-ignored, never commit). Variable names are in [`.env.example`](.env.example).

| Service | Variables |
|---|---|
| identity | `PORT`, `DATABASE_URL`, `JWT_PRIVATE_KEY_B64`, `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL` |
| review-audit | `PORT`, `DATABASE_URL`, `MIGRATE_DATABASE_URL` (optional), `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY` |
| kyc, consent, lending | `PORT`, `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL` |

The public key and the service key must be identical in every service.

**4. Create tables and demo accounts.**

```bash
pnpm --filter @trustlend/identity migrate
pnpm --filter @trustlend/identity seed
pnpm --filter @trustlend/review-audit migrate
```

`seed` creates a demo officer and admin. Set `SEED_PASSWORD` to choose their password.

**5. Run the Node services and the web app.**

```bash
pnpm dev
```

Open http://localhost:3000. Add `--filter` to run fewer services on a small laptop, for example `pnpm --filter @trustlend/identity dev`.

**6. Run scoring (separate, Python).**

```bash
cd services/scoring
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt        # Windows: .venv\Scripts\python.exe
.venv/bin/python -m uvicorn main:app --port 4007
```

**7. Run the demo.**

```bash
pnpm demo:quick   # register, log in, view the audit log, verify
pnpm demo         # also runs the tamper test (needs the Neon SQL editor)
```

**Tests:** `pnpm test` for the Node packages, and `python -m pytest` inside `services/scoring`.

If a Neon host name will not resolve on your network, set your DNS servers to 1.1.1.1 and 8.8.8.8. Free Neon databases also pause when idle, so the first request after a break can be slow.

## Roadmap

1. **Foundations (done):** identity, audit chain, shared package, contracts, skeleton services, UI shell, scoring features, demo script.
2. **Borrower pipeline (in progress):** mock bank and Account Aggregator, consent, screening, trained model with reasons, affordability check, income-cycle repayment plans, officer review queue, and web wiring.
3. **Lender marketplace (planned):** lender role, onboarding and verification, listings and matching, wallets and escrow, repayment payouts.
4. **Trust and polish (planned):** PII guard, model fingerprint, duplicate-ID check, the differentiator module, final demo. Final presentation: 15 Jan 2027.

**Known limits:**
- The audit chain detects edited and mid-chain deleted entries, but not the removal of only the newest entries.
- The audit service does not yet use an insert-only database role.
- The scoring model will be trained on synthetic data, so it learns our generator's rules. We plan to test it on a public dataset too.
- Tokens are stored in the browser's local storage, which is acceptable for a prototype but not for production.

## Team

| Name | Focus |
|---|---|
| Jeet Burman | Team lead, architecture, backend services, integration |
| Samrajnee Bhattacharjee | Scoring, consent, web wiring, presentation |
| Sony Dey | Mock bank and Account Aggregator, finance library, tests |
| Soumyajit Podder | UI pages |

## Contributing

Work is issue-driven: take an issue, make one small change on a branch, and open a pull request with `Closes #<issue number>`. See [CONTRIBUTING.md](CONTRIBUTING.md) and [CONTEXT.md](CONTEXT.md) for the conventions.

## License

Released under the [Apache License 2.0](LICENSE).