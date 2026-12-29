"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { formatRupees } from "@/lib/format";
import type { Listing } from "@/components/lender/ListingCard";

/** The most one lender can commit to one borrower: 50,000 rupees. */
export const MAX_COMMIT_PAISE = 5_000_000;

function validate(raw: string, remainingPaise: number, alreadyPaise: number): string | null {
  const text = raw.trim();
  if (text === "") return "Enter an amount in rupees";
  if (!/^\d+$/.test(text)) return "Enter whole rupees, digits only";

  const paise = Number(text) * 100;
  const maxMorePaise = Math.max(0, MAX_COMMIT_PAISE - alreadyPaise);

  if (paise === 0) return "Amount must be more than 0";
  if (maxMorePaise === 0) return `You have reached the ${formatRupees(MAX_COMMIT_PAISE)} limit for this borrower`;
  if (paise > remainingPaise) return `Amount is more than the remaining ${formatRupees(remainingPaise)}`;
  if (paise > maxMorePaise) {
    return alreadyPaise > 0
      ? `You can commit at most ${formatRupees(maxMorePaise)} more to this borrower`
      : `You can commit at most ${formatRupees(MAX_COMMIT_PAISE)} to one borrower`;
  }
  return null;
}

export function CommitPanel({
  listing,
  alreadyPaise,
  onConfirm,
  onClose,
}: {
  listing: Listing;
  alreadyPaise: number;
  onConfirm: (listingId: string, amountPaise: number) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [confirmedPaise, setConfirmedPaise] = useState<number | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const remaining = listing.amountPaise - listing.fundedPaise;
  const error = submitted && confirmedPaise === null ? validate(amount, remaining, alreadyPaise) : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (validate(amount, remaining, alreadyPaise)) return;
    const paise = Number(amount.trim()) * 100;
    onConfirm(listing.id, paise);
    setConfirmedPaise(paise);
  }

  function close() {
    dialogRef.current?.close();
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="commit-title"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-secondary/40 bg-card p-6 text-text backdrop:bg-text/40"
    >
      <h2 id="commit-title" className="text-lg font-semibold text-brand">
        Commit to this loan
      </h2>
      <p className="mt-1 text-sm">
        {formatRupees(listing.amountPaise)} over {listing.tenureMonths} months at {listing.rateBps / 100}% a year.
      </p>

      {confirmedPaise === null ? (
        <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
          <p className="text-sm">
            Still needed: <span className="font-medium">{formatRupees(remaining)}</span>
            {alreadyPaise > 0 && <> You have already committed {formatRupees(alreadyPaise)}.</>}
          </p>
          <Input
            label="Amount in rupees"
            name="amount"
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            error={error ?? undefined}
          />
          <p className="text-sm text-text/70">
            Limit: {formatRupees(MAX_COMMIT_PAISE)} per borrower. Lending carries risk, and repayment is not guaranteed.
          </p>
          <div className="flex gap-3">
            <Button type="submit" className="flex-1">
              Confirm
            </Button>
            <Button type="button" variant="secondary" className="flex-1" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <p role="status" className="rounded-md bg-accent px-3 py-2 text-sm text-brand">
            You committed {formatRupees(confirmedPaise)}. This is a demo, so no money moves.
          </p>
          <Button type="button" onClick={close}>
            Close
          </Button>
        </div>
      )}
    </dialog>
  );
}