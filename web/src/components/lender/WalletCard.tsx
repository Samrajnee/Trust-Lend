
"use client";

import { useState } from "react";
import { Button, Card, Input } from "@/components/ui";
import { formatRupees } from "@/lib/format";

export const MAX_TOP_UP_PAISE = 10_000_000; // Rs 1,00,000 per top up

export function validateTopUp(
  input: string
): { paise: number } | { error: string } {
  const text = input.trim();

  if (!/^\d+$/.test(text)) {
    return { error: "Enter a whole number of rupees." };
  }

  const paise = Number(text) * 100;

  if (paise === 0) {
    return { error: "Amount must be more than zero." };
  }

  if (paise > MAX_TOP_UP_PAISE) {
    return {
      error: `You can top up at most ${formatRupees(MAX_TOP_UP_PAISE)} at a time.`,
    };
  }

  return { paise };
}

interface Props {
  balancePaise: number;
  onTopUp: (paise: number) => void;
}

export function WalletCard({ balancePaise, onTopUp }: Props) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function submit() {
    const result = validateTopUp(value);

    if ("error" in result) {
      setError(result.error);
      setMessage(null);
      return;
    }

    onTopUp(result.paise);

    setError(null);
    setMessage(`Added ${formatRupees(result.paise)} to your wallet.`);
    setValue("");
  }

  return (
    <Card>
      <p className="text-sm text-text">Wallet balance</p>

      <p className="text-3xl font-semibold text-text">
        {formatRupees(balancePaise)}
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Input
            label="Top up amount in rupees"
            inputMode="numeric"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            error={error ?? undefined}
          />
        </div>

        <Button onClick={submit}>Top up</Button>
      </div>

      <p className="mt-1 text-sm text-text">Simulated money</p>

      {message && (
        <p className="mt-2 text-sm text-brand" role="status">
          {message}
        </p>
      )}
    </Card>
  );
}
