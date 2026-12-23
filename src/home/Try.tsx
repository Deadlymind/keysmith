"use client";

import Link from "next/link";
import { useMemo } from "react";
import { analyzePassword } from "@/engine/analyze";
import { bitUnit, crackEstimates, formatBits } from "@/engine/strength";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { CheckKey } from "@/bench/CheckKey";
import { Parts } from "@/bench/Parts";
import { PasswordField } from "@/bench/PasswordField";
import { Powers } from "@/bench/Powers";
import { FIRST_SAMPLE, Samples, useTyped } from "@/bench/Samples";
import { RatingWord } from "@/bench/Strength";
import { handTyped, madeHere } from "@/bench/visit";

/** One's own password on the same bench: what is easy to guess hardly leaves a mark. */
export function Try() {
  const lang = useLocale();
  const { value, reveal, setReveal, type, pick } = useTyped(() => FIRST_SAMPLE);
  const analysis = useMemo(() => analyzePassword(value), [value]);
  // What was made here is not estimated: the generator knows how it was made.
  const exact = madeHere(value);
  const bits = exact ?? analysis.bits;
  const [, , fast] = crackEstimates(bits, lang);

  return (
    <section className="try mat" aria-labelledby="try">
      <div className="mat-inner try-head">
        <div>
          <h2 id="try">Is your own password any good?</h2>
          <p>Type it here. It stays in this tab, and the key shows what a guessing program would see: the parts it knows already hardly leave a mark.</p>
        </div>
        <div>
          <PasswordField value={value} onChange={type} reveal={reveal} onReveal={setReveal} />
          <Samples value={value} onPick={pick} />
        </div>
      </div>
      <CheckKey analysis={analysis} bits={bits} reveal={reveal} />
      {analysis.length > 0 ? (
        <div className="mat-inner try-result">
          <div>
            <RatingWord bits={bits} testId="try-word" />
            <p translate="no">
              {exact === null ? "≈ " : ""}
              {formatBits(bits, lang)} {bitUnit(bits, lang)}
            </p>
            <p translate="no">
              <Powers text={t("With a stolen database and a fast hash it lasts: {time}", { time: fast.text })} />
            </p>
            <Link href="/generator/?tab=check" className="plain" onClick={() => handTyped(value)}>
              See the whole check
            </Link>
          </div>
          <Parts segments={analysis.segments} reveal={reveal} />
        </div>
      ) : null}
    </section>
  );
}
