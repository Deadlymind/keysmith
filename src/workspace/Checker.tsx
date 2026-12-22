"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useMemo } from "react";
import { analyzePassword, MAX_ANALYSED_LENGTH } from "@/engine/analyze";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { CheckKey } from "@/bench/CheckKey";
import { Parts } from "@/bench/Parts";
import { PasswordField } from "@/bench/PasswordField";
import { Samples, useTyped } from "@/bench/Samples";
import { lengthOf } from "@/bench/Secret";
import { Assumptions, TimeScale, TimesNote, Verdict } from "@/bench/Strength";
import { handTyped, typedBefore } from "@/bench/visit";

/**
 * Strength check for a typed password. The value lives in this component's state and nowhere
 * else: it is not sent, stored or logged, and it is gone when the component is.
 */
export function Checker() {
  useLocale();
  const { value, reveal, setReveal, type, pick } = useTyped(typedBefore);
  const analysis = useMemo(() => analyzePassword(value), [value]);

  // Typed on the home page and handed over: from now on it lives here alone.
  useEffect(() => handTyped(""), []);

  return (
    <>
      <section className="mat" aria-label={t("Check a password")}>
        <div className="mat-inner check-ask">
          <PasswordField
            value={value}
            onChange={type}
            reveal={reveal}
            onReveal={setReveal}
            note={t("Up to {max} characters. Checking a password you already use is safe here, but never type one into a site you do not trust.", { max: MAX_ANALYSED_LENGTH })}
          />
          <Samples value={value} onPick={pick} />
        </div>
        <CheckKey analysis={analysis} reveal={reveal} />
      </section>
      <div className="wide checker">
        {analysis.length === 0 ? (
          <p className="checker-empty" data-testid="checker-empty">
            Start typing to see an estimate. It looks for dictionary words, common passwords, names, keyboard runs, sequences, repeats and dates.
          </p>
        ) : (
          <>
            <section className="band" aria-label={t("Strength")}>
              <Verdict bits={analysis.bits} estimate />
              <div>
                <TimeScale bits={analysis.bits} />
                <TimesNote estimate />
                <Assumptions />
              </div>
            </section>
            <div className="findings">
              <section aria-labelledby="parts">
                <h2 id="parts">What a guessing program would see</h2>
                <p className="hint" translate="no">
                  {t("{length}, grouped into patterns a guessing program might try first.", { length: lengthOf(value) })}
                </p>
                <Parts segments={analysis.segments} reveal={reveal} />
              </section>
              <div>
                {analysis.warnings.length > 0 ? (
                  <section aria-labelledby="weak">
                    <h2 id="weak">Weaknesses found</h2>
                    <ul className="warnings" translate="no" data-testid="checker-warnings">
                      {analysis.warnings.map((warning) => (
                        <li key={warning}>{t(warning)}</li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                <section aria-labelledby="better">
                  <h2 id="better">Suggestions</h2>
                  <ul className="dashes" translate="no">
                    {analysis.suggestions.map((suggestion) => (
                      <li key={suggestion}>{t(suggestion)}</li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          </>
        )}
        <section className="checker-privacy" data-testid="checker-privacy">
          <h2>Checked on your device. Nothing is sent anywhere.</h2>
          <p>
            What you type here stays in this tab&apos;s memory while you look at it. It is not uploaded, not saved to storage, not logged and not compared against any online service. Returning to the generator or closing the page clears your input.
          </p>
          <p>
            <WifiOff size={18} aria-hidden="true" />
            <span>You can disconnect from the internet first: the checker works offline.</span>
          </p>
        </section>
      </div>
    </>
  );
}
