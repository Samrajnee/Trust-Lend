# TrustLend

**Fair, explainable lending for people with no credit history, built on consent and a tamper-evident audit trail.**

TrustLend is a final-year student prototype of a lending marketplace. An applicant gives time-limited consent to share bank data, is scored from real cash flow with plain-English reasons, and applies for a loan with a repayment plan that fits their income. An officer makes the final decision. Banks, lending institutions and individual lenders will publish loan and grant offers in a marketplace that everyone can browse, and applicants will see the best matches for their profile. Every important action is written to a hash-chained audit log that detects tampering.

> **Prototype notice:** all data and all money are synthetic. TrustLend is *inspired by* the Account Aggregator framework, RBI digital lending guidelines and the DPDP Act 2023. It makes no claim of compliance with any of them, and it never promises returns to lenders or approval to borrowers.

**Status as of 1 Jan 2027:** the borrower pipeline works end to end (consent, scoring features, quote, application, officer decision) and the web app is wired to it. The trained model, ID screening and the lender marketplace are still to come. See [Service status](#service-status).

---

## Why TrustLend

Gig workers and first-time earners often have steady income but no credit file, so lenders cannot score them. Their bank statements show real ability to repay, but sharing them needs trust and control. TrustLend scores from bank statements shared **only with consent**, explains every score, keeps a human in the loop, and records everything in a log nobody can quietly edit.

## What works today

- **Accounts and roles:** register and log in as applicant, officer, admin or lender. Every role lands on its own pages, and the other pages are guarded.
- **Consent:** give time-limited consent (7, 30 or 90 days), see its expiry, and revoke it at any time. The bank statement is released only while consent is active.
- **Mock bank and Account Aggregator:** seeded synthetic statements with three profiles (steady salaried, gig worker, low-balance risky), released only against active consent.
- **Scoring features:** an API that turns a bank statement into income, income stability, surplus, low-balance days and seasonality fields.
- **Loan quote and application:** two repayment plans (equal instalments, and instalments that follow the borrower's income cycle) with an affordability check, priced by risk band.
- **Officer review:** a queue with the full assessment (score, reasons, income facts, plan) and a decision with a written reason that the applicant can see.
- **Audit log:** a hash-chained log with a `verify` endpoint that names the exact entry where history was changed, and an admin page to read and verify it.
- **Service-to-service security:** short-lived service tokens between services, with strict rules about which service may call which.
- **Shared foundations:** common package (auth, errors, logging, audit client), finance library (integer-paise money maths), API conventions, a service generator, and CI that must pass before anything merges.
- **Demos:** `pnpm demo` (login, audit chain and a tamper test) and `pnpm demo:borrower` (the whole borrower journey with checks).

Still on sample data: the ID upload page, the lender screens and the landing page.

## Design goals

- **Consent first:** purpose, scope and expiry are recorded, and consent can be revoked.
- **Explainable:** every score comes with reasons a person can read.
- **Human in the loop:** the AI explains, an officer decides. Unclear matches and low-confidence scores will go to a review queue.
- **Accountable:** every service writes to the same tamper-evident log.
- **Fits the borrower's income:** repayment plans follow the income cycle, and an affordability check stops loans that would squeeze the borrower (built).
- **Marketplace (planned):** lending institutions, banks and individual lenders publish loan and grant offers. Everyone can browse them, applicants see best matches with a reason, and TrustLend's officers decide applications (lenders' own officers may be added later).
- **Further differentiators (in design):** a model fingerprint, a PII guard and a duplicate-ID check. One more differentiator module will plug into the reserved slot in the architecture.

## Who uses TrustLend

| Role | What they do | Status |
|---|---|---|
| **Applicant** | Gives consent, gets a score with reasons, chooses a repayment plan, applies, and sees the decision. | Built. Browsing offers and repayments are planned. |
| **Lender organisation** (bank, lending institution or individual) | Registers, is verified by an admin, and publishes loan and grant offers. | Registration and verification built. Offers planned. |
| **TrustLend officer** | Reviews every application (score, reasons, income facts, plan) and approves or rejects with a written reason. | Built |
| **Platform admin** | Reads and verifies the audit log, and verifies lender organisations. | Built |

## The journeys

**Applicant (example: Riya)**
1. Signs up and logs in.
2. Enters ID details, which are screened (planned).
3. Gives consent: what data, why, and for how long.
4. A mock bank statement is released, only while consent is active.
5. Browses the marketplace of lender offers and sees best matches, each with a reason (planned).
6. Applies. The system scores her cash flow, shows two repayment plans and checks affordability.
7. An officer approves or rejects with a written reason.
8. If approved, the money is disbursed and repaid through a simulated ledger (planned).

**Lender organisation (planned)**
1. Registers as a bank, lending institution or individual lender and accepts the risk declarations.
2. An admin verifies the organisation.
3. Publishes offers: loans or grants, with amount range, period, interest rate and who they are for.
4. TrustLend's officers review applications to those offers, with the score, reasons and income summary, and decide.
5. Approved loans are disbursed and repaid through the simulated ledger.

## Architecture

```mermaid
flowchart TD
  web["Web app (Next.js): applicant, lender, officer, admin"]
  subgraph borrower["Borrower side"]
    kyc["kyc: ID check, screening"]
    consent["consent: permission records, statement release"]
    scoring["scoring (Python): features, score, reasons"]
    lending["lending: quotes, applications, decisions"]
  end
  subgraph lenderside["Lender side"]
    lonb["lender-onboarding: organisations, verification"]
    market["marketplace: offers, best matches"]
    ledger["ledger: disbursement, repayments"]
    usp["Differentiator slot (in design)"]
  end
  identity["identity: login, roles, tokens"]
  sim["sim: mock bank, Account Aggregator, payment rail"]
  audit["review-audit: hash-chained log, review queue"]
  notify["notifications (Spring Boot): reminders"]

  web --> identity
  web --> kyc
  web --> consent
  web --> lending
  web --> lonb
  web --> market
  web --> audit
  consent --> sim
  lending --> consent
  lending --> scoring
  lending -- offer terms --> market
  market --> lonb
  lending -- disburse and collect --> ledger
  ledger --> sim
  lending -.reminders.-> notify
  identity -.events.-> audit
  kyc -.events.-> audit
  consent -.events.-> audit
  scoring -.events.-> audit
  lending -.events.-> audit
  lonb -.events.-> audit
  market -.events.-> audit
  ledger -.events.-> audit

  classDef active fill:#E1F3EC,stroke:#0B5A44,color:#0B5A44,stroke-width:2px;
  classDef partial fill:#FAEBD7,stroke:#B7791F,color:#6b4410;
  classDef planned fill:#f2f2f2,stroke:#999999,color:#555555,stroke-dasharray:4 3;
  class identity,audit,consent,sim,lonb active;
  class lending,scoring,web partial;
  class kyc,market,ledger,usp,notify planned;
```

Green = **active** (works end to end). Amber = **partial** (runs, with some features built). Gray dashed = **planned** (skeleton or not started).

How the pieces fit together:
- Each service has **one job and its own database** (a separate Neon project). No service reads another's database.
- Services talk over **HTTP** using the agreed formats in [`contracts/`](contracts/).
- Login issues an **RS256-signed token**. Every other service verifies it with the public key, so no service needs the user's password.
- **Public routes** accept user tokens only. **Routes under `/internal/`** accept service tokens only. A service gets a 5-minute service token from identity by presenting its own key, and each route lists the services allowed to call it. The full rules are in [`contracts/conventions.md`](contracts/conventions.md), section 6.
- Every service sends events to **review-audit**, which links each entry to the previous one with a SHA-256 hash.

## Service status

| Service | Port | Tech | Status | Today | Next |
|---|---|---|---|---|---|
| **identity** | 4001 | TypeScript, Express 5, Postgres | Active | Register, login, signed tokens, key endpoint, `/auth/me`, service tokens, roles (applicant, officer, admin, lender) | None planned |
| **review-audit** | 4005 | TypeScript, Express 5, Postgres | Active | Hash-chained log, list, `/audit/verify` | Review queue, insert-only database role |
| **consent** | 4003 | TypeScript, Express 5, Postgres | Active | Create, list, revoke, expiry, statement release to lending only | Statement window on whole calendar months |
| **sim** | 4006 | TypeScript, Express 5 | Active | Seeded statement generator, mock bank, consent-gated mock Account Aggregator, service-token protected | Standard timestamps and ids, more overlap between profiles, payment rail |
| **lending** | 4004 | TypeScript, Express 5, Postgres | Partial | Quotes, applications with two plans and an affordability check, officer decisions | Offer-based terms, repayment records |
| **scoring** | 4007 | Python, FastAPI | Partial | `/features` (with seasonality), service-token check, audit events. `/score` is still a stub | Trained model, reasons, confidence |
| **web** | 3000 | Next.js, Tailwind | Partial | Wired: login, register, applicant dashboard, consent, plan, loan status, officer queue, admin audit. Sample data: ID upload, lender screens, landing | Marketplace and lender screens, landing page |
| **kyc** | 4002 | TypeScript | Skeleton | Health, token check, audit event | ID intake, fuzzy screening, document risk tier, duplicate-ID check |
| **lender-onboarding** | 4008 | TypeScript, Express 5, Postgres | Active | Register an organisation with risk declarations, admin verification, lookups for marketplace | Bank-account check (mock) |
| **marketplace** | 4009 | TypeScript | Skeleton | Health, token check, audit event | Loan and grant offers, public list, best matches |
| **ledger** | 4010 | TypeScript | Skeleton | Health, token check, audit event | Simulated disbursement and repayments |
| **notifications** | 4011 | Java, Spring Boot | Planned | None | Repayment reminders |

## Consent and lending

**Consent service**
- `POST /consents` (applicant): purpose `loan_scoring` (needs a bank `accountId`) or `listing_to_lenders`, for 7, 30 or 90 days. For loan scoring it also creates and approves the matching consent at the mock Account Aggregator.
- `GET /consents`, `GET /consents/:id`, `POST /consents/:id/revoke`.
- The status (`ACTIVE`, `EXPIRED`, `REVOKED`) is worked out from the dates whenever it is read.
- Internal: only lending can fetch the statement. After a revoke or expiry it gets `403 CONSENT_NOT_ACTIVE`.

**Lending service**
- `POST /quotes`: the full assessment (statement, features, score, two plans), saving nothing.
- `POST /applications`: runs the assessment again and refuses plans that are not affordable (`422 NOT_AFFORDABLE`). One open application per person.
- `GET /applications`, `GET /applications/:id`.
- Officer: `GET /officer/applications?status=` and `POST /applications/:id/decision` (approve or reject, with a written reason of at least 10 characters).
- Prototype policy today: amount Rs 10,000 to Rs 5,00,000, tenure 3 to 24 months, annual rate by risk band (12, 16 or 22 percent). A plan is affordable when every instalment stays within 40% of the borrower's leftover cash (average monthly income times the surplus ratio). Interest rates will come from the lender's offer once the marketplace exists.

## Scoring service

`/features` and `/score` accept only a service token from `lending`. `GET /health` is open.

- `POST /features`: takes a list of transactions (`date`, `amountPaise`, `balancePaise`, `category`) and returns `avgMonthlyIncomePaise`, `incomeStability`, `surplusRatio` and `lowBalanceDays`, plus seasonality fields.
  - Every credit counts as income, because Account Aggregator data has no reliable categories.
  - `lowBalanceDays` counts every calendar day at or below Rs 500, carrying the balance forward on quiet days.
  - Transactions must be oldest first. Dates can be `YYYY-MM-DD` or a full ISO timestamp.
  - Seasonality: `monthlyIncome` (income per calendar month), `leanMonths` and `peakMonths` (months below 75% or above 125% of the mean, empty with fewer than 3 months of data) and `seasonalityIndex` (highest minus lowest month, divided by the mean).
- `POST /score`: currently returns a fixed example in the final response shape. The trained model with real reasons is in progress.
- `/score` sends a `score.computed` audit event. It never fails the request if the audit service is down.
- Errors use the platform's standard body, `{ "error": { "code", "message", "correlationId" } }`, and every response carries `X-Correlation-Id`.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js, React, Tailwind |
| Backend | TypeScript, Express 5, Zod, `pg` with plain SQL migrations |
| Scoring | Python, FastAPI, Pydantic (trained model planned) |
| Notifications (planned) | Java, Spring Boot |
| Data | PostgreSQL on Neon, one project per service |
| Auth | RS256 tokens (`jose`), scrypt password hashing, service tokens |
| Audit | SHA-256 hash chain |
| Process | pnpm workspaces, pull-request workflow, CI gate, GitHub issues and project board |

## Repository layout

```
services/
  identity/            login, roles, tokens, service tokens
  kyc/                 ID check and screening (skeleton)
  consent/             consent records and statement release
  lending/             quotes, applications, officer decisions
  review-audit/        hash-chained audit log and review queue
  scoring/             Python scoring service
  lender-onboarding/   lender organisations and admin verification
  marketplace/         loan and grant offers, matching (skeleton)
  ledger/              simulated disbursement and repayments (skeleton)
sim/                   mock bank and mock Account Aggregator
web/                   Next.js app
packages/common/       shared code: errors, logging, token helpers, audit and service clients
packages/finance/      EMI, repayment schedules, income-cycle plans, affordability (integer paise)
contracts/             API conventions, OpenAPI files, event JSON Schema
tools/                 key generators, service generator, demo scripts
ml/                    model training (in progress)
.github/               CI workflow, issue templates, CODEOWNERS
docs/, design/, tests/
```

Planned: `services/notifications` (Spring Boot).

## Getting started

**Requirements:** Node.js 22 or newer, pnpm 10, Python 3.12 or newer for scoring, and a free [Neon](https://neon.com) account.

On Windows, if `pnpm` fails to start, run `corepack disable` and then `npm install -g pnpm@10`.

```bash
git clone https://github.com/WayMark-Foundation/Trust-Lend.git
cd Trust-Lend
pnpm install
```

**1. Create databases.** One Neon project each for `identity`, `review-audit`, `consent`, `lending` and `lender-onboarding`.

**2. Generate keys.** `node tools/gen-keys.mjs` prints the signing keys and a service key. Keep them private.

**3. Create a `.env` file in each service folder** (git-ignored, never commit). The variable names are:

| Service | Variables |
|---|---|
| identity | `PORT`, `DATABASE_URL`, `JWT_PRIVATE_KEY_B64`, `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL`, `SERVICE_KEYS` |
| review-audit | `PORT`, `DATABASE_URL`, `MIGRATE_DATABASE_URL` (optional), `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY` |
| consent | `PORT`, `DATABASE_URL`, `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL`, `SERVICE_KEY`, `IDENTITY_URL`, `SIM_URL` (optional) |
| lending | `PORT`, `DATABASE_URL`, `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL`, `SERVICE_KEY`, `IDENTITY_URL`, `CONSENT_URL`, `SCORING_URL` |
| sim | `PORT`, `JWT_PUBLIC_KEY_B64` |
| scoring | `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL` |
| kyc | `PORT`, `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL` |
| lender-onboarding | `PORT`, `DATABASE_URL`, `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL` |
| marketplace, ledger | `PORT`, `JWT_PUBLIC_KEY_B64`, `AUDIT_SERVICE_KEY`, `REVIEW_AUDIT_URL`, `SERVICE_KEY`, `IDENTITY_URL` |

The public key and the audit service key must be identical in every service.

**4. Create the service keys.** `node tools/setup-service-keys.mjs` creates a key for each calling service, writes it into that service's `.env` as `SERVICE_KEY` (with `IDENTITY_URL`), and writes the matching list into identity's `SERVICE_KEYS`. It never prints the keys.

**5. Create tables and demo accounts.**

```bash
pnpm --filter @trustlend/identity migrate
pnpm --filter @trustlend/identity seed
pnpm --filter @trustlend/review-audit migrate
pnpm --filter @trustlend/consent migrate
pnpm --filter @trustlend/lending migrate
pnpm --filter @trustlend/lender-onboarding migrate
```

`seed` creates a demo officer, admin and lender (`officer@trustlend.test`, `admin@trustlend.test`, `lender@trustlend.test`). Set `SEED_PASSWORD` to choose their password.

**6. Run the Node services and the web app.**

```bash
pnpm dev
```

Open http://localhost:3000. Add `--filter` to run fewer services on a small laptop, for example `pnpm --filter @trustlend/identity dev`.

**7. Run scoring (separate, Python).** Set the variables from `services/scoring/.env` in your shell first, because the service reads the environment, not the file.

```bash
cd services/scoring
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt        # Windows: .venv\Scripts\python.exe
.venv/bin/python -m uvicorn main:app --port 4007
```

**8. Try it.** Register in the web app, then on the consent page enter one of the mock bank accounts: `acc-riya` (steady salaried), `acc-arjun` (gig worker) or `acc-meera` (low-balance risky).

**9. Run the demos.**

```bash
pnpm demo:quick      # register, log in, view the audit log, verify
pnpm demo            # also runs the tamper test (needs the Neon SQL editor)
pnpm demo:borrower   # the whole borrower journey, with checks (needs all services and scoring running)
```

`demo:borrower` logs in as the demo officer, so set `OFFICER_PASSWORD` (the seed password) in your shell first.

**Tests:** `pnpm test` for the Node packages, and `python -m pytest` inside `services/scoring`.

If a Neon host name will not resolve on your network, set your DNS servers to 1.1.1.1 and 8.8.8.8. Free Neon databases also pause when idle, so the first request after a break can be slow.

## Roadmap

1. **Foundations (done):** identity, audit chain, shared packages, contracts, CI, service tokens, UI shell, demo scripts.
2. **Borrower pipeline (mostly done):** consent, mock bank and Account Aggregator, scoring features, quotes, applications with income-cycle plans and an affordability check, officer decisions, and web wiring. Still to do: the trained model with reasons, ID screening (kyc), repayment records and reminders.
3. **Lender marketplace (in progress):** lender organisations and admin verification are built. Still to do: loan and grant offers, a marketplace everyone can browse, best matches for applicants, and simulated disbursement and repayments.
4. **Trust and polish (planned):** PII guard, model fingerprint, duplicate-ID check, the differentiator module, landing page and final demo. Final presentation: 15 Jan 2027.

**Known limits:**
- The audit chain detects edited and mid-chain deleted entries, but not the removal of only the newest entries.
- The audit service does not yet use an insert-only database role.
- `/score` is a stub until the trained model lands. The model will be trained on synthetic data, so it learns our generator's rules. We plan to test it on a public dataset too.
- Revoking consent stops any further reading of the bank statement, but it does not withdraw an application that was already assessed.
- The statement window is the last 210 days, which can start mid-month. A fix to whole calendar months is planned.
- Every application is decided by TrustLend's own officers. Lender-side officers are not built.
- ID upload, the lender screens and the landing page use sample data, and kyc is not connected yet.
- Tokens are stored in the browser's local storage, which is acceptable for a prototype but not for production.

## Team

| Name | Focus |
|---|---|
| Jeet Burman | Team lead, architecture, backend services, finance library, integration |
| Samrajnee Bhattacharjee | Scoring, service-token design, presentation |
| Sony Dey | Mock bank and Account Aggregator, notifications, tests |
| Soumyajit Podder | UI pages |

## Contributing

Work is issue-driven: take an issue, make one small change on a branch, and open a pull request with `Closes #<issue number>`. The `ci-gate` check must pass before a pull request can merge. See [CONTRIBUTING.md](CONTRIBUTING.md) and [CONTEXT.md](CONTEXT.md) for the conventions.

## License

Released under the [Apache License 2.0](LICENSE).