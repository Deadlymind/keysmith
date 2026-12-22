/**
 * Turns an entropy figure into a rating and into crack-time estimates.
 *
 * The times assume the attacker knows exactly how the secret was made (which generator, which
 * settings, which word list) and only has to guess the random choices. That is the right
 * assumption for a generated secret: its strength should not depend on the method staying hidden.
 */

import { locale, t } from "../../i18n";

export type RatingId = "very-weak" | "weak" | "fair" | "strong" | "excellent";

export interface Rating {
  id: RatingId;
  label: string;
  /** 1 to 5, for the meter. */
  level: number;
  advice: string;
}

const RATINGS: { below: number; rating: Rating }[] = [
  {
    below: 30,
    rating: { id: "very-weak", label: "Very weak", level: 1, advice: "Guessable almost at once. Only acceptable where a lock-out stops repeated guessing, such as a card PIN." },
  },
  {
    below: 50,
    rating: { id: "weak", label: "Weak", level: 2, advice: "Holds against guessing through a login form, but falls quickly once a password database leaks." },
  },
  {
    below: 70,
    rating: { id: "fair", label: "Fair", level: 3, advice: "Fine for everyday accounts on sites that store passwords properly. Not enough for anything you would hate to lose." },
  },
  {
    below: 100,
    rating: { id: "strong", label: "Strong", level: 4, advice: "A good choice for important accounts, even if the site's password database leaks." },
  },
  {
    below: Infinity,
    rating: { id: "excellent", label: "Excellent", level: 5, advice: "Far beyond the reach of guessing. Suitable for a password manager's master password or an encryption key." },
  },
];

export function rateBits(bits: number): Rating {
  // Rate the figure that is displayed: 69.97 is shown as "70.0".
  const safe = Number.isFinite(bits) ? Math.round(bits * 10) / 10 : 0;
  return (RATINGS.find((r) => safe < r.below) ?? RATINGS[RATINGS.length - 1]).rating;
}

export interface AttackScenario {
  id: "online" | "offline-slow" | "offline-fast";
  label: string;
  guessesPerSecond: number;
  /** The rate in words, e.g. "100 guesses an hour". */
  rate: string;
  assumption: string;
}

/** The attacker models shown next to every estimate. */
export const SCENARIOS: AttackScenario[] = [
  {
    id: "online",
    label: "Online, throttled",
    guessesPerSecond: 100 / 3600,
    rate: "100 guesses an hour",
    assumption: "Guessing through a website's login form that rate-limits or locks out after failed attempts.",
  },
  {
    id: "offline-slow",
    label: "Offline, slow hash",
    guessesPerSecond: 1e4,
    rate: "10,000 guesses a second",
    assumption: "A stolen password database protected with a deliberately slow hash such as bcrypt, scrypt or Argon2, attacked with a rack of GPUs.",
  },
  {
    id: "offline-fast",
    label: "Offline, fast hash",
    guessesPerSecond: 1e11,
    rate: "100 billion guesses a second",
    assumption: "A stolen database that used a fast, unsalted hash such as MD5, SHA-1 or NTLM, attacked with a rack of GPUs.",
  },
];

const SECONDS_PER_YEAR = 31_557_600; // 365.25 days
const LOG10_2 = Math.log10(2);

/**
 * log10 of the average number of seconds to find the secret: half the possibilities, divided by
 * the guessing rate. Kept as a logarithm because long passwords overflow ordinary numbers.
 */
export function log10SecondsToCrack(bits: number, guessesPerSecond: number): number {
  return (Math.max(bits, 0) - 1) * LOG10_2 - Math.log10(guessesPerSecond);
}

const YEAR_NAMES: [number, string][] = [
  [3, "thousand"],
  [6, "million"],
  [9, "billion"],
  [12, "trillion"],
  [15, "quadrillion"],
  [18, "quintillion"],
  [21, "sextillion"],
  [24, "septillion"],
  [27, "octillion"],
  [30, "nonillion"],
  [33, "decillion"],
];

function durationUnit(value: number, unit: string, lang: string): string {
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return rounded.toLocaleString(lang, { style: "unit", unit, unitDisplay: "long" });
}

/** A duration given as log10(seconds), in words. */
export function formatDuration(log10Seconds: number, lang = locale()): string {
  if (log10Seconds < 0) return t("Less than a second");
  if (log10Seconds < 12) {
    const seconds = 10 ** log10Seconds;
    // Compared after rounding, so 59.7 seconds reads "1 minute", not "60 seconds".
    if (Math.round(seconds) < 60) return durationUnit(seconds, "second", lang);
    if (Math.round(seconds / 60) < 60) return durationUnit(seconds / 60, "minute", lang);
    if (Math.round(seconds / 3600) < 24) return durationUnit(seconds / 3600, "hour", lang);
    if (seconds < 86_400 * 30.4375) return durationUnit(seconds / 86_400, "day", lang);
    if (Math.round(seconds / (86_400 * 30.4375)) < 12) return durationUnit(seconds / (86_400 * 30.4375), "month", lang);
    // 999.6 years would print as "1,000 years": leave it for "1 thousand years" below.
    if (Math.round(seconds / SECONDS_PER_YEAR) < 1000) return durationUnit(seconds / SECONDS_PER_YEAR, "year", lang);
  }
  // The tiny nudge keeps exact powers of ten (a billion years, say) from landing just below the line.
  const log10Years = log10Seconds - Math.log10(SECONDS_PER_YEAR) + 1e-9;
  for (let i = 0; i < YEAR_NAMES.length; i += 1) {
    const [power, name] = YEAR_NAMES[i];
    const value = 10 ** (log10Years - power);
    // 999.6 million would round up to "1,000 million": leave it for the next name instead.
    // From 0.9995: the value the previous name left behind (999.6 million) is "1 billion" here, not "10^9".
    if (value >= 0.9995 && Math.round(value) < 1000) {
      const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
      if (lang === "en") return `${rounded.toLocaleString("en-US")} ${name} years`;
      // Use the locale's own scales (e.g. 万, लाख). Beyond them use explicit powers
      // of ten to avoid ambiguous large-number names and very long strings.
      if (power === 3) return durationUnit(rounded * 1000, "year", lang);
      if (power <= 12) {
        const amount = (rounded * 10 ** power).toLocaleString(lang, {
          notation: "compact", compactDisplay: "long", maximumSignificantDigits: 3,
        });
        // Compact scales take their own grammar, e.g. "millions d’années".
        const omitOne = rounded === 1 && ((lang === "es" && power === 9) || (lang === "it" && power === 12));
        return t("{magnitude} years", { magnitude: omitOne ? amount.replace(/^1\s+/, "") : amount });
      }
      return t("{value} years", { value: `\u2066${rounded.toLocaleString(lang)} × 10^${power}\u2069` });
    }
  }
  const value = `10^${Math.floor(log10Years)}`;
  return t("{value} years", { value: lang === "en" ? value : `\u2066${value}\u2069` });
}

export interface CrackEstimate {
  scenario: AttackScenario;
  log10Seconds: number;
  text: string;
}

export function crackEstimates(bits: number, lang = locale()): CrackEstimate[] {
  return SCENARIOS.map((scenario) => {
    const log10Seconds = log10SecondsToCrack(bits, scenario.guessesPerSecond);
    return { scenario, log10Seconds, text: formatDuration(log10Seconds, lang) };
  });
}

/** For comparison in the UI: the universe is about 13.8 billion years old. */
export const LOG10_AGE_OF_UNIVERSE_SECONDS = Math.log10(13.8e9 * SECONDS_PER_YEAR);

export function formatBits(bits: number, lang = locale()): string {
  if (!Number.isFinite(bits) || bits <= 0) return (0).toLocaleString(lang);
  if (bits >= 100) return Math.round(bits).toLocaleString(lang);
  return Number(bits.toFixed(1)).toLocaleString(lang, { minimumFractionDigits: 1 });
}

const bitUnits = new Map<string, Intl.NumberFormat>();

/** Match the unit to the displayed number, including fractional and Slavic plural forms. */
export function bitUnit(bits: number, lang = locale()): string {
  let formatter = bitUnits.get(lang);
  if (!formatter) {
    formatter = new Intl.NumberFormat(lang, { style: "unit", unit: "bit", unitDisplay: "long" });
    bitUnits.set(lang, formatter);
  }
  const rounded = bits >= 100 ? Math.round(bits) : Number(bits.toFixed(1));
  return formatter.formatToParts(rounded).find((part) => part.type === "unit")?.value ?? t("bits");
}
