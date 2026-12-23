/**
 * What a row of letters costs a guesser who knows how words are built, and how many characters
 * the different scripts have to choose from.
 */
import { examples } from "./common";
import { CONSONANTS, VOWELS } from "./pronounceable";

/* ---------------------------------------------------------- letters in words */

const SIZE = 27; // The end of a word, and a to z.
const numberOf = (letter: string) => letter.charCodeAt(0) - 96;

/** How often one letter follows two others in some words. */
interface Habit {
  threes: Uint32Array;
  twos: Uint32Array;
  ones: Uint32Array;
  /** Different letters seen after two others, and after one. */
  afterTwo: Uint8Array;
  afterOne: Uint8Array;
  total: number;
}

function learn(words: readonly string[]): Habit {
  const threes = new Uint32Array(SIZE ** 3);
  const twos = new Uint32Array(SIZE ** 2);
  const ones = new Uint32Array(SIZE);
  let total = 0;
  for (const word of new Set(words)) {
    if (!/^[a-z]{3,14}$/.test(word)) continue;
    let before = 0;
    let last = 0;
    for (const letter of [...word, "`"]) {
      const next = numberOf(letter);
      threes[(before * SIZE + last) * SIZE + next] += 1;
      twos[last * SIZE + next] += 1;
      ones[next] += 1;
      total += 1;
      before = last;
      last = next;
    }
  }
  const different = (counts: Uint32Array) => Uint8Array.from({ length: counts.length / SIZE }, (_, row) => counts.subarray(row * SIZE, (row + 1) * SIZE).reduce((sum, count) => sum + (count > 0 ? 1 : 0), 0));
  return { threes, twos, ones, afterTwo: different(threes), afterOne: different(twos), total };
}

let habits: Habit[] | null = null;

const sumOf = (counts: Uint32Array, row: number) => {
  let sum = 0;
  for (let at = row * SIZE; at < (row + 1) * SIZE; at += 1) sum += counts[at];
  return sum;
};

/**
 * What it takes to guess a word that is on no list, letter by letter, by somebody who knows which
 * letters like to follow each other in some language. Written for "a" to "z". Letters drawn at
 * random cost more here than they do on their own, so nothing random is made to look like a word.
 */
export function wordBits(word: string): number {
  habits ??= examples().map(learn);
  return Math.min(...habits.map((habit) => bitsBy(habit, word))) + Math.log2(habits.length);
}

function bitsBy({ threes, twos, ones, afterTwo, afterOne, total }: Habit, word: string): number {
  let bits = 0;
  let before = 0;
  let last = 0;
  for (const letter of [...word, "`"]) {
    const next = numberOf(letter);
    const one = (ones[next] + 1) / (total + SIZE);
    const two = (twos[last * SIZE + next] + afterOne[last] * one) / (sumOf(twos, last) + afterOne[last]);
    const row = before * SIZE + last;
    const three = (threes[row * SIZE + next] + (afterTwo[row] || 1) * two) / (sumOf(threes, row) + (afterTwo[row] || 1));
    bits -= Math.log2(three);
    before = last;
    last = next;
  }
  return bits;
}

/** The price of syllables such as "tuvorebi", where consonants and vowels take turns. Null for everything else. */
export function syllableBits(word: string): number | null {
  let bits = 1;
  for (let at = 0; at < word.length; at += 1) {
    const vowel = VOWELS.includes(word[at]);
    if (!vowel && !CONSONANTS.includes(word[at])) return null;
    if (at > 0 && vowel === VOWELS.includes(word[at - 1])) return null;
    bits += Math.log2(vowel ? VOWELS.length : CONSONANTS.length);
  }
  return bits;
}

/* ------------------------------------------------------------------- scripts */

/** Letters and signs in everyday use. */
const SCRIPTS: readonly (readonly [script: RegExp, size: number])[] = [
  [/\p{Script=Cyrillic}/u, 33],
  [/\p{Script=Greek}/u, 24],
  [/\p{Script=Hebrew}/u, 27],
  [/\p{Script=Arabic}/u, 36],
  [/\p{Script=Armenian}/u, 38],
  [/\p{Script=Georgian}/u, 33],
  [/\p{Script=Hiragana}/u, 80],
  [/\p{Script=Katakana}/u, 80],
  [/\p{Script=Hangul}/u, 1200],
  [/\p{Script=Han}/u, 2500],
  [/\p{Extended_Pictographic}/u, 300],
];

/** How many signs there are to choose from where this one comes from. */
export function scriptOf(ch: string): { script: number; size: number } {
  const script = SCRIPTS.findIndex(([pattern]) => pattern.test(ch));
  // Thai, Devanagari, Bengali and their like have 50 to 80 signs, and there are typographic signs everywhere.
  return { script, size: script < 0 ? 70 : SCRIPTS[script][1] };
}

const SPECIAL: Record<string, string> = { ß: "ss", ё: "е", ø: "o", æ: "ae", œ: "oe", ł: "l", đ: "d", ı: "i", þ: "th", ð: "d" };

/** In small letters and without accents, the way the lists are written. One entry for each character that went in. */
export const plainLetters = (chars: readonly string[]): string[] =>
  chars.map((ch) => {
    const small = ch.toLowerCase();
    return SPECIAL[small] ?? (/[\p{Script=Latin}\p{Script=Greek}]/u.test(small) ? small.normalize("NFD").replace(/\p{M}/gu, "") : small);
  });
