import type { PlanMonth } from "@/mocks/plan";

/** Height of a bar as a percentage of the tallest bar. */
export function barHeightPercent(valuePaise: number, maxPaise: number): number {
  if (maxPaise <= 0) return 0;
  return (valuePaise / maxPaise) * 100;
}

// Shade by band, so the chart shows the pattern without needing new colours.
const BAND_SHADE: Record<PlanMonth["band"], string> = {
  Lean: "opacity-40",
  Normal: "opacity-70",
  Peak: "opacity-100",
};

export function PlanChart({ months }: { months: PlanMonth[] }) {
  const max = Math.max(...months.map((m) => m.instalmentPaise));

  return (
    <figure>
      <div className="flex h-48 items-end gap-1" role="img" aria-label="Instalment for each month">
        {months.map((m) => (
          <div key={m.month} className="flex h-full flex-1 flex-col justify-end">
            <div
              className={`w-full rounded-t bg-brand ${BAND_SHADE[m.band]}`}
              style={{ height: `${barHeightPercent(m.instalmentPaise, max)}%` }}
              title={`${m.label}: ${m.band}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1">
        {months.map((m) => (
          <span key={m.month} className="flex-1 text-center text-xs text-text">
            {m.label.slice(0, 3)}
          </span>
        ))}
      </div>
      <figcaption className="mt-2 text-sm text-text">
        Darker bars are peak months, lighter bars are lean months. Bars start at zero.
      </figcaption>
    </figure>
  );
}