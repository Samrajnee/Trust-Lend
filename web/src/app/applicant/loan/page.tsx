"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ReasonList } from "@/components/loan/ReasonList";
import { ScoreCard } from "@/components/loan/ScoreCard";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatRupees } from "@/lib/format";
import {
  errorMessage,
  formatDate,
  getApplications,
  latestApplication,
  toReasons,
  type Application,
  type ApplicationStatus,
  type PlanType,
} from "@/lib/lending";

const STATUS: Record<ApplicationStatus, { label: string; tone: "success" | "neutral" | "warn"; note: string }> = {
  PENDING_OFFICER: {
    label: "Waiting for officer review",
    tone: "neutral",
    note: "An officer reviews every application. The result will appear here.",
  },
  APPROVED: { label: "Approved", tone: "success", note: "An officer approved your application." },
  REJECTED: { label: "Not approved", tone: "warn", note: "An officer did not approve this application." },
};

const PLAN_NAME: Record<PlanType, string> = {
  equal: "Equal instalments",
  income_cycle: "Follows your income",
};

export default function LoanStatusPage() {
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [application, setApplication] = useState<Application | null>(null);

  useEffect(() => {
    let cancelled = false;
    getApplications()
      .then((list) => {
        if (!cancelled) setApplication(latestApplication(list));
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

  let body;
  if (loading) {
    body = <p className="text-sm">Loading...</p>;
  } else if (failure) {
    body = (
      <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
        {failure}
      </p>
    );
  } else if (!application) {
    body = (
      <Card>
        <h2 className="text-base font-semibold">No application yet</h2>
        <p className="mt-2 text-sm text-text/80">When you apply for a loan, your score and decision will appear here.</p>
        <Link href="/applicant/plan" className="mt-3 inline-block text-sm font-medium text-brand underline">
          Choose your loan
        </Link>
      </Card>
    );
  } else {
    const status = STATUS[application.status];
    const { score, annualRatePercent } = application.assessment;
    body = (
      <div className="grid gap-4 md:grid-cols-2">
        <ScoreCard score={score.score} band={score.riskBand} />
        <Card>
          <h2 className="text-base font-semibold">Decision</h2>
          <div className="mt-3">
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <p className="mt-3 text-sm text-text/80">{status.note}</p>
          {application.decision && (
            <p className="mt-3 text-sm">
              Officer note: {application.decision.reason}
              <span className="block text-text/60">Decided on {formatDate(application.decision.decidedAt)}</span>
            </p>
          )}
        </Card>
        <Card className="md:col-span-2">
          <h2 className="mb-4 text-base font-semibold">Your application</h2>
          <p className="text-sm">
            {formatRupees(application.amountPaise)} over {application.tenureMonths} months at {annualRatePercent}% a
            year, with the plan: {PLAN_NAME[application.planType]}. Applied on {formatDate(application.createdAt)}.
          </p>
        </Card>
        <Card className="md:col-span-2">
          <h2 className="mb-4 text-base font-semibold">Reasons for your score</h2>
          <ReasonList reasons={toReasons(score.reasons)} />
        </Card>
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Loan status" subtitle="Your score, the reasons behind it, and where your decision stands." />
      {body}
    </>
  );
}
