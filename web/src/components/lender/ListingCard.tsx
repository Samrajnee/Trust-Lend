import { Badge, Button, Card } from "@/components/ui";
import type { Band } from "@/components/loan/ScoreCard";
import { formatRupees } from "@/lib/format";

export interface Listing {
  id: string;
  band: Band;
  amountPaise: number;
  tenureMonths: number;
  /** Basis points a year: 1050 means 10.5% */
  rateBps: number;
  fundedPaise: number;
  reasons: string[];
}

const bandLabel: Record<Band, string> = {
  low: "Low risk",
  medium: "Medium risk",
  high: "High risk",
};

const bandTone: Record<Band, "success" | "neutral" | "warn"> = {
  low: "success",
  medium: "neutral",
  high: "warn",
};

export function ListingCard({
  listing,
  yourPaise,
  onCommit,
}: {
  listing: Listing;
  yourPaise: number;
  onCommit: (listing: Listing) => void;
}) {
  const remaining = listing.amountPaise - listing.fundedPaise;
  const full = remaining <= 0;
  const rawPercent = Math.round((listing.fundedPaise / listing.amountPaise) * 100);
  const percent = full ? 100 : Math.min(rawPercent, 99);

  return (
    <Card className="flex h-full flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <Badge tone={bandTone[listing.band]}>{bandLabel[listing.band]}</Badge>
        {full && <Badge tone="neutral">Fully funded</Badge>}
      </div>

      <p className="text-3xl font-semibold tabular-nums text-brand">{formatRupees(listing.amountPaise)}</p>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-text/70">Tenure</dt>
          <dd className="font-medium">{listing.tenureMonths} months</dd>
        </div>
        <div>
          <dt className="text-text/70">Rate</dt>
          <dd className="font-medium">{listing.rateBps / 100}% a year</dd>
        </div>
      </dl>

      <div>
        <div className="mb-1 flex justify-between gap-2 text-sm">
          <span>{percent}% funded</span>
          <span className="tabular-nums">
            {formatRupees(listing.fundedPaise)} of {formatRupees(listing.amountPaise)}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Funding progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 w-full overflow-hidden rounded-full bg-accent"
        >
          <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-text">Why matched</h3>
        <ul className="mt-1 list-disc pl-5 text-sm">
          {listing.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </div>

      {yourPaise > 0 && (
        <p className="text-sm">
          Your commitment: <span className="font-medium">{formatRupees(yourPaise)}</span>
        </p>
      )}

      <Button
        className="mt-auto w-full"
        disabled={full}
        aria-label={full ? "Fully funded" : `Commit to the ${formatRupees(listing.amountPaise)} ${bandLabel[listing.band]} loan`}
        onClick={() => onCommit(listing)}
      >
        {full ? "Fully funded" : "Commit"}
      </Button>
    </Card>
  );
}