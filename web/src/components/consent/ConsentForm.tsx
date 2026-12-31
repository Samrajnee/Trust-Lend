"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Button, Card, Input } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { activeLoanConsent, errorMessage, formatDate, getConsents, type Consent } from "@/lib/lending";

export function ConsentForm() {
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<Consent | null>(null);
  const [revokedNotice, setRevokedNotice] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [duration, setDuration] = useState(30);
  const [agreed, setAgreed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getConsents()
      .then((list) => {
        if (!cancelled) setActive(activeLoanConsent(list));
      })
      .catch((error) => {
        if (!cancelled) setFailure(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const accountError = submitted && accountId.trim().length === 0 ? "Enter your bank account ID" : undefined;

  async function handleConsent() {
    setSubmitted(true);
    setFailure(null);
    if (accountId.trim().length === 0) return;
    setBusy(true);
    try {
      const created = await apiFetch<Consent>("/api/consent/consents", {
        method: "POST",
        body: JSON.stringify({ purpose: "loan_scoring", accountId: accountId.trim(), durationDays: duration }),
      });
      setActive(created);
      setRevokedNotice(false);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    if (!active) return;
    setBusy(true);
    setFailure(null);
    try {
      await apiFetch<Consent>(`/api/consent/consents/${active.id}/revoke`, { method: "POST" });
      setActive(null);
      setRevokedNotice(true);
      setAgreed(false);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm">Loading...</p>;

  return (
    <div className="space-y-6">
      {failure && (
        <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {failure}
        </p>
      )}

      {revokedNotice && !active && (
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-brand">Consent status</h2>
            <Badge tone="warn">REVOKED</Badge>
          </div>
          <p className="mt-3 text-sm">Your consent has been revoked.</p>
        </Card>
      )}

      <Card>
        <h2 className="text-lg font-semibold text-brand">Data sharing summary</h2>

        <div className="mt-4 space-y-4 text-sm">
          <div>
            <p className="font-medium text-brand">What</p>
            <p>Bank statements</p>
            {!active && (
              <div className="mt-2 max-w-sm">
                <Input
                  label="Bank account ID"
                  name="accountId"
                  type="text"
                  autoComplete="off"
                  value={accountId}
                  onChange={(event) => setAccountId(event.target.value)}
                  error={accountError}
                />
              </div>
            )}
          </div>

          <div>
            <p className="font-medium text-brand">Why</p>
            <p>Loan scoring</p>
          </div>

          <div>
            <p className="font-medium text-brand">How long</p>
            {active ? (
              <p>{active.durationDays} days</p>
            ) : (
              <select
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                className="mt-2 rounded-md border border-brand/20 bg-white px-3 py-2 text-sm"
              >
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
              </select>
            )}
          </div>
        </div>
      </Card>

      {!active && (
        <Card>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
              className="mt-1"
            />
            <span>I agree to share this data.</span>
          </label>

          <Button className="mt-5" disabled={!agreed || busy} aria-busy={busy} onClick={handleConsent}>
            {busy ? "Saving..." : "Give consent"}
          </Button>
        </Card>
      )}

      {active && (
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-brand">Consent status</h2>
            <Badge tone="success">ACTIVE</Badge>
          </div>

          <p className="mt-3 text-sm">
            Your consent expires on: <strong>{formatDate(active.expiresAt)}</strong>
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Button variant="danger" disabled={busy} onClick={handleRevoke}>
              Revoke consent
            </Button>
            <Link href="/applicant/plan" className="text-sm font-medium text-brand underline">
              Continue to choose your loan
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
