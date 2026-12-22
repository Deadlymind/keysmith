import { locale, t } from "../i18n";
import { effWords } from "./eff-wordlist";
import { DIGITS } from "./password";
import { invalid, ready, twoDecimals, type Piece, type Plan } from "./plan";
import { pick } from "./random";

export type WordCase = "lower" | "title" | "upper" | "mixed";

export interface PassphraseOptions {
  words: number;
  separator: string;
  capitalisation: WordCase;
  addNumber: boolean;
  addSymbol: boolean;
}

export const SEPARATORS: { value: string; label: string }[] = [
  { value: "-", label: "Hyphen (-)" },
  { value: " ", label: "Space" },
  { value: ".", label: "Full stop (.)" },
  { value: "_", label: "Underscore (_)" },
  { value: ",", label: "Comma (,)" },
  { value: "", label: "None" },
];

/** Symbols used for the optional symbol in passphrases and pronounceable passwords. */
export const EXTRA_SYMBOLS = "!@#$%&*?";

export const titleCase = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

export function inCase(word: string, wanted: "lower" | "title" | "upper"): string {
  if (wanted === "title") return titleCase(word);
  return wanted === "upper" ? word.toUpperCase() : word;
}

/**
 * Words from a list, one uniform choice each. No word of the EFF list is the beginning of another
 * one, so even without a separator every phrase can be read in one way only and the count is exact.
 */
export function planPassphrase(options: PassphraseOptions, words: readonly string[] = effWords(), lang = locale()): Plan {
  const { words: length, separator, capitalisation, addNumber, addSymbol } = options;
  if (words.length < 2) return invalid(t("The word list is empty."));
  let count = BigInt(words.length) ** BigInt(length);
  const explain = [
    t("{count} words, each chosen from {size} ({bits} bits per word)", { count: length, size: words.length.toLocaleString(lang), bits: twoDecimals(Math.log2(words.length), lang) }),
  ];
  if (capitalisation === "mixed") {
    count *= 2n ** BigInt(length);
    explain.push(t("Each word is capitalised or not at random: +{bits} bits", { bits: length }));
  }
  if (addNumber) {
    count *= BigInt(DIGITS.length * length);
    explain.push(t("One digit after a random word: +{bits} bits", { bits: twoDecimals(Math.log2(DIGITS.length * length), lang) }));
  }
  if (addSymbol) {
    count *= BigInt(EXTRA_SYMBOLS.length * length);
    explain.push(t("One of {count} symbols after a random word: +{bits} bits", { count: EXTRA_SYMBOLS.length, bits: twoDecimals(Math.log2(EXTRA_SYMBOLS.length * length), lang) }));
  }
  return ready(count, explain, (rng) => {
    const chosen = Array.from({ length }, () => {
      const word = pick(words, rng);
      return inCase(word, capitalisation === "mixed" ? (rng.int(2) === 1 ? "title" : "lower") : capitalisation);
    });
    if (addNumber) chosen[rng.int(length)] += pick(DIGITS, rng);
    if (addSymbol) {
      // After the digit, when both land on the same word.
      chosen[rng.int(length)] += pick(EXTRA_SYMBOLS, rng);
    }
    return joinWords(chosen, separator);
  });
}

export function joinWords(words: readonly string[], separator: string): Piece[] {
  return words.flatMap((text, index): Piece[] => (index > 0 && separator ? [{ kind: "fixed", text: separator }, { kind: "word", text }] : [{ kind: "word", text }]));
}

/* --------------------------------------------------------------------- dice */

/** Dice for one word. */
export const ROLLS = 5;

/** The word for five rolls, as in the printed list: 1 1 1 1 1 is the first word, 6 6 6 6 6 the last. */
export function wordOfRolls(rolls: readonly number[], words: readonly string[] = effWords()): string {
  if (rolls.length !== ROLLS || rolls.some((roll) => !Number.isInteger(roll) || roll < 1 || roll > 6)) throw new RangeError("wordOfRolls: five rolls from 1 to 6");
  return words[rolls.reduce((index, roll) => index * 6 + roll - 1, 0)];
}

/** With real dice every choice comes from the table, so nothing that the browser would have to draw is left. */
export const fromDice = (options: PassphraseOptions): PassphraseOptions => ({
  ...options,
  capitalisation: options.capitalisation === "mixed" ? "title" : options.capitalisation,
  addNumber: false,
  addSymbol: false,
});

/** Finished words of a row of rolls. The rolls left over belong to the next word. */
export function wordsOfRolls(rolls: readonly number[]): string[] {
  return Array.from({ length: Math.floor(rolls.length / ROLLS) }, (_, word) => wordOfRolls(rolls.slice(word * ROLLS, (word + 1) * ROLLS)));
}
