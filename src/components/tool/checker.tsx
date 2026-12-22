"use client";

import { rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { characterCount } from "./character-count";
import { useId, useMemo, useState } from "react";
import { AlertTriangle, Eye, EyeOff, Lightbulb, ShieldCheck, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MAX_ANALYSED_LENGTH, analyzePassword, type Segment, type SegmentKind } from "@/lib/keysmith/analyze";
import { bitUnit, formatBits } from "@/lib/keysmith/strength";
import { cn } from "@/lib/utils";
import { SecretText } from "./secret-text";
import { StrengthPanel } from "./strength-panel";

const KIND_LABEL: Record<SegmentKind, string> = {
  dictionary: "Word",
  sequence: "Sequence",
  keyboard: "Keyboard run",
  repeat: "Repeat",
  date: "Date",
  year: "Year",
  random: "No pattern",
};

function segmentNote(segment: Segment) {
  if (segment.kind !== "repeat") return t(segment.note);
  if (!segment.repeat) return null;
  const { single, unit, count } = segment.repeat;
  if (single) return t("one character repeated {count} times", { count });
  const [before, after] = t("“{unit}” repeated {count} times", { count }).split("{unit}");
  return <>{before}<bdi dir="ltr">{unit}</bdi>{after}</>;
}

/**
 * Some browsers offer to save, fill or "improve" anything typed into a password field. A text
 * field that is masked with CSS avoids all of that; where the CSS is unsupported the field falls
 * back to a real password input so the text is never shown by accident.
 */
function canMaskWithCss(): boolean {
  return typeof CSS !== "undefined" && CSS.supports("-webkit-text-security", "disc");
}

/**
 * Strength check for a typed password. The value lives in this component's state and nowhere
 * else: it is not sent, stored or logged, and it is dropped when the tab is switched or closed.
 */
export function Checker() {
  const lang = useLocale();
  const id = useId();
  const [value, setValue] = useState("");
  const [reveal, setReveal] = useState(false);
  const [cssMask] = useState(canMaskWithCss);
  const analysis = useMemo(() => analyzePassword(value), [value]);

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-2xl border border-brand/40 bg-brand-soft/60 p-4" data-testid="checker-privacy">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-ink" />
        <div className="text-sm">
          <p className="font-semibold">Checked on your device. Nothing is sent anywhere.</p>
          <p className="mt-1 text-muted-foreground">
            What you type here stays in this tab&apos;s memory while you look at it. It is not uploaded, not saved to storage, not logged and not compared
            against any online service. Returning to the generator or closing the page clears your input.
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-muted-foreground">
            <WifiOff className="size-3.5" /> You can disconnect from the internet first: the checker works offline.
          </p>
        </div>
      </div>

      <section className="rounded-2xl border bg-card p-5">
        <Label htmlFor={id} className="text-base font-semibold">
          Password to check
        </Label>
        <div className="mt-2 flex gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              id={id}
              type={reveal || cssMask ? "text" : "password"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={MAX_ANALYSED_LENGTH}
              dir={value === "" && rtl() ? "rtl" : "ltr"}
              translate="no"
              placeholder={t("Type or paste a password")}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              inputMode="text"
              enterKeyHint="done"
              data-1p-ignore=""
              data-lpignore="true"
              data-bwignore=""
              data-form-type="other"
              aria-describedby={`${id}-note`}
              style={!reveal && cssMask ? ({ WebkitTextSecurity: "disc" } as React.CSSProperties) : undefined}
              className="secret h-12 w-full rounded-xl border bg-background px-4 pr-11 text-lg outline-none placeholder:font-sans placeholder:text-base placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            {value !== "" && (
              <button
                type="button"
                onClick={() => setValue("")}
                aria-label="Clear the field"
                className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <Button
            variant="outline"
            className="h-12 w-12"
            aria-label={reveal ? "Hide what you typed" : "Show what you typed"}
            aria-pressed={reveal}
            onClick={() => setReveal((r) => !r)}
          >
            {reveal ? <EyeOff /> : <Eye />}
          </Button>
        </div>
        <p id={`${id}-note`} translate="no" className="mt-2 text-xs text-muted-foreground">
          {t("Up to {max} characters. Checking a password you already use is safe here, but never type one into a site you do not trust.", { max: MAX_ANALYSED_LENGTH })}
        </p>
      </section>

      {analysis.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="checker-empty">
          Start typing to see an estimate. It looks for dictionary words, common passwords, names, keyboard runs, sequences, repeats and dates.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <StrengthPanel bits={analysis.bits} kind="estimate" />

          <div className="space-y-6">
            <section className="rounded-2xl border bg-card p-5" aria-labelledby={`${id}-parts`}>
              <h2 id={`${id}-parts`} className="text-base font-semibold">
                What a guessing program would see
              </h2>
              <p translate="no" className="mt-1 text-sm text-muted-foreground">
                {t("{length}, grouped into patterns a guessing program might try first.", { length: characterCount(analysis.length) })}
              </p>
              <ul className="mt-3 space-y-2" data-testid="checker-segments">
                {analysis.segments.map((segment) => (
                  <li key={`${segment.start}-${segment.end}`} className="flex items-center gap-3 rounded-xl border px-3 py-2">
                    <span
                      translate="no"
                      className={cn(
                        "max-w-[38%] wrap-anywhere rounded-md px-2 py-0.5 text-xs font-medium",
                        segment.kind === "random" ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200" : "bg-amber-500/20 text-amber-900 dark:text-amber-100",
                      )}
                    >
                      {t(KIND_LABEL[segment.kind])}
                    </span>
                    <div className="min-w-0 flex-1">
                      <SecretText value={segment.text} reveal={reveal} className="text-sm" />
                      {(reveal || segment.kind !== "repeat") && (
                        <div translate="no" className="text-xs wrap-anywhere text-muted-foreground">
                          {segmentNote(segment)}
                        </div>
                      )}
                    </div>
                    <span translate="no" className="shrink-0 text-sm tabular">
                      {formatBits(segment.bits, lang)} <span className="text-muted-foreground">{bitUnit(segment.bits, lang)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {analysis.warnings.length > 0 && (
              <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5" aria-label="Weaknesses found">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <AlertTriangle className="size-4 text-amber-700 dark:text-amber-300" /> Weaknesses found
                </h2>
                <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm" data-testid="checker-warnings">
                  {analysis.warnings.map((w) => (
                    <li translate="no" key={w}>{t(w)}</li>
                  ))}
                </ul>
              </section>
            )}

            <section className="rounded-2xl border bg-card p-5" aria-label="Suggestions">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Lightbulb className="size-4 text-brand-ink" /> Suggestions
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm text-muted-foreground">
                {analysis.suggestions.map((s) => (
                  <li translate="no" key={s}>{t(s)}</li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
