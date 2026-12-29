"use client";

import { useState } from "react";
import { CommitPanel } from "@/components/lender/CommitPanel";
import { ListingCard, type Listing } from "@/components/lender/ListingCard";
import type { Band } from "@/components/loan/ScoreCard";
import { Button, PageHeader } from "@/components/ui";
import { listings as initialListings } from "@/mocks/listings";

type Filter = "all" | Band;

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "low", label: "Low risk" },
  { value: "medium", label: "Medium risk" },
  { value: "high", label: "High risk" },
];

export default function LenderMarketplacePage() {
  const [items, setItems] = useState<Listing[]>(initialListings);
  const [mine, setMine] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visible = filter === "all" ? items : items.filter((item) => item.band === filter);
  const selected = items.find((item) => item.id === selectedId) ?? null;

  function confirm(id: string, paise: number) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, fundedPaise: item.fundedPaise + paise } : item)));
    setMine((current) => ({ ...current, [id]: (current[id] ?? 0) + paise }));
  }

  return (
    <>
      <PageHeader title="Marketplace" subtitle="Loans that match your preferences. Choose one to commit an amount." />
      <p className="mb-4 text-sm text-text/70">
        These listings are examples. Lending carries risk, and repayment is not guaranteed.
      </p>

      <div role="group" aria-label="Filter by risk band" className="mb-5 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Button
            key={f.value}
            type="button"
            variant={filter === f.value ? "primary" : "secondary"}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      <h2 className="sr-only">Listings</h2>
      {visible.length === 0 ? (
        <p className="text-sm">No listings in this band right now.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((item) => (
            <ListingCard key={item.id} listing={item} yourPaise={mine[item.id] ?? 0} onCommit={(l) => setSelectedId(l.id)} />
          ))}
        </div>
      )}

      {selected && (
        <CommitPanel
          key={selected.id}
          listing={selected}
          alreadyPaise={mine[selected.id] ?? 0}
          onConfirm={confirm}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  );
}