import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Clock, Info } from "lucide-react";
import { bitUnit, crackEstimates, formatBits, rateBits, LOG10_AGE_OF_UNIVERSE_SECONDS, type RatingId } from "@/lib/keysmith/strength";
import { cn } from "@/lib/utils";

const TONE: Record<RatingId, { text: string; bar: string; chip: string }> = {
  "very-weak": {
    text: "text-red-700 dark:text-red-300",
    bar: "bg-red-600 dark:bg-red-400",
    chip: "border-red-600/30 bg-red-500/10 text-red-800 dark:border-red-400/30 dark:text-red-200",
  },
  weak: {
    text: "text-orange-700 dark:text-orange-300",
    bar: "bg-orange-600 dark:bg-orange-400",
    chip: "border-orange-600/30 bg-orange-500/10 text-orange-800 dark:border-orange-400/30 dark:text-orange-200",
  },
  fair: {
    text: "text-amber-700 dark:text-amber-300",
    bar: "bg-amber-500 dark:bg-amber-400",
    chip: "border-amber-600/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:text-amber-200",
  },
  strong: {
    text: "text-lime-700 dark:text-lime-300",
    bar: "bg-lime-600 dark:bg-lime-400",
    chip: "border-lime-600/30 bg-lime-500/10 text-lime-800 dark:border-lime-400/30 dark:text-lime-200",
  },
  excellent: {
    text: "text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-600 dark:bg-emerald-400",
    chip: "border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:text-emerald-200",
  },
};

export function StrengthPanel({
  bits,
  kind,
  explain,
  className,
}: {
  bits: number;
  /** "exact": entropy of a generator. "estimate": a guess about a typed password. */
  kind: "exact" | "estimate";
  explain?: string[];
  className?: string;
}) {
  const lang = useLocale();
  const rating = rateBits(bits);
  const tone = TONE[rating.id];
  const estimates = crackEstimates(bits, lang);

  return (
    <section className={cn("rounded-2xl border bg-card p-5", className)} aria-label="Strength">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{kind === "exact" ? "Entropy" : "Estimated entropy"}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-heading text-4xl font-bold tracking-tight tabular">
              {kind === "estimate" && bits > 0 ? "≈ " : ""}
              {formatBits(bits, lang)}
            </span>
            <span translate="no" className="text-sm text-muted-foreground">{bitUnit(bits, lang)}</span>
          </div>
        </div>
        <div className="min-w-44 flex-1 sm:max-w-64">
          <div className="flex items-center justify-between gap-2">
            <span translate="no" className={cn("rounded-full border px-2.5 py-0.5 text-sm font-semibold", tone.chip)} data-testid="rating">
              {t(rating.label)}
            </span>
            <span translate="no" className="text-xs text-muted-foreground tabular">{t("{level} of 5", { level: rating.level })}</span>
          </div>
          <div
            className="mt-2 flex gap-1"
            role="meter"
            translate="no"
            aria-label={t("Strength")}
            aria-valuemin={1}
            aria-valuemax={5}
            aria-valuenow={rating.level}
            aria-valuetext={t(rating.label)}
          >
            {[1, 2, 3, 4, 5].map((step) => (
              <span key={step} className={cn("h-1.5 flex-1 rounded-full", step <= rating.level ? tone.bar : "bg-muted")} />
            ))}
          </div>
        </div>
      </div>

      <p translate="no" className="mt-3 text-sm text-muted-foreground">{t(rating.advice)}</p>

      <div className="mt-5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Clock className="size-4 text-brand-ink" /> Average time to crack
        </h3>
        <ul className="mt-2 divide-y rounded-xl border">
          {estimates.map((e) => (
            <li key={e.scenario.id} className="grid gap-x-4 gap-y-1 px-3.5 py-3 wrap-anywhere sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] sm:items-baseline">
              <div>
                <div className="text-sm font-medium">
                  {e.scenario.label} <span className="font-normal text-muted-foreground">· {e.scenario.rate}</span>
                </div>
                <div className="text-xs text-muted-foreground">{e.scenario.assumption}</div>
              </div>
              <div className="text-sm font-semibold tabular sm:text-end" data-testid={`crack-${e.scenario.id}`}>
                <span translate="no">{e.text}</span>
                {e.log10Seconds > LOG10_AGE_OF_UNIVERSE_SECONDS && (
                  <div className="text-xs font-normal text-muted-foreground">longer than the age of the universe</div>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Times are averages: the attacker finds the secret after trying half of all possibilities.{" "}
            {kind === "exact"
              ? "They assume the attacker knows exactly how it was generated, including these settings and the word list."
              : "This is an estimate from the patterns found. It cannot tell whether the password has already appeared in a data breach."}
          </span>
        </p>
      </div>

      {explain && explain.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium select-none hover:text-brand-ink">How this is calculated</summary>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-muted-foreground">
            {explain.map((line) => (
              <li translate="no" key={line}>{line}</li>
            ))}
            <li translate="no">{t("Entropy is log2 of the number of equally likely results: {bits} bits.", { bits: formatBits(bits, lang) })}</li>
          </ul>
        </details>
      )}
    </section>
  );
}
