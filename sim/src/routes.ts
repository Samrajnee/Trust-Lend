import { randomUUID } from "node:crypto";
import { AppError } from "@trustlend/common";
import { Router } from "express";
import { z } from "zod";
import { generateStatement } from "./generator/statement";
import type { Profile, Transaction } from "./generator/types";

export interface SimDeps {
  now?: () => Date;
}

const ACCOUNTS: Record<string, { profile: Profile; seed: number }> = {
  "acc-riya": { profile: "steady_salaried", seed: 101 },
  "acc-arjun": { profile: "gig_irregular", seed: 202 },
  "acc-meera": { profile: "low_balance_risky", seed: 303 },
};

function assertAccount(accountId: string) {
  if (!Object.hasOwn(ACCOUNTS, accountId)) {
    throw new AppError(404, "ACCOUNT_NOT_FOUND", `Unknown account ${accountId}`);
  }
}

function statementFor(accountId: string, months: number): Transaction[] {
  assertAccount(accountId);
  const { profile, seed } = ACCOUNTS[accountId];
  return generateStatement({ profile, seed, months });
}

const monthsQuery = z.object({ months: z.coerce.number().int().min(1).max(12).default(6) });
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");
const createConsentSchema = z
  .strictObject({
    accountId: z.string().min(1),
    purpose: z.string().min(1).max(100),
    fromDate: dateString,
    toDate: dateString,
    expiresAt: z.iso.datetime({ offset: true }),
  })
  .refine((v) => v.fromDate <= v.toDate, { message: "fromDate must not be after toDate", path: ["fromDate"] });

type StoredStatus = "PENDING" | "ACTIVE" | "REVOKED";
interface StoredConsent {
  handle: string;
  accountId: string;
  purpose: string;
  fromDate: string;
  toDate: string;
  expiresAt: string;
  status: StoredStatus;
}

export function createSimRouter(deps: SimDeps = {}) {
  const now = deps.now ?? (() => new Date());
  const consents = new Map<string, StoredConsent>();
  const router = Router();

  const view = (c: StoredConsent) => ({
    consentHandle: c.handle,
    accountId: c.accountId,
    purpose: c.purpose,
    fromDate: c.fromDate,
    toDate: c.toDate,
    expiresAt: c.expiresAt,
    status: c.status !== "REVOKED" && now().getTime() >= Date.parse(c.expiresAt) ? "EXPIRED" : c.status,
  });

  const find = (handle: string) => {
    const c = consents.get(handle);
    if (!c) throw new AppError(404, "CONSENT_NOT_FOUND", "Unknown consent handle");
    return c;
  };

  router.get("/bank/accounts/:accountId/statement", (req, res) => {
    const { months } = monthsQuery.parse(req.query);
    res.json({
      accountId: req.params.accountId,
      currency: "INR",
      transactions: statementFor(req.params.accountId, months),
    });
  });

  router.post("/aa/consents", (req, res) => {
    const body = createConsentSchema.parse(req.body);
    assertAccount(body.accountId);
    const consent: StoredConsent = { handle: randomUUID(), ...body, status: "PENDING" };
    consents.set(consent.handle, consent);
    res.status(201).json({ consentHandle: consent.handle, status: "PENDING" });
  });

  router.post("/aa/consents/:handle/approve", (req, res) => {
    const c = find(req.params.handle);
    if (c.status === "REVOKED") throw new AppError(409, "CONFLICT", "Consent was already revoked");
    c.status = "ACTIVE";
    res.json(view(c));
  });

  router.post("/aa/consents/:handle/revoke", (req, res) => {
    const c = find(req.params.handle);
    c.status = "REVOKED";
    res.json(view(c));
  });

  router.get("/aa/consents/:handle", (req, res) => {
    res.json(view(find(req.params.handle)));
  });

  router.get("/aa/data/:handle", (req, res) => {
    const c = find(req.params.handle);
    if (view(c).status !== "ACTIVE") {
      throw new AppError(403, "CONSENT_NOT_ACTIVE", "Consent is not active");
    }
    const transactions = statementFor(c.accountId, 12).filter((t) => t.date.slice(0, 10) >= c.fromDate && t.date.slice(0, 10) <= c.toDate);
    res.json({
      consentHandle: c.handle,
      accountId: c.accountId,
      currency: "INR",
      fromDate: c.fromDate,
      toDate: c.toDate,
      transactions,
    });
  });

  return router;
}