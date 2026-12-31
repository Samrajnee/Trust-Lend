"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ReasonList } from "@/components/loan/ReasonList";
import { ScoreCard } from "@/components/loan/ScoreCard";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { Table } from "@/components/ui/Table";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatRupees } from "@/lib/format";
import {
  errorMessage,
  formatDate,
  toReasons,
  type Application,
  type ApplicationStatus,
  type PlanType,
} from "@/lib/lending";

interface OfficerApplication extends Application {
  userId: string;
  consentId: string;
  decidedBy: string | null;
}

const FILTERS: { value: ApplicationStatus; label: string }[] = [
  { value: "PENDING_OFFICER", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];
const STATUS_LABEL: Record<ApplicationStatus, string> = {
  PENDING_OFFICER: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};
const STATUS_TONE: Record<ApplicationStatus, "success" | "neutral" | "warn"> = {
  PENDING_OFFICER: "neutral",
  APPROVED: "success",
  REJECTED: "warn",
};
const PLAN_NAME: Record<PlanType, string> = {
  equal: "Equal instalments",
  income_cycle: "Follows income",
};
const MIN_REASON = 10;
const MAX_REASON = 500;

const shortId = (id: string) => id.slice(0, 8);
const percent = (value: number | null) => (value === null ? "-" : `${Math.round(value * 100)}%`);

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-text/60">{label}</p>
      <p className="text-sm font-medium">{value}</p>
    </div>
  );
}

export default function OfficerPage() {
  const { role } = useAuth();
  const canDecide = role === "officer";
  const reasonId = useId();
  const latest = useRef(0);
  const [filter, setFilter] = useState<ApplicationStatus>("PENDING_OFFICER");
  const [items, setItems] = useState<OfficerApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (status: ApplicationStatus) => {
    const id = ++latest.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{ applications: OfficerApplication[] }>(
        `/api/lending/officer/applications?status=${status}`,
      );
      if (id === latest.current) setItems(res.applications);
    } catch (error) {
      if (id === latest.current) {
        setItems([]);
        setLoadError(errorMessage(error));
      }
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(filter);
  }, [filter, load]);

  const selected = items.find((a) => a.id === selectedId) ?? null;
  const assessment = selected ? selected.assessment : null;
  const plan = selected && assessment ? assessment.plans[selected.planType] : null;

  function changeFilter(next: ApplicationStatus) {
    setFilter(next);
    setSelectedId(null);
    setReason("");
    setReasonError(null);
    setFailure(null);
    setNotice(null);
  }

  function select(id: string) {
    setSelectedId(id);
    setReason("");
    setReasonError(null);
    setFailure(null);
    setNotice(null);
  }

  async function decide(decision: "approve" | "reject") {
    if (!selected) return;
    const trimmed = reason.trim();
    setFailure(null);
    if (trimmed.length < MIN_REASON) {
      setReasonError(`Write at least ${MIN_REASON} characters explaining your decision`);
      return;
    }
    if (trimmed.length > MAX_REASON) {
      setReasonError(`Keep the reason under ${MAX_REASON} characters`);
      return;
    }
    setReasonError(null);
    setBusy(true);
    try {
      await apiFetch(`/api/lending/applications/${selected.id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, reason: trimmed }),
      });
      setNotice(`Application ${shortId(selected.id)} was ${decision === "approve" ? "approved" : "rejected"}.`);
      setSelectedId(null);
      setReason("");
      await load(filter);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Review queue" subtitle="Check each application, then approve or reject it with a written reason." />

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => changeFilter(f.value)}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              filter === f.value ? "border-brand bg-accent font-medium text-brand" : "border-secondary bg-card"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className="mb-4 rounded-md bg-accent px-3 py-2 text-sm text-brand">
          {notice}
        </p>
      )}

      <Card>
        {loading ? (
          <p className="text-sm">Loading...</p>
        ) : loadError ? (
          <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {loadError}
          </p>
        ) : items.length === 0 ? (
          <p className="text-sm">No {STATUS_LABEL[filter].toLowerCase()} applications.</p>
        ) : (
          <Table
            headers={["Applicant", "Amount", "Months", "Plan", "Score", "Applied", "Action"]}
            rows={items.map((a) => [
              <span key="u" title={a.userId}>
                {shortId(a.userId)}
              </span>,
              formatRupees(a.amountPaise),
              String(a.tenureMonths),
              PLAN_NAME[a.planType],
              `${a.assessment.score.score} (${a.assessment.score.riskBand})`,
              formatDate(a.createdAt),
              <button
                key="a"
                type="button"
                className="font-medium text-brand underline"
                aria-label={`${a.status === "PENDING_OFFICER" ? "Review" : "View"} application ${shortId(a.id)}`}
                onClick={() => select(a.id)}
              >
                {a.status === "PENDING_OFFICER" ? "Review" : "View"}
              </button>,
            ])}
          />
        )}
      </Card>

      {selected && assessment && plan && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Card className="md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Application {shortId(selected.id)}</h2>
              <Badge tone={STATUS_TONE[selected.status]}>{STATUS_LABEL[selected.status]}</Badge>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Fact label="Applicant" value={shortId(selected.userId)} />
              <Fact label="Loan amount" value={formatRupees(selected.amountPaise)} />
              <Fact label="Repayment period" value={`${selected.tenureMonths} months`} />
              <Fact label="Interest rate" value={`${assessment.annualRatePercent}% a year`} />
              <Fact label="Plan chosen" value={PLAN_NAME[selected.planType]} />
              <Fact label="Applied on" value={formatDate(selected.createdAt)} />
            </div>
          </Card>

          <ScoreCard score={assessment.score.score} band={assessment.score.riskBand} />

          <Card>
            <h2 className="text-base font-semibold">Income and spending</h2>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <Fact label="Average monthly income" value={formatRupees(assessment.features.avgMonthlyIncomePaise)} />
              <Fact label="Left over each month" value={formatRupees(assessment.monthlyLeftoverPaise)} />
              <Fact label="Share of income kept" value={percent(assessment.features.surplusRatio)} />
              <Fact label="Income stability" value={percent(assessment.features.incomeStability)} />
              <Fact label="Low-balance days" value={String(assessment.features.lowBalanceDays)} />
              <Fact label="Model confidence" value={percent(assessment.score.confidence)} />
            </div>
            {assessment.score.confidence < 0.6 && (
              <p className="mt-3 text-sm text-warn">Low confidence: look at this application carefully.</p>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Repayment plan</h2>
              <Badge tone={plan.affordable ? "success" : "warn"}>{plan.affordable ? "Affordable" : "Not affordable"}</Badge>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <Fact label="Busiest month, share of leftover" value={percent(plan.worstShareOfLeftover)} />
              <Fact label="Total to repay" value={formatRupees(plan.totalPayablePaise)} />
            </div>
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-semibold">Reasons for the score</h2>
            <ReasonList reasons={toReasons(assessment.score.reasons)} />
          </Card>

          <Card className="md:col-span-2">
            <h2 className="text-base font-semibold">Decision</h2>
            {selected.status === "PENDING_OFFICER" ? (
              canDecide ? (
                <>
                  <label htmlFor={reasonId} className="mt-3 block text-sm font-medium">
                    Reason (the applicant will see this note)
                  </label>
                  <textarea
                    id={reasonId}
                    value={reason}
                    rows={3}
                    maxLength={MAX_REASON}
                    onChange={(event) => setReason(event.target.value)}
                    aria-invalid={reasonError ? true : undefined}
                    className={`mt-1 w-full rounded-md border bg-card px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand ${
                      reasonError ? "border-danger" : "border-secondary"
                    }`}
                  />
                  {reasonError && (
                    <p role="alert" className="mt-1 text-sm text-danger">
                      {reasonError}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-text/60">
                    {reason.trim().length}/{MAX_REASON} characters, at least {MIN_REASON}
                  </p>
                  {failure && (
                    <p role="alert" className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
                      {failure}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button disabled={busy} aria-busy={busy} onClick={() => decide("approve")}>
                      Approve
                    </Button>
                    <Button variant="danger" disabled={busy} aria-busy={busy} onClick={() => decide("reject")}>
                      Reject
                    </Button>
                  </div>
                </>
              ) : (
                <p className="mt-3 text-sm">Only officers can record a decision.</p>
              )
            ) : selected.decision ? (
              <p className="mt-3 text-sm">
                {selected.decision.reason}
                <span className="block text-text/60">
                  Decided on {formatDate(selected.decision.decidedAt)}
                  {selected.decidedBy ? ` by officer ${shortId(selected.decidedBy)}` : ""}
                </span>
              </p>
            ) : (
              <p className="mt-3 text-sm">No decision note was recorded.</p>
            )}
          </Card>
        </div>
      )}
    </>
  );
}