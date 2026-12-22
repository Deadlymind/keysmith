"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { analyzePassword } from "@/engine/analyze";
import { bitUnit, crackEstimates, formatBits, rateBits } from "@/engine/strength";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { CheckKey } from "@/bench/CheckKey";
import { Parts } from "@/bench/Parts";
import { PasswordField } from "@/bench/PasswordField";
import { handTyped } from "@/bench/visit";

const SAMPLES = ["Summer2026!", "P@ssw0rd123", "qwertyuiop"];

/** One's own password on the same bench: what is easy to guess hardly leaves a mark. */
export function Try() {
  const lang = useLocale();
  const [value, setValue] = useState(SAMPLES[0]);
  const [reveal, setReveal] = useState(true);
  const analysis = useMemo(() => analyzePassword(value), [value]);
  const [, , fast] = crackEstimates(analysis.bits, lang);

  /** The samples are there to be read. What somebody types themselves is covered at once. */
  const type = (next: string) => {
    if (SAMPLES.includes(value)) setReveal(false);
    setValue(next);
  };

  return (
    <section className="try mat" aria-labelledby="try">
      <div className="mat-inner try-head">
        <div>
          <h2 id="try">Is your own password any good?</h2>
          <p>Type it here. It stays in this tab, and the key shows what a guessing program would see: the parts it knows already hardly leave a mark.</p>
        </div>
        <div>
          <PasswordField value={value} onChange={type} reveal={reveal} onReveal={setReveal} />
          <div className="try-samples">
            <span id="try-samples">Or try one of these</span>
            <div role="group" aria-labelledby="try-samples">
              {SAMPLES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="btn small mono"
                  translate="no"
                  aria-pressed={value === sample}
                  onClick={() => {
                    setValue(sample);
                    setReveal(true);
                  }}
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <CheckKey analysis={analysis} reveal={reveal} />
      {analysis.length > 0 ? (
        <div className="mat-inner try-result">
          <div>
            <p className="try-word" data-testid="try-word" translate="no">
              {t(rateBits(analysis.bits).label)}
            </p>
            <p translate="no">
              ≈ {formatBits(analysis.bits, lang)} {bitUnit(analysis.bits, lang)}
            </p>
            <p translate="no">{t("With a stolen database and a fast hash it lasts: {time}", { time: fast.text })}</p>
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
