"use client";

import { bitUnit, crackEstimates, formatBits, LOG10_AGE_OF_UNIVERSE_SECONDS, rateBits } from "@/engine/strength";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** The rating in one word, the figure behind it, and what it is good for. */
export function Verdict({ bits, estimate, as: Heading = "h2" }: { bits: number; estimate?: boolean; as?: "h2" | "p" }) {
  const lang = useLocale();
  const rating = rateBits(bits);
  return (
    <div className="verdict" data-level={rating.level}>
      <Heading className="verdict-word" data-testid="rating">
        {t(rating.label)}
      </Heading>
      <div className="verdict-notches" role="meter" aria-label={t("Strength")} aria-valuemin={1} aria-valuemax={5} aria-valuenow={rating.level} aria-valuetext={t(rating.label)}>
        {[1, 2, 3, 4, 5].map((step) => (
          <i key={step} data-on={step <= rating.level || undefined} />
        ))}
      </div>
      <p className="verdict-bits">
        <strong data-testid="bits">
          {estimate && bits > 0 ? "≈ " : ""}
          {formatBits(bits, lang)} {bitUnit(bits, lang)}
        </strong>{" "}
        <span>{estimate ? t("Estimated entropy") : t("Entropy")}</span>
      </p>
      <p className="verdict-advice">{t(rating.advice)}</p>
    </div>
  );
}

/** How long three kinds of attacker need on average, with what is assumed about each of them. */
export function Attackers({ bits }: { bits: number }) {
  const lang = useLocale();
  return (
    <dl className="attackers">
      {crackEstimates(bits, lang).map(({ scenario, text, log10Seconds }) => (
        <div key={scenario.id}>
          <dt>{t(scenario.label)}</dt>
          <dd className="attackers-time" data-testid={`crack-${scenario.id}`}>
            {text}
          </dd>
          <dd className="attackers-rate">{t(scenario.rate)}</dd>
          <dd className="hint">{log10Seconds > LOG10_AGE_OF_UNIVERSE_SECONDS ? t("longer than the age of the universe") : t(scenario.assumption)}</dd>
        </div>
      ))}
    </dl>
  );
}

const YEAR = Math.log10(31_557_600);
/** From one second to far beyond the last star, in powers of ten seconds. */
const END = 48;
const LANDMARKS: { at: number; name: string; small?: boolean }[] = [
  { at: Math.log10(3600), name: "an hour" },
  { at: YEAR, name: "a year", small: true },
  { at: YEAR + 3, name: "a thousand years" },
  { at: LOG10_AGE_OF_UNIVERSE_SECONDS, name: "age of the universe" },
];
const place = (power: number) => `${(Math.min(END, Math.max(0.4, power)) / END) * 100}%`;

/** The same times as stretches on one scale. Every step to the right is ten times as long. */
export function TimeScale({ bits }: { bits: number }) {
  const lang = useLocale();
  return (
    <div className="times">
      <div className="times-marks" aria-hidden="true">
        {LANDMARKS.map(({ at, name, small }) => (
          <span key={name} style={{ insetInlineStart: place(at) }} data-small={small || undefined}>
            {t(name)}
          </span>
        ))}
      </div>
      <dl>
        {crackEstimates(bits, lang).map(({ scenario, text, log10Seconds }) => (
          <div key={scenario.id} title={t(scenario.assumption)}>
            <dt>
              <strong>{t(scenario.label)}</strong> <span>{t(scenario.rate)}</span>
            </dt>
            <dd data-testid={`crack-${scenario.id}`}>{text}</dd>
            <dd className="times-bar" aria-hidden="true">
              <i style={{ inlineSize: place(log10Seconds) }} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** What the times are made of. */
export function TimesNote({ estimate }: { estimate?: boolean }) {
  return (
    <p className="hint">
      <span>Times are averages: the attacker finds the secret after trying half of all possibilities.</span>{" "}
      {estimate ? (
        <span>This is an estimate from the patterns found. It cannot tell whether the password has already appeared in a data breach.</span>
      ) : (
        <span>They assume the attacker knows exactly how it was generated, including these settings and the word list.</span>
      )}
    </p>
  );
}

export function Working({ explain, bits }: { explain: readonly string[]; bits: number }) {
  const lang = useLocale();
  return (
    <details className="working">
      <summary>How this is calculated</summary>
      <ul translate="no">
        {explain.map((line) => (
          <li key={line}>{line}</li>
        ))}
        <li>{t("Entropy is log2 of the number of equally likely results: {bits} bits.", { bits: formatBits(bits, lang) })}</li>
      </ul>
    </details>
  );
}
