"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StepTracker, type StepStatus, type TrackerStep } from "@/components/applicant/StepTracker";
import { Card, PageHeader } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import {
  activeLoanConsent,
  errorMessage,
  formatDate,
  getApplications,
  getConsents,
  latestApplication,
  type Application,
  type Consent,
} from "@/lib/lending";

interface DashboardData {
  name: string;
  consent: Consent | null;
  ended: Consent | null;
  application: Application | null;
}

function buildSteps(consent: Consent | null, application: Application | null): TrackerStep[] {
  const hasApplication = application !== null;
  const consentStatus: StepStatus = hasApplication || consent ? "done" : "current";
  const statementStatus: StepStatus = hasApplication ? "done" : consent ? "current" : "waiting";
  const scoreStatus: StepStatus = hasApplication ? "done" : "waiting";
  const decisionStatus: StepStatus = !application ? "waiting" : application.status === "PENDING_OFFICER" ? "current" : "done";
  return [
    { label: "Upload ID", status: "waiting" },
    { label: "Screening", status: "waiting" },
    { label: "Consent", status: consentStatus },
    { label: "Bank statement", status: statementStatus },
    { label: "Score", status: scoreStatus },
    { label: "Loan decision", status: decisionStatus },
    { label: "Repayments", status: "waiting" },
  ];
}

function nextStep(consent: Consent | null, application: Application | null): { text: string; href: string; label: string } {
  if (application && application.status === "PENDING_OFFICER") {
    return { text: "Your application is waiting for an officer.", href: "/applicant/loan", label: "View application status" };
  }
  if (application) {
    return { text: "Your application has been decided.", href: "/applicant/loan", label: "View your decision" };
  }
  if (consent) {
    return { text: "Choose your loan amount and repayment plan.", href: "/applicant/plan", label: "Choose your loan" };
  }
  return { text: "Start by giving permission to read your bank statement.", href: "/applicant/consent", label: "Give consent" };
}

export default function ApplicantPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([apiFetch<{ fullName: string }>("/api/identity/auth/me"), getConsents(), getApplications()])
      .then(([me, consents, applications]) => {
        if (cancelled) return;
        const consent = activeLoanConsent(consents);
        const newest =
          consents
            .filter((c) => c.purpose === "loan_scoring")
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
        setData({
          name: me.fullName.split(" ")[0] || me.fullName,
          consent,
          ended: consent ? null : newest,
          application: latestApplication(applications),
        });
      })
      .catch((error) => {
        if (!cancelled) setFailure(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failure) {
    return (
      <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
        {failure}
      </p>
    );
  }
  if (!data) return <p className="text-sm">Loading...</p>;

  const next = nextStep(data.consent, data.application);

  return (
    <>
      <PageHeader title={`Hello, ${data.name}`} subtitle="Here is where your application stands." />
      <Card>
        <h2 className="mb-4 text-base font-semibold">Application progress</h2>
        <StepTracker steps={buildSteps(data.consent, data.application)} />
        <p className="mt-4 text-xs text-text/60">
          ID upload and screening are not connected to a live service yet, so they stay at Waiting.{" "}
          <Link href="/applicant/upload-id" className="underline">
            Open the sample ID upload page
          </Link>
        </p>
      </Card>
      {data.ended && !data.consent && (
        <Card className="mt-4">
          <h2 className="text-base font-semibold">
            {data.ended.status === "REVOKED" ? "You revoked your consent" : "Your consent expired"}
          </h2>
          <p className="mt-2 text-sm">
            {data.ended.status === "REVOKED" ? "Revoked" : "Expired"} on {formatDate(data.ended.revokedAt ?? data.ended.expiresAt)}. We can no longer read your bank statement.
            {data.application ? " Your existing application was already assessed and stays with the officer." : ""}
          </p>
          <Link href="/applicant/consent" className="mt-3 inline-block text-sm font-medium text-brand underline">
            Give consent again
          </Link>
        </Card>
      )}
      <Card className="mt-4">
        <h2 className="text-base font-semibold">Next step</h2>
        <p className="mt-2 text-sm">{next.text}</p>
        <Link href={next.href} className="mt-3 inline-block text-sm font-medium text-brand underline">
          {next.label}
        </Link>
      </Card>
    </>
  );
}
