import { locale, t } from "../i18n";
import { EXTRA_SYMBOLS } from "./passphrase";
import { DIGITS } from "./password";
import { invalid, ready, twoDecimals, type Plan } from "./plan";
import { pick } from "./random";

export type LetterCase = "lower" | "first" | "mixed";

export interface PronounceableOptions {
  length: number;
  capitalisation: LetterCase;
  addDigits: boolean;
  addSymbol: boolean;
}

export const CONSONANTS = "bcdfghjklmnprstvwz";
export const VOWELS = "aeiou";

/** Consonants and vowels in turn, so that the result can be read aloud. */
export function planPronounceable({ length, capitalisation, addDigits, addSymbol }: PronounceableOptions, lang = locale()): Plan {
  const letters = length - (addDigits ? 2 : 0) - (addSymbol ? 1 : 0);
  if (letters < 2) return invalid(t("Too short for the selected extras."));
  const consonants = Math.ceil(letters / 2);
  const vowels = Math.floor(letters / 2);
  let count = BigInt(CONSONANTS.length) ** BigInt(consonants) * BigInt(VOWELS.length) ** BigInt(vowels);
  const explain = [
    t("{letters} letters: {consonants} of {totalConsonants} consonants alternating with {vowels} of {totalVowels} vowels", {
      letters,
      consonants,
      totalConsonants: CONSONANTS.length,
      vowels,
      totalVowels: VOWELS.length,
    }),
  ];
  if (capitalisation === "mixed") {
    count *= 2n ** BigInt(letters);
    explain.push(t("Each letter is upper or lower case at random: +{bits} bits", { bits: letters }));
  }
  if (addDigits) {
    count *= 100n;
    explain.push(t("Two digits at the end: +{bits} bits", { bits: twoDecimals(Math.log2(100), lang) }));
  }
  if (addSymbol) {
    count *= BigInt(EXTRA_SYMBOLS.length);
    explain.push(t("One of {count} symbols at the end: +{bits} bits", { count: EXTRA_SYMBOLS.length, bits: twoDecimals(Math.log2(EXTRA_SYMBOLS.length), lang) }));
  }
  return ready(count, explain, (rng) => {
    let text = "";
    for (let at = 0; at < letters; at += 1) {
      const letter = pick(at % 2 === 0 ? CONSONANTS : VOWELS, rng);
      const capital = capitalisation === "mixed" ? rng.int(2) === 1 : capitalisation === "first" && at === 0;
      text += capital ? letter.toUpperCase() : letter;
    }
    if (addDigits) text += pick(DIGITS, rng) + pick(DIGITS, rng);
    if (addSymbol) text += pick(EXTRA_SYMBOLS, rng);
    return [{ kind: "free", text }];
  });
}
