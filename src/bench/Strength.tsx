"use client";

import type { CSSProperties } from "react";
import { bitUnit, crackEstimates, formatBits, LOG10_AGE_OF_UNIVERSE_SECONDS, rateBits, SCENARIOS } from "@/engine/strength";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Powers } from "./Powers";

/** The room a word takes, counted in ordinary letters: "Mükemmel" is wider than its eight letters say. */
const lettersIn = (word: string) => Array.from(word).reduce((sum, letter) => sum + (/[mwшщжюыфм]/iu.test(letter) ? 170 : /[ijltfrłіI]/u.test(letter) ? 65 : 100), 0) / 100;

/** The rating in one word, as large as it fits: "Excellent" is short, "Ausgezeichnet" is not. */
export function RatingWord({ bits, as: Tag = "p", testId }: { bits: number; as?: "h2" | "p"; testId: string }) {
  useLocale();
  const word = t(rateBits(bits).label);
  const longest = Math.max(...word.split(/\s+/).map(lettersIn));
  return (
    <div className="rating">
      <Tag className="rating-word" data-testid={testId} translate="no" style={{ "--letters": longest } as CSSProperties}>
        {word}
      </Tag>
    </div>
  );
}

/** The rating, the figure behind it, and what it is good for. */
export function Verdict({ bits, estimate }: { bits: number; estimate?: boolean }) {
  const lang = useLocale();
  const rating = rateBits(bits);
  const [before, after = ""] = t(estimate ? "about {amount} of entropy" : "{amount} of entropy").split("{amount}");
  return (
    <div className="verdict" data-level={rating.level}>
      <RatingWord bits={bits} as="h2" testId="rating" />
      <div className="verdict-notches" role="meter" aria-label={t("Strength")} aria-valuemin={1} aria-valuemax={5} aria-valuenow={rating.level} aria-valuetext={t(rating.label)}>
        {[1, 2, 3, 4, 5].map((step) => (
          <i key={step} data-on={step <= rating.level || undefined} />
        ))}
      </div>
      <p className="verdict-bits" translate="no">
        {before}
        <strong data-testid="bits">
          {formatBits(bits, lang)} {bitUnit(bits, lang)}
        </strong>
        {after}
      </p>
      <p className="verdict-advice">{t(rating.advice)}</p>
    </div>
  );
}

/** How long three kinds of attacker need on average, with what is assumed about each of them. */
export function Attackers({ bits }: { bits: number }) {
  const lang = useLocale();
  const estimates = crackEstimates(bits, lang);
  return (
    <>
      <dl className="attackers">
        {estimates.map(({ scenario, text }) => (
          <div key={scenario.id}>
            <dt>{t(scenario.label)}</dt>
            <dd className="attackers-time" data-testid={`crack-${scenario.id}`}>
              <Powers text={text} />
            </dd>
            <dd className="attackers-rate">{t(scenario.rate)}</dd>
            <dd className="hint">{t(scenario.assumption)}</dd>
          </div>
        ))}
      </dl>
      {estimates.some(({ log10Seconds }) => log10Seconds > LOG10_AGE_OF_UNIVERSE_SECONDS) ? <p className="attackers-compare">For comparison: the universe is about 13.8 billion years old.</p> : null}
    </>
  );
}

const YEAR = Math.log10(31_557_600);
/** Beyond the last star, in powers of ten seconds. */
const END = 48;
/** The share of the scale up to the age of the universe. */
const KNOWN = 0.66;
/**
 * Where a time lies on the scale. Up to the age of the universe every step to the right is ten
 * times as long. Whatever takes longer than that is only a matter of curiosity: it shares the rest.
 */
function shareOf(power: number): number {
  const age = LOG10_AGE_OF_UNIVERSE_SECONDS;
  const at = Math.min(END, Math.max(0.35, power));
  return at <= age ? (at / age) * KNOWN : KNOWN + ((at - age) / (END - age)) * (1 - KNOWN);
}
const percent = (share: number) => `${(share * 100).toFixed(2)}%`;

const LANDMARKS: { at: number; name: string; /** Left out where there is little room. */ minor?: boolean }[] = [
  { at: shareOf(Math.log10(3600)), name: "an hour", minor: true },
  { at: shareOf(YEAR), name: "a year" },
  { at: shareOf(YEAR + 3), name: "a thousand years", minor: true },
  { at: KNOWN, name: "age of the universe" },
];
/** A name has the room up to the next landmark that is shown. */
const roomAt = (index: number, onlyMajor: boolean) => (LANDMARKS.slice(index + 1).find((mark) => !onlyMajor || !mark.minor)?.at ?? 1) - LANDMARKS[index].at;

/** The same times as stretches on one scale. */
export function TimeScale({ bits }: { bits: number }) {
  const lang = useLocale();
  return (
    <div className="times">
      <dl>
        {crackEstimates(bits, lang).map(({ scenario, text, log10Seconds }) => (
          <div key={scenario.id}>
            <dt>
              <strong>{t(scenario.label)}</strong> <span>{t(scenario.rate)}</span>
            </dt>
            <dd data-testid={`crack-${scenario.id}`}>
              <Powers text={text} />
            </dd>
            <dd className="times-bar" aria-hidden="true">
              <i style={{ inlineSize: percent(shareOf(log10Seconds)) }} />
              {LANDMARKS.map(({ at, minor }) => (
                <b key={at} data-minor={minor || undefined} style={{ insetInlineStart: percent(at) }} />
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <div className="times-marks" aria-hidden="true">
        {LANDMARKS.map(({ at, name, minor }, index) => (
          <span key={name} data-minor={minor || undefined} style={{ insetInlineStart: percent(at), "--room": percent(roomAt(index, false)), "--wide-room": percent(roomAt(index, true)) } as CSSProperties}>
            {t(name)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Who the three attackers are. */
export function Assumptions() {
  useLocale();
  return (
    <details className="working">
      <summary>What is assumed about the attackers</summary>
      <dl>
        {SCENARIOS.map((scenario) => (
          <div key={scenario.id}>
            <dt>{t(scenario.label)}</dt>
            <dd>{t(scenario.assumption)}</dd>
          </div>
        ))}
      </dl>
    </details>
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
