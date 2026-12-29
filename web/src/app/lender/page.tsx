"use client";

import { useState } from "react";
import { Badge, Card, PageHeader } from "@/components/ui"; // ADAPT: add Table here if it exports one
import { WalletCard } from "@/components/lender/WalletCard";
import { formatRupees } from "@/lib/format";
import {
  commitments,
  initialBalancePaise,
  repayments,
  type CommitmentStatus,
} from "@/mocks/portfolio";

export default function LenderPortfolioPage() {
  const [balancePaise, setBalancePaise] = useState(initialBalancePaise);

  return (
    <main className="bg-bg p-4 sm:p-6">
      <PageHeader title="Wallet and portfolio" /> {/* ADAPT */}

      <p className="my-3 rounded bg-warn-bg px-3 py-2 text-sm text-warn" role="note">
        Returns are not assured. You can lose some or all of the money you lend.
      </p>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-1">
          <WalletCard
            balancePaise={balancePaise}
            onTopUp={(paise) => setBalancePaise((current) => current + paise)}
          />
        </div>

        <div className="space-y-4 md:col-span-2">
          <Card>
            <h2 className="mb-2 text-lg font-semibold text-text">Commitments</h2>
            {/* The wrapper lets wide tables scroll sideways on a phone */}
            <div className="overflow-x-auto">
              {/* ADAPT: swap for the shared <Table> if it fits this shape */}
              <table className="w-full text-left text-sm text-text">
                <thead>
                  <tr>
                    <th className="py-1 pr-3">Listing</th>
                    <th className="py-1 pr-3">Amount</th>
                    <th className="py-1">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {commitments.map((c) => (
                    <tr key={c.id}>
                      <td className="py-1 pr-3">{c.listing}</td>
                      <td className="py-1 pr-3">{formatRupees(c.amountPaise)}</td>
                      <td className="py-1">
                        <Badge>{c.status as CommitmentStatus}</Badge> {/* ADAPT */}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 text-lg font-semibold text-text">Repayments received</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-text">
                <thead>
                  <tr>
                    <th className="py-1 pr-3">Date</th>
                    <th className="py-1 pr-3">Listing</th>
                    <th className="py-1">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {repayments.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1 pr-3">{r.date}</td>
                      <td className="py-1 pr-3">{r.listing}</td>
                      <td className="py-1">{formatRupees(r.amountPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}