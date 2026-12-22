import { locale, t } from "../../i18n";
import { effWords, EFF_WORD_COUNT } from "./eff-wordlist";
import { pick, sampleDistinct, type Rng } from "./random";

export type Mode = "password" | "passphrase" | "pin" | "pronounceable";

export const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "password", label: "Random", hint: "Random characters. The strongest per character; best kept in a password manager." },
  { id: "passphrase", label: "Passphrase", hint: "Random words. Long, but easy to type and to remember." },
  { id: "pin", label: "PIN", hint: "Digits only, for phones, cards and door codes." },
  { id: "pronounceable", label: "Pronounceable", hint: "Alternating consonants and vowels that can be read aloud." },
];

/* ------------------------------------------------------------------ options */

export interface PasswordOptions {
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  /** The symbols to draw from when `symbols` is on. */
  symbolSet: string;
  excludeLookalikes: boolean;
  /** Every selected set appears at least once. */
  requireEach: boolean;
  noRepeats: boolean;
}

export type WordCase = "lower" | "title" | "upper" | "mixed";

export interface PassphraseOptions {
  words: number;
  separator: string;
  capitalisation: WordCase;
  addNumber: boolean;
  addSymbol: boolean;
}

export interface PinOptions {
  length: number;
  /** Skip PINs made of one repeated digit or a straight run such as 1234 or 9876. */
  avoidObvious: boolean;
}

export type LetterCase = "lower" | "first" | "mixed";

export interface PronounceableOptions {
  length: number;
  capitalisation: LetterCase;
  addDigits: boolean;
  addSymbol: boolean;
}

export const LIMITS = {
  password: { min: 4, max: 128 },
  passphrase: { min: 3, max: 12 },
  pin: { min: 3, max: 32 },
  pronounceable: { min: 6, max: 64 },
  bulk: { min: 1, max: 500 },
} as const;

export const LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
export const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const DIGITS = "0123456789";
export const DEFAULT_SYMBOLS = "!@#$%^&*()-_=+[]{};:,.?";
export const ALL_SYMBOLS = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
export const SAFE_SYMBOLS = "!@#$%^&*";
/** Characters that are easy to confuse in many fonts. */
export const LOOKALIKES = "0Oo1lI|";

export const SEPARATORS: { value: string; label: string }[] = [
  { value: "-", label: "Hyphen (-)" },
  { value: " ", label: "Space" },
  { value: ".", label: "Full stop (.)" },
  { value: "_", label: "Underscore (_)" },
  { value: ",", label: "Comma (,)" },
  { value: "", label: "None" },
];

/** Symbols used for the optional symbol in passphrase and pronounceable modes. */
export const EXTRA_SYMBOLS = "!@#$%&*?";

export const CONSONANTS = "bcdfghjklmnprstvwz";
export const VOWELS = "aeiou";

/* -------------------------------------------------------------------- plans */

/**
 * A validated set of options, ready to generate from. `bits` is the entropy of the generator
 * itself: log2 of the number of different results it can produce, each equally likely.
 */
export interface ReadyPlan {
  ok: true;
  bits: number;
  /** How the entropy was worked out, one fact per line. */
  explain: string[];
  generate(rng: Rng): string;
}

export interface InvalidPlan {
  ok: false;
  error: string;
}

export type Plan = ReadyPlan | InvalidPlan;

const log2 = Math.log2;

function twoDecimals(n: number, lang: string): string {
  return Number(n.toFixed(2)).toLocaleString(lang, { minimumFractionDigits: 2 });
}

/* ----------------------------------------------------------------- password */

export interface CharSet {
  id: "lower" | "upper" | "digits" | "symbols";
  label: string;
  chars: string[];
}

/** The distinct symbols in a user-typed set. Letters and digits of any script, combining marks, spaces and control characters are dropped. */
export function parseSymbolSet(input: string): string[] {
  const seen = new Set<string>();
  for (const ch of Array.from(input)) {
    if (/[\p{L}\p{N}\p{M}\s\p{C}]/u.test(ch)) continue;
    seen.add(ch);
  }
  return [...seen];
}

/** The character sets a password is drawn from. Sets never overlap. */
export function passwordCharSets(options: PasswordOptions): CharSet[] {
  const keep = (chars: string[]) => (options.excludeLookalikes ? chars.filter((c) => !LOOKALIKES.includes(c)) : chars);
  const sets: CharSet[] = [];
  if (options.lower) sets.push({ id: "lower", label: "lowercase letters", chars: keep([...LOWERCASE]) });
  if (options.upper) sets.push({ id: "upper", label: "uppercase letters", chars: keep([...UPPERCASE]) });
  if (options.digits) sets.push({ id: "digits", label: "digits", chars: keep([...DIGITS]) });
  if (options.symbols) sets.push({ id: "symbols", label: "symbols", chars: keep(parseSymbolSet(options.symbolSet)) });
  return sets;
}

/** log2 of the number of ways to fill `length` positions from `n` characters. */
function log2Arrangements(n: number, length: number, noRepeats: boolean): number {
  if (!noRepeats) return length * log2(n);
  let total = 0;
  for (let i = 0; i < length; i += 1) total += log2(n - i);
  return total;
}

/**
 * Exact entropy of a password of `length` characters drawn uniformly from disjoint sets of the
 * given sizes, optionally without repeated characters and optionally with at least one character
 * from every set. Returns `-Infinity` when no such password exists.
 *
 * The "at least one of each" count uses inclusion–exclusion: start from every arrangement, take
 * away those that miss one set, add back those that miss two, and so on.
 */
export function passwordEntropyBits(setSizes: number[], length: number, requireEach: boolean, noRepeats: boolean): number {
  const total = setSizes.reduce((a, b) => a + b, 0);
  if (total === 0 || length < 1 || (noRepeats && length > total)) return -Infinity;
  const all = log2Arrangements(total, length, noRepeats);
  if (!requireEach) return all;
  if (length < setSizes.length) return -Infinity;

  // Fraction of all arrangements that contain every set.
  let fraction = 0;
  for (let mask = 0; mask < 1 << setSizes.length; mask += 1) {
    let missing = 0;
    let sign = 1;
    for (let i = 0; i < setSizes.length; i += 1) {
      if (mask & (1 << i)) {
        missing += setSizes[i];
        sign = -sign;
      }
    }
    const left = total - missing;
    if (left <= 0 || (noRepeats && left < length)) continue;
    fraction += sign * 2 ** (log2Arrangements(left, length, noRepeats) - all);
  }
  return fraction > 0 ? all + log2(fraction) : -Infinity;
}

export function planPassword(options: PasswordOptions, lang = locale()): Plan {
  const { length, requireEach, noRepeats } = options;
  const sets = passwordCharSets(options);
  if (sets.length === 0) return { ok: false, error: t("Turn on at least one character set.") };
  const empty = sets.find((s) => s.chars.length === 0);
  if (empty) {
    return {
      ok: false,
      error:
        empty.id === "symbols"
          ? t("The symbol set is empty. Add some symbols or turn symbols off.")
          : t("No {set} are left after exclusions.", { set: t(empty.label) }),
    };
  }
  const pool = sets.flatMap((s) => s.chars);
  if (noRepeats && length > pool.length) {
    return {
      ok: false,
      error: t(
        "Only {pool} different characters are available, so a {length}-character password has to repeat some. Shorten it, add character sets, or allow repeats.",
        { pool: pool.length, length },
      ),
    };
  }
  if (requireEach && length < sets.length) {
    return { ok: false, error: t("A password needs at least {count} characters to include one from each selected set.", { count: sets.length }) };
  }

  const bits = passwordEntropyBits(
    sets.map((s) => s.chars.length),
    length,
    requireEach,
    noRepeats,
  );
  const separator = lang === "ar" || lang === "ur" ? "، " : lang === "ja" || lang === "zh" ? "、" : ", ";
  const groups = sets.map((s) => {
    if (lang === "en") return `${s.chars.length} ${s.chars.length === 1 ? s.label.slice(0, -1) : s.label}`;
    // In this list "Digits" names a category, not the unit after a length input.
    const name = s.id === "digits" ? t("Digits") : t(s.label);
    return `${name} (${s.chars.length})`;
  });
  const explain = [
    t("{length} characters from a pool of {pool} ({sets})", { length, pool: pool.length, sets: groups.join(separator) }),
  ];
  const unconstrained = length * log2(pool.length);
  if (noRepeats || requireEach) {
    const rules = [noRepeats && t("no repeated characters"), requireEach && sets.length > 1 && t("at least one from each set")].filter(Boolean);
    if (rules.length > 0) {
      explain.push(t("Rules ({rules}) remove some combinations: {bits} bits less than free choice", {
        rules: rules.join(separator), bits: twoDecimals(unconstrained - bits, lang),
      }));
    }
  }

  const memberships = sets.map((s) => new Set(s.chars));
  return {
    ok: true,
    bits,
    explain,
    generate(rng) {
      // Draw candidates uniformly and keep the first one that satisfies the rules. Fixing a
      // character from each set into place instead would make some passwords likelier than others.
      for (;;) {
        const chars = noRepeats ? sampleDistinct(pool, length, rng) : Array.from({ length }, () => pick(pool, rng));
        if (!requireEach || memberships.every((set) => chars.some((c) => set.has(c)))) return chars.join("");
      }
    },
  };
}

/* --------------------------------------------------------------- passphrase */

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function planPassphrase(options: PassphraseOptions, words: readonly string[] = effWords(), lang = locale()): Plan {
  const count = options.words;
  if (words.length < 2) return { ok: false, error: t("The word list is empty.") };
  let bits = count * log2(words.length);
  const explain = [
    t("{count} words, each chosen from {size} ({bits} bits per word)", {
      count, size: words.length.toLocaleString(lang), bits: twoDecimals(log2(words.length), lang),
    }),
  ];
  if (options.capitalisation === "mixed") {
    bits += count;
    explain.push(t(`Each word is capitalised or not at random: +${count} bits`));
  }
  if (options.addNumber) {
    const extra = log2(10 * count);
    bits += extra;
    explain.push(t("One digit after a random word: +{bits} bits", { bits: twoDecimals(extra, lang) }));
  }
  if (options.addSymbol) {
    const extra = log2(EXTRA_SYMBOLS.length * count);
    bits += extra;
    explain.push(t("One of {count} symbols after a random word: +{bits} bits", {
      count: EXTRA_SYMBOLS.length, bits: twoDecimals(extra, lang),
    }));
  }
  return {
    ok: true,
    bits,
    explain,
    generate(rng) {
      const chosen = Array.from({ length: count }, () => {
        const word = pick(words, rng);
        switch (options.capitalisation) {
          case "title":
            return titleCase(word);
          case "upper":
            return word.toUpperCase();
          case "mixed":
            return rng.int(2) === 1 ? titleCase(word) : word;
          default:
            return word;
        }
      });
      const digitAt = options.addNumber ? rng.int(count) : -1;
      const digit = options.addNumber ? pick(DIGITS, rng) : "";
      const symbolAt = options.addSymbol ? rng.int(count) : -1;
      const symbol = options.addSymbol ? pick(EXTRA_SYMBOLS, rng) : "";
      return chosen.map((word, i) => word + (i === digitAt ? digit : "") + (i === symbolAt ? symbol : "")).join(options.separator);
    },
  };
}

/* ---------------------------------------------------------------------- pin */

/** One repeated digit, or a straight run up or down (wrapping past 9 and 0, as in 7890). */
export function isObviousPin(pin: string): boolean {
  if (pin.length < 2) return false;
  let same = true;
  let up = true;
  let down = true;
  for (let i = 1; i < pin.length; i += 1) {
    const step = (pin.charCodeAt(i) - pin.charCodeAt(i - 1) + 10) % 10;
    if (step !== 0) same = false;
    if (step !== 1) up = false;
    if (step !== 9) down = false;
  }
  return same || up || down;
}

/** There are exactly ten PINs of each obvious kind at every length from 3 digits up. */
const OBVIOUS_PIN_COUNT = 30;

export function planPin(options: PinOptions): Plan {
  const { length, avoidObvious } = options;
  let bits = length * log2(10);
  const explain = [t(`${length} digits (${log2(10).toFixed(2)} bits per digit)`)];
  if (avoidObvious) {
    bits += Math.log1p(-OBVIOUS_PIN_COUNT / 10 ** length) / Math.LN2;
    explain.push(t(`${OBVIOUS_PIN_COUNT} obvious PINs are skipped (one repeated digit, or a straight run such as 1234 or 9876)`));
  }
  return {
    ok: true,
    bits,
    explain,
    generate(rng) {
      for (;;) {
        const pin = Array.from({ length }, () => pick(DIGITS, rng)).join("");
        if (!avoidObvious || !isObviousPin(pin)) return pin;
      }
    },
  };
}

/* ------------------------------------------------------------ pronounceable */

export function planPronounceable(options: PronounceableOptions): Plan {
  const letters = options.length - (options.addDigits ? 2 : 0) - (options.addSymbol ? 1 : 0);
  if (letters < 2) return { ok: false, error: t("Too short for the selected extras.") };
  const consonants = Math.ceil(letters / 2);
  const vowels = Math.floor(letters / 2);
  let bits = consonants * log2(CONSONANTS.length) + vowels * log2(VOWELS.length);
  const explain = [
    t("{letters} letters: {consonants} of {totalConsonants} consonants alternating with {vowels} of {totalVowels} vowels", {
      letters, consonants, totalConsonants: CONSONANTS.length, vowels, totalVowels: VOWELS.length,
    }),
  ];
  if (options.capitalisation === "mixed") {
    bits += letters;
    explain.push(t("Each letter is upper or lower case at random: +{bits} bits", { bits: letters }));
  }
  if (options.addDigits) {
    bits += log2(100);
    explain.push(t(`Two digits at the end: +${log2(100).toFixed(2)} bits`));
  }
  if (options.addSymbol) {
    bits += log2(EXTRA_SYMBOLS.length);
    explain.push(t(`One of ${EXTRA_SYMBOLS.length} symbols at the end: +${log2(EXTRA_SYMBOLS.length).toFixed(2)} bits`));
  }
  return {
    ok: true,
    bits,
    explain,
    generate(rng) {
      let out = "";
      for (let i = 0; i < letters; i += 1) {
        let letter = pick(i % 2 === 0 ? CONSONANTS : VOWELS, rng);
        if (options.capitalisation === "mixed" ? rng.int(2) === 1 : options.capitalisation === "first" && i === 0) {
          letter = letter.toUpperCase();
        }
        out += letter;
      }
      if (options.addDigits) out += pick(DIGITS, rng) + pick(DIGITS, rng);
      if (options.addSymbol) out += pick(EXTRA_SYMBOLS, rng);
      return out;
    },
  };
}

/* --------------------------------------------------------------------- bulk */

export function generateMany(plan: ReadyPlan, count: number, rng: Rng): string[] {
  return Array.from({ length: count }, () => plan.generate(rng));
}

export { EFF_WORD_COUNT };
