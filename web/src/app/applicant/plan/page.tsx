"use client";

import { useState } from "react";
import { Badge, Button, Card, PageHeader } from "@/components/ui"; // ADAPT
import { PlanChart } from "@/components/loan/PlanChart";
import { formatRupees } from "@/lib/format";
import { loanPrincipalPaise, monthlyLeftoverPaise, planMonths } from "@/mocks/plan";

function assessAffordability(averagePaise: number, leftoverPaise: number): string {
  const percent = Math.round((averagePaise * 100) / leftoverPaise);
  const compare = `Your average instalment is ${formatRupees(averagePaise)} a month, which is ${percent}% of the ${formatRupees(leftoverPaise)} you have left over each month.`;

  if (averagePaise * 100 <= leftoverPaise * 60) {
    return `${compare} This looks comfortable: you keep most of your spare cash even in the busiest months.`;
  }
  if (averagePaise <= leftoverPaise) {
    return `${compare} This is manageable but tight. Little is left after paying, so an unexpected cost could be hard.`;
  }
  return `${compare} This is more than you can comfortably repay. Consider a smaller amount or a longer plan.`;
}

export default function RepaymentPlanPage() {
  const [accepted, setAccepted] = useState(false);

  const totalPaise = planMonths.reduce((sum, m) => sum + m.instalmentPaise, 0);
  const averagePaise = Math.round(totalPaise / planMonths.length);

  return (
    <main className="bg-bg p-4 sm:p-6">
      <PageHeader title="Your repayment plan" /> {/* ADAPT */}

      <div className="my-3 flex flex-wrap items-center gap-2">
        {/* ADAPT: Badge may take a variant prop */}
        <Badge>{accepted ? "Waiting for officer approval" : "Proposed"}</Badge>
        <span className="text-sm text-text">
          Loan {formatRupees(loanPrincipalPaise)}, total to repay {formatRupees(totalPaise)} over{" "}
          {planMonths.length} months
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-lg font-semibold text-text">Instalments by month</h2>
          <PlanChart months={planMonths} />
        </Card>

        <Card>
          <h2 className="mb-2 text-lg font-semibold text-text">Is this affordable?</h2>
          <p className="text-text">{assessAffordability(averagePaise, monthlyLeftoverPaise)}</p>
          <p className="mt-2 text-sm text-text">
            Instalments are higher in months when your income is higher, and lower in lean months.
          </p>
          <div className="mt-4">
            <Button onClick={() => setAccepted(true)} disabled={accepted}>
              {accepted ? "Plan accepted" : "Accept plan"}
            </Button>
          </div>
          {accepted && (
            <p className="mt-2 text-sm text-brand" role="status">
              Your plan was sent. An officer will review it before the loan is approved.
            </p>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="mb-2 text-lg font-semibold text-text">Plan table</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-text">
            <thead>
              <tr>
                <th className="py-1 pr-3">Month</th>
                <th className="py-1 pr-3">Income band</th>
                <th className="py-1">Instalment</th>
              </tr>
            </thead>
            <tbody>
              {planMonths.map((m) => (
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
    </main>
  );
}