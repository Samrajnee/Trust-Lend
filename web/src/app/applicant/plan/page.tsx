"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { PlanChart } from "@/components/loan/PlanChart";
import { apiFetch } from "@/lib/api";
import { formatRupees } from "@/lib/format";
import {
  activeLoanConsent,
  errorMessage,
  getApplications,
  getConsents,
  toPlanMonths,
  type Application,
  type Consent,
  type PlanType,
  type Quote,
} from "@/lib/lending";

// These limits mirror the lending service's policy. The service checks them again.
const MIN_AMOUNT_PAISE = 1_000_000;
const MAX_AMOUNT_PAISE = 50_000_000;
const MIN_MONTHS = 3;
const MAX_MONTHS = 24;

const PLAN_LABEL: Record<PlanType, { title: string; text: string }> = {
  equal: { title: "Equal instalments", text: "The same amount every month." },
  income_cycle: { title: "Follows your income", text: "Higher in strong months, lower in lean ones." },
};

function validate(rupees: string, months: string): { rupees?: string; months?: string } {
  const errors: { rupees?: string; months?: string } = {};
  const r = Number(rupees);
  const m = Number(months);
  if (rupees.trim() === "" || !Number.isInteger(r) || r * 100 < MIN_AMOUNT_PAISE || r * 100 > MAX_AMOUNT_PAISE) {
    errors.rupees = `Enter a whole amount between ${formatRupees(MIN_AMOUNT_PAISE)} and ${formatRupees(MAX_AMOUNT_PAISE)}`;
  }
  if (months.trim() === "" || !Number.isInteger(m) || m < MIN_MONTHS || m > MAX_MONTHS) {
    errors.months = `Enter a whole number of months between ${MIN_MONTHS} and ${MAX_MONTHS}`;
  }
  return errors;
}

export default function RepaymentPlanPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [openApplication, setOpenApplication] = useState<Application | null>(null);
  const [rupees, setRupees] = useState("");
  const [months, setMonths] = useState("");
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [planType, setPlanType] = useState<PlanType>("income_cycle");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getConsents(), getApplications()])
      .then(([consents, applications]) => {
        if (cancelled) return;
        setConsent(activeLoanConsent(consents));
        setOpenApplication(applications.find((a) => a.status === "PENDING_OFFICER") ?? null);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const errors = submittedOnce ? validate(rupees, months) : {};

  async function handleQuote() {
    setSubmittedOnce(true);
    setFailure(null);
    if (!consent || Object.keys(validate(rupees, months)).length > 0) return;
    setBusy(true);
    try {
      const q = await apiFetch<Quote>("/api/lending/quotes", {
        method: "POST",
        body: JSON.stringify({
          consentId: consent.id,
          amountPaise: Number(rupees) * 100,
          tenureMonths: Number(months),
        }),
      });
      setQuote(q);
      const plans = q.assessment.plans;
      setPlanType(plans.income_cycle.affordable || !plans.equal.affordable ? "income_cycle" : "equal");
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleApply() {
    if (!consent || !quote) return;
    setBusy(true);
    setFailure(null);
    try {
      await apiFetch<Application>("/api/lending/applications", {
        method: "POST",
        body: JSON.stringify({
          consentId: consent.id,
          amountPaise: quote.amountPaise,
          tenureMonths: quote.tenureMonths,
          planType,
        }),
      });
      router.push("/applicant/loan");
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const selected = quote ? quote.assessment.plans[planType] : null;
  const sharePercent =
    selected && selected.worstShareOfLeftover !== null ? Math.round(selected.worstShareOfLeftover * 100) : null;

  let body;
  if (loading) {
    body = <p className="text-sm">Loading...</p>;
  } else if (loadError) {
    body = (
      <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
        {loadError}
      </p>
    );
  } else if (openApplication) {
    body = (
      <Card>
        <h2 className="text-lg font-semibold text-text">You already have an application</h2>
        <p className="mt-2 text-sm text-text">An officer is reviewing it. You can apply again once it has been decided.</p>
        <Link href="/applicant/loan" className="mt-3 inline-block text-sm font-medium text-brand underline">
          View application status
        </Link>
      </Card>
    );
  } else if (!consent) {
    body = (
      <Card>
        <h2 className="text-lg font-semibold text-text">We need your permission first</h2>
        <p className="mt-2 text-sm text-text">
          To prepare a loan offer we read your bank statement, and only with your active consent.
        </p>
        <Link href="/applicant/consent" className="mt-3 inline-block text-sm font-medium text-brand underline">
          Give consent
        </Link>
      </Card>
    );
  } else {
    body = (
      <div className="space-y-4">
        <Card>
          <h2 className="mb-3 text-lg font-semibold text-text">How much would you like to borrow?</h2>
          <div className="grid max-w-xl gap-4 sm:grid-cols-2">
            <Input
              label="Loan amount (Rs)"
              name="amount"
              type="number"
              inputMode="numeric"
              value={rupees}
              onChange={(event) => {
                setRupees(event.target.value);
                setQuote(null);
              }}
              error={errors.rupees}
            />
            <Input
              label="Repayment period (months)"
              name="months"
              type="number"
              inputMode="numeric"
              value={months}
              onChange={(event) => {
                setMonths(event.target.value);
                setQuote(null);
              }}
              error={errors.months}
            />
          </div>
          <Button className="mt-4" disabled={busy} aria-busy={busy} onClick={handleQuote}>
            {busy && !quote ? "Checking..." : "See repayment options"}
          </Button>
        </Card>

        {quote && selected && (
          <>
            <Card>
              <h2 className="mb-1 text-lg font-semibold text-text">Your options</h2>
              <p className="mb-3 text-sm text-text">
                Loan {formatRupees(quote.amountPaise)} over {quote.tenureMonths} months at{" "}
                {quote.assessment.annualRatePercent}% a year. You have about{" "}
                {formatRupees(quote.assessment.monthlyLeftoverPaise)} left over each month.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(Object.keys(PLAN_LABEL) as PlanType[]).map((key) => {
                  const plan = quote.assessment.plans[key];
                  const isSelected = key === planType;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setPlanType(key)}
                      className={`rounded-md border p-3 text-left text-sm ${
                        isSelected ? "border-brand bg-accent" : "border-secondary bg-card"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">{PLAN_LABEL[key].title}</span>
                        <Badge tone={plan.affordable ? "success" : "warn"}>
                          {plan.affordable ? "Affordable" : "Not affordable"}
                        </Badge>
                      </span>
                      <span className="mt-1 block">{PLAN_LABEL[key].text}</span>
                      <span className="mt-1 block">Total to repay {formatRupees(plan.totalPayablePaise)}</span>
                    </button>
                  );
                })}
              </div>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <h2 className="mb-2 text-lg font-semibold text-text">Instalments by month</h2>
                <PlanChart months={toPlanMonths(selected.schedule)} />
              </Card>

              <Card>
                <h2 className="mb-2 text-lg font-semibold text-text">Is this affordable?</h2>
                <p className="text-text">
                  {selected.affordable
                    ? "This plan is within your repayment limit."
                    : "This plan is more than you can comfortably repay."}
                  {sharePercent !== null &&
                    ` In your busiest month the instalment is ${sharePercent}% of the cash you have left over each month.`}
                </p>
                {!selected.affordable && (
                  <p className="mt-2 text-sm text-text">
                    {quote.assessment.maxAffordableAmountPaise > 0
                      ? `The most you can borrow on these terms is ${formatRupees(quote.assessment.maxAffordableAmountPaise)}.`
                      : "On these terms we could not find an amount you can comfortably repay."}
                  </p>
                )}
                {planType === "income_cycle" && (
                  <p className="mt-2 text-sm text-text">
                    Instalments are higher in months when your income is higher, and lower in lean months.
                  </p>
                )}
                <div className="mt-4">
                  <Button onClick={handleApply} disabled={!selected.affordable || busy} aria-busy={busy}>
                    {busy ? "Sending..." : "Apply with this plan"}
                  </Button>
                </div>
              </Card>
            </div>

            <Card>
              <h2 className="mb-2 text-lg font-semibold text-text">Plan table</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-text">
                  <thead>
                    <tr>
                      <th className="py-1 pr-3">Month</th>
                      <th className="py-1 pr-3">Instalment level</th>
                      <th className="py-1">Instalment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {toPlanMonths(selected.schedule).map((m) => (
                      <tr key={m.month}>
                        <td className="py-1 pr-3">{m.label}</td>
                        <td className="py-1 pr-3">{m.band}</td>
                        <td className="py-1">{formatRupees(m.instalmentPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}

        {failure && (
          <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {failure}
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Your loan and repayment plan"
        subtitle="Choose an amount, see what repaying would look like, then apply."
      />
      {body}
    </div>
  );
}
