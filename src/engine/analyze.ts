/**
 * A local, pattern-aware strength estimate for a password somebody typed.
 *
 * The password is split into the cheapest possible sequence of recognisable pieces (words, names,
 * phrases, keyboard runs, sequences, repeats, dates) and leftover characters, and the cost of
 * guessing each piece is added up in bits. It is an estimate of how a smart guessing program
 * would fare, not a proof.
 *
 * Privacy: this module is pure computation. It makes no network requests, writes nothing to
 * storage and logs nothing. The password only exists in the arguments and the returned value.
 */
import { dictionary, SMALL, type ListId } from "./common";
import { plainLetters, scriptOf, syllableBits, wordBits } from "./letters";
import { MAX_ANALYSED_LENGTH } from "./limits";

export type SegmentKind = "dictionary" | "wordlike" | "sequence" | "keyboard" | "repeat" | "date" | "year" | "random";

export interface Segment {
  start: number;
  end: number;
  text: string;
  kind: SegmentKind;
  bits: number;
  /** What was recognised, for display. */
  note: string;
  /** Keep the repeated unit out of translation keys. */
  repeat?: { unit: string; count: number; single: boolean };
  /** Which list matched, when `kind` is "dictionary". */
  source?: ListId;
  /** Whether it stands there exactly as on the list, apart from capitals. */
  exact?: boolean;
}

export interface Analysis {
  /** Length in characters (code points). */
  length: number;
  bits: number;
  segments: Segment[];
  classes: { lower: boolean; upper: boolean; digits: boolean; symbols: boolean; other: boolean };
  warnings: string[];
  suggestions: string[];
}

const log2 = Math.log2;

/* ------------------------------------------------------------- characters */

type CharClass = "lower" | "upper" | "digit" | "symbol" | "space" | "other";

function classOf(ch: string): CharClass {
  if (ch >= "a" && ch <= "z") return "lower";
  if (ch >= "A" && ch <= "Z") return "upper";
  if (ch >= "0" && ch <= "9") return "digit";
  if (ch === " ") return "space";
  if (ch.length === 1 && ch > " " && ch <= "~") return "symbol";
  return "other";
}

const CLASS_SIZE = { lower: 26, upper: 26, digit: 10, symbol: 32, space: 1 };
type Common = keyof typeof CLASS_SIZE;
/** An accent is one more choice on top of the letter below it. */
const ACCENT_BITS = 2;

interface Sign {
  /** One of the signs on every keyboard, or a letter with an accent, which counts as the letter below it. */
  common: Common | null;
  accent: boolean;
  /** Everything else belongs to a script of its own. */
  script: number;
  size: number;
  upper: boolean;
}

const signs = new Map<string, Sign>();
function signOf(ch: string): Sign {
  let sign = signs.get(ch);
  if (!sign) {
    const own = classOf(ch);
    const upper = ch !== ch.toLowerCase();
    const latin = own === "other" && /\p{Script=Latin}/u.test(ch);
    sign = { common: own === "other" ? (latin ? (upper ? "upper" : "lower") : null) : own, accent: latin, upper, ...(own === "other" && !latin ? scriptOf(ch) : { script: -1, size: 0 }) };
    if (signs.size > 2000) signs.clear();
    signs.set(ch, sign);
  }
  return sign;
}

const isLetter = (ch: string) => /\p{L}/u.test(ch);
const isDigit = (ch: string) => ch >= "0" && ch <= "9";

/** Keys and codes use a small alphabet: hexadecimal, Base32 and Base64. */
function codePool(text: string): number | null {
  if (/^(?=.*\d)(?=.*[a-f])[\da-f]{8,}$|^(?=.*\d)(?=.*[A-F])[\dA-F]{8,}$/.test(text)) return 16;
  if (/^(?=.*\d)(?=.*[A-Z])[A-Z2-7]{16,}$/.test(text)) return 32;
  if (/^(?=.*\d)(?=.*[A-Z])(?=.*[a-z])([\w-]{20,}|[A-Za-z\d+/]{20,}={0,2})$/.test(text)) return 64;
  return null;
}

/** What each of these characters costs, if they were drawn at random from the smallest usual alphabet that has them all. */
function pricesFor(chars: readonly string[]): (ch: string) => number {
  const code = codePool(chars.join(""));
  const cases = new Map<number, Set<boolean>>();
  const classes = new Set<Common>();
  for (const ch of chars) {
    const { common, script, upper } = signOf(ch);
    if (common) classes.add(common);
    else cases.set(script, (cases.get(script) ?? new Set()).add(upper));
  }
  let pool = 0;
  for (const one of classes) pool += CLASS_SIZE[one];
  const each = log2(Math.max(code ?? pool, 1));
  return (ch) => {
    if (code && ch === "=") return 0;
    const { common, accent, script, size } = signOf(ch);
    if (common) return each + (accent ? ACCENT_BITS : 0);
    return log2(size * (cases.get(script)?.size ?? 1));
  };
}

/* ------------------------------------------------------- words, names, phrases */

const LEET: Record<string, string[]> = {
  "@": ["a"],
  "4": ["a"],
  "8": ["b"],
  "(": ["c"],
  "3": ["e"],
  "6": ["g"],
  "9": ["g"],
  "#": ["h"],
  "!": ["i"],
  "1": ["i", "l"],
  "|": ["i", "l"],
  "0": ["o"],
  $: ["s"],
  "5": ["s"],
  "+": ["t"],
  "7": ["t"],
  "2": ["z"],
};

function nCk(n: number, k: number): number {
  let result = 1;
  for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
  return result;
}

/** Extra guesses needed to cover the capitalisation used, in bits. */
function capitalisationBits(token: readonly string[]): number {
  const isUpper = (ch: string) => ch !== ch.toLowerCase();
  const letters = token.filter((ch) => ch.toLowerCase() !== ch.toUpperCase());
  const upper = letters.filter(isUpper).length;
  const lower = letters.length - upper;
  if (upper === 0) return 0;
  if (lower === 0 || (upper === 1 && (isUpper(letters[0]) || isUpper(letters[letters.length - 1])))) return 1;
  let variations = 0;
  for (let k = 1; k <= Math.min(upper, lower); k += 1) variations += nCk(upper + lower, k);
  const bits = log2(Math.max(variations, 2));
  // "ToBeOrNotToBe": a capital wherever a word begins, and never two in a row.
  return isUpper(letters[0]) && !letters.some((ch, at) => at > 0 && isUpper(ch) && isUpper(letters[at - 1])) ? Math.min(bits, 3) : bits;
}

/** What stands on the same keys without shift: "!QAZ" is "1qaz". */
const UNSHIFTED = new Map([..."!@#$%^&*()"].map((sign, index) => [sign, "1234567890"[index]]));

type How = "plain" | "reversed" | "swapped";
/** What is said about a word that was found, in small letters and with capitals. Whole sentences: every language puts the parts in an order of its own. */
const FOUND: Record<Exclude<ListId, "phrases">, Record<How, readonly [small: string, capitals: string]>> = {
  passwords: {
    plain: ["a very common password", "a very common password, capitalised"],
    reversed: ["a very common password, reversed", "a very common password, reversed, capitalised"],
    swapped: ["a very common password, with letters swapped for look-alikes", "a very common password, with letters swapped for look-alikes, capitalised"],
  },
  words: {
    plain: ["a common word", "a common word, capitalised"],
    reversed: ["a common word, reversed", "a common word, reversed, capitalised"],
    swapped: ["a common word, with letters swapped for look-alikes", "a common word, with letters swapped for look-alikes, capitalised"],
  },
  names: {
    plain: ["a common name", "a common name, capitalised"],
    reversed: ["a common name, reversed", "a common name, reversed, capitalised"],
    swapped: ["a common name, with letters swapped for look-alikes", "a common name, with letters swapped for look-alikes, capitalised"],
  },
  eff: {
    plain: ["a dictionary word", "a dictionary word, capitalised"],
    reversed: ["a dictionary word, reversed", "a dictionary word, reversed, capitalised"],
    swapped: ["a dictionary word, with letters swapped for look-alikes", "a dictionary word, with letters swapped for look-alikes, capitalised"],
  },
};
const PHRASE = "a well-known phrase";

const SHORTEST = 3;
/** Changed words have to be longer, or half of all random passwords would contain one. */
const SHORTEST_CHANGED = 4;
/** Three letters in the middle of other letters are more often chance than a word. */
const OPEN_SIDE_BITS = 3;

let longest = 0;
const longestEntry = () => (longest ||= Math.max(...[...dictionary().keys()].map((word) => word.length)));

/** Whether a word can end here: not in the middle of a row of letters or digits. "MyDog" has such a place in the middle. */
function endsAt(chars: readonly string[], at: number): boolean {
  if (at <= 0 || at >= chars.length) return true;
  const [before, after] = [chars[at - 1], chars[at]];
  if (isDigit(before) && isDigit(after)) return false;
  if (!isLetter(before) || !isLetter(after)) return true;
  return before === before.toLowerCase() && after !== after.toLowerCase();
}

/** Everything that stands on one of the lists, as it is, with capitals, reversed or with look-alikes. */
function dictionaryMatches(chars: readonly string[]): Segment[] {
  const all = dictionary();
  const found: Segment[] = [];
  const small = chars.map((ch) => ch.toLowerCase());
  const plain = plainLetters(chars);
  for (let start = 0; start < chars.length; start += 1) {
    let [asTyped, withoutAccents, withoutShift, reversed, swapped, swappedToo] = ["", "", "", "", "", ""];
    const substitutes = new Set<string>();
    for (let end = start + 1; end <= Math.min(chars.length, start + longestEntry()); end += 1) {
      const ch = small[end - 1];
      const instead = LEET[ch];
      if (instead) substitutes.add(ch);
      asTyped += ch;
      withoutAccents += plain[end - 1];
      withoutShift += UNSHIFTED.get(ch) ?? ch;
      reversed = plain[end - 1] + reversed;
      swapped += instead ? instead[0] : plain[end - 1];
      swappedToo += instead ? instead[instead.length - 1] : plain[end - 1];
      const length = end - start;
      if (length < SHORTEST) continue;
      let best: { list: ListId; bits: number; how: How } | null = null;
      const look = (word: string, extra: number, how: How) => {
        const entry = all.get(word);
        if (entry && (!best || entry.bits + extra < best.bits)) best = { list: entry.list, bits: entry.bits + extra, how };
      };
      look(asTyped, 0, "plain");
      look(withoutAccents, 0, "plain");
      if (length >= SHORTEST_CHANGED) {
        look(withoutShift, 1, "plain");
        look(reversed, 1, "reversed");
        if (substitutes.size > 0) {
          look(swapped, substitutes.size, "swapped");
          look(swappedToo, substitutes.size, "swapped");
        }
      }
      if (!best) continue;
      const { list, bits, how } = best as { list: ListId; bits: number; how: How };
      const token = chars.slice(start, end);
      const capitals = capitalisationBits(token);
      found.push({
        start,
        end,
        text: token.join(""),
        kind: "dictionary",
        bits: bits + capitals,
        note: list === "phrases" ? PHRASE : FOUND[list][how][capitals > 0 ? 1 : 0],
        source: list,
        exact: how === "plain",
      });
    }
  }
  return found;
}

/** Whether words can be kept apart by this, or end here. */
const isGap = (ch: string | undefined) => ch === undefined || " -_.,'".includes(ch);

/** Rows of at least so many letters. */
function rowsOfLetters(chars: readonly string[], least: number): [start: number, end: number][] {
  const rows: [number, number][] = [];
  let start = -1;
  for (let at = 0; at <= chars.length; at += 1) {
    if (at < chars.length && isLetter(chars[at])) {
      if (start < 0) start = at;
    } else if (start >= 0) {
      if (at - start >= least) rows.push([start, at]);
      start = -1;
    }
  }
  return rows;
}

/**
 * "mydogrex" is "my", "dog" and "rex": where words fill a whole row of letters, the short ones
 * count as well. Anywhere else three letters are more likely to be chance, and cost more.
 */
function settleShortWords(chars: readonly string[], matches: Segment[]): Segment[] {
  const short: Segment[] = [];
  const filled = new Set<number>();
  const rows = rowsOfLetters(chars, 1);
  // In a sentence the short words stand alone: "to be or not to be".
  const sentence = rows.length > 1 && matches.length > 0;
  for (const [from, to] of rows) {
    const alone = sentence && to - from < 3 && isGap(chars[from - 1]) && isGap(chars[to]);
    if (to - from < 5 && !alone) continue;
    const inside = matches.filter((one) => one.start >= from && one.end <= to);
    const small: Segment[] = [];
    for (let start = from; start < to; start += 1) {
      for (let end = start + 1; end <= Math.min(start + 2, to); end += 1) {
        const token = chars.slice(start, end);
        if (!SMALL.has(token.join("").toLowerCase())) continue;
        const capitals = capitalisationBits(token);
        small.push({ start, end, text: token.join(""), kind: "dictionary", bits: (end - start === 1 ? 4 : 6) + capitals, note: FOUND.words.plain[capitals > 0 ? 1 : 0], source: "words", exact: true });
      }
    }
    const all = [...inside, ...small];
    const fromLeft = new Set([from]);
    for (let at = from; at < to; at += 1) if (fromLeft.has(at)) for (const one of all) if (one.start === at) fromLeft.add(one.end);
    const fromRight = new Set([to]);
    for (let at = to; at > from; at -= 1) if (fromRight.has(at)) for (const one of all) if (one.end === at) fromRight.add(one.start);
    if (!fromLeft.has(to)) continue;
    short.push(...small.filter((one) => fromLeft.has(one.start) && fromRight.has(one.end)));
    for (let at = from; at < to; at += 1) filled.add(at);
  }
  const settled = matches.map((one) => {
    if (one.end - one.start > SHORTEST || filled.has(one.start)) return one;
    const open = (endsAt(chars, one.start) ? 0 : 1) + (endsAt(chars, one.end) ? 0 : 1);
    return open === 0 ? one : { ...one, bits: one.bits + open * OPEN_SIDE_BITS };
  });
  return [...settled, ...short];
}

/** "correct horse battery staple" and "p.a.s.s.w.o.r.d": the same entry with something between its letters. */
function spacedMatches(chars: readonly string[]): Segment[] {
  const places: number[] = [];
  chars.forEach((ch, at) => {
    if (isLetter(ch) || isDigit(ch)) places.push(at);
  });
  if (places.length === chars.length) return [];
  const squeezed = places.map((at) => chars[at]);
  return dictionaryMatches(squeezed).flatMap((one) => {
    const start = places[one.start];
    const end = places[one.end - 1] + 1;
    const gaps = end - start - (one.end - one.start);
    if (gaps === 0 || one.end - one.start < 6 || !endsAt(chars, start) || !endsAt(chars, end)) return [];
    // With one capital for each word, or none at all.
    const token = chars.slice(start, end);
    const starts = token.every((ch, at) => ch === ch.toLowerCase() || at === 0 || !isLetter(token[at - 1]));
    const own = capitalisationBits(squeezed.slice(one.start, one.end));
    return [{ ...one, start, end, text: token.join(""), bits: one.bits - own + (starts ? Math.min(own, 1) : own) + 1 }];
  });
}

/** Bits a row of letters has to cost less than letters drawn at random before it is called a word. */
const WORDLIKE_MARGIN = 2;
/** So many bits for each letter at most in words of many languages. Letters drawn at random cost about 7 in this way. */
const NATURAL_BITS = 4.75;
/** Guessing programs know a few million words and names of all languages, so that is what one costs that stands on no list here. Long ones are rarer. */
const MILLIONS_BITS = 22;
const RARE_LENGTH = 10;
const RARE_BITS = 2.3;

/** The price of a row of letters that may be a word. Regular syllables such as "tuvorebi" are more often made up than found in a dictionary. */
function wordlikeBits(word: string): number {
  const own = wordBits(word);
  const syllables = syllableBits(word);
  if (syllables !== null) return Math.min(own, syllables);
  return own / (word.length + 1) <= NATURAL_BITS ? Math.min(own, MILLIONS_BITS + Math.max(0, word.length - RARE_LENGTH) * RARE_BITS) : own;
}

/** Letters that follow each other the way they do in words, between places where a word can begin and end. */
function wordlikeMatches(chars: readonly string[], words: readonly Segment[]): Segment[] {
  const found: Segment[] = [];
  const plain = plainLetters(chars);
  for (const [from, to] of rowsOfLetters(chars, 4)) {
    const places = new Set([from, to]);
    for (let at = from + 1; at < to; at += 1) if (endsAt(chars, at)) places.add(at);
    for (const one of words) {
      if (one.end - one.start < 4) continue;
      if (one.start > from && one.start < to) places.add(one.start);
      if (one.end > from && one.end < to) places.add(one.end);
    }
    const sorted = [...places].sort((a, b) => a - b);
    for (const start of sorted) {
      for (const end of sorted) {
        if (end - start < 4 || end - start > 24) continue;
        const word = plain.slice(start, end).join("");
        if (!/^[a-z]+$/.test(word)) continue;
        const token = chars.slice(start, end);
        const price = pricesFor(token);
        const atRandom = token.reduce((sum, ch) => sum + price(ch), 0);
        const bits = wordlikeBits(word) + capitalisationBits(token);
        if (bits > atRandom - WORDLIKE_MARGIN) continue;
        found.push({ start, end, text: token.join(""), kind: "wordlike", bits, note: "reads like a word or a name" });
      }
    }
  }
  return found;
}

/** Identifiers that say which of their bits are random. */
function uuidMatches(chars: readonly string[]): Segment[] {
  const text = chars.join("");
  const version = /^[\da-f]{8}-[\da-f]{4}-([47])[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.exec(text)?.[1];
  if (!version) return [];
  return [{ start: 0, end: chars.length, text, kind: "random", ...(version === "4" ? { bits: 122, note: "a UUID, with 122 random bits" } : { bits: 74, note: "a UUID that begins with the time, with 74 random bits" }) }];
}

/* -------------------------------------------------------------- sequences */

function sequenceMatches(chars: readonly string[]): Segment[] {
  const found: Segment[] = [];
  const n = chars.length;
  let start = 0;
  while (start < n - 2) {
    const cls = classOf(chars[start]);
    if (cls !== "lower" && cls !== "upper" && cls !== "digit") {
      start += 1;
      continue;
    }
    const delta = chars[start + 1].codePointAt(0)! - chars[start].codePointAt(0)!;
    if (Math.abs(delta) < 1 || Math.abs(delta) > 2) {
      start += 1;
      continue;
    }
    let end = start + 1;
    while (end < n && classOf(chars[end]) === cls && chars[end].codePointAt(0)! - chars[end - 1].codePointAt(0)! === delta) end += 1;
    const length = end - start;
    if (length >= 3) {
      const first = chars[start];
      let base = "aAzZ019".includes(first) ? 4 : cls === "digit" ? 10 : 26;
      if (delta < 0) base *= 2;
      if (Math.abs(delta) > 1) base *= 2;
      found.push({
        start,
        end,
        text: chars.slice(start, end).join(""),
        kind: "sequence",
        bits: log2(base * length),
        note: delta > 0 ? "a counting sequence" : "a sequence counting down",
      });
      start = end - 1;
    } else {
      start += 1;
    }
  }
  return found;
}

type Row = readonly [row: number, firstColumn: number, keys: string];
/** The keys as they lie below each other, as they are labelled in different countries. The first row counts twice, once with shift. */
const KEYBOARDS: readonly (readonly Row[])[] = [
  [
    [0, -1, "`1234567890-="],
    [0, -1, "~!@#$%^&*()_+"],
    [1, 0, "qwertyuiop[]\\"],
    [2, 0, "asdfghjkl;'"],
    [3, 0, "zxcvbnm,./"],
  ],
  [
    [0, -1, "^1234567890ß"],
    [0, -1, "°!\"§$%&/()=?"],
    [1, 0, "qwertzuiopü+"],
    [2, 0, "asdfghjklöä#"],
    [3, 0, "yxcvbnm,.-"],
  ],
  [
    [0, 0, "1234567890"],
    [0, 0, "&é\"'(-è_çà)="],
    [1, 0, "azertyuiop^$"],
    [2, 0, "qsdfghjklmù*"],
    [3, 0, "wxcvbn,;:!"],
  ],
  [
    [0, 0, "1234567890-="],
    [0, 0, "!\"№;%:?*()_+"],
    [1, 0, "йцукенгшщзхъ"],
    [2, 0, "фывапролджэ"],
    [3, 0, "ячсмитьбю."],
  ],
];
const KEY_COUNT = 60;
const POSITIONS = KEYBOARDS.map((rows) => {
  const places = new Map<string, readonly [row: number, column: number]>();
  for (const [row, firstColumn, keys] of rows) [...keys].forEach((key, index) => places.set(key, [row, firstColumn + index]));
  return places;
});

const keyboardMatches = (chars: readonly string[]): Segment[] => POSITIONS.flatMap((places) => runsOnKeyboard(chars, places));

function runsOnKeyboard(chars: readonly string[], places: ReadonlyMap<string, readonly [row: number, column: number]>): Segment[] {
  const found: Segment[] = [];
  const n = chars.length;
  const at = (i: number) => places.get(chars[i].toLowerCase());
  let start = 0;
  while (start < n - 3) {
    const a = at(start);
    const b = at(start + 1);
    // Along a row like "asdf", or down a column like "1qaz".
    if (!a || !b || Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) !== 1) {
      start += 1;
      continue;
    }
    const down = b[0] - a[0];
    const across = b[1] - a[1];
    let end = start + 2;
    while (end < n) {
      const prev = at(end - 1);
      const cur = at(end);
      if (!prev || !cur || cur[0] - prev[0] !== down || cur[1] - prev[1] !== across) break;
      end += 1;
    }
    const length = end - start;
    if (length >= 4) {
      const token = chars.slice(start, end);
      found.push({
        start,
        end,
        text: token.join(""),
        kind: "keyboard",
        bits: log2(KEY_COUNT * (down === 0 ? 2 : 4) * length) + capitalisationBits(token),
        note: "a run of neighbouring keys",
      });
      start = end - 1;
    } else {
      start += 1;
    }
  }
  return found;
}

/* ---------------------------------------------------------------- repeats */

function repeatMatches(chars: readonly string[], blockBits: (block: string[]) => number): Segment[] {
  const found: Segment[] = [];
  const n = chars.length;
  let start = 0;
  while (start < n - 1) {
    let bestBlock = 0;
    let bestRepeats = 0;
    for (let block = 1; block <= (n - start) >> 1; block += 1) {
      let repeats = 1;
      outer: for (;;) {
        const from = start + repeats * block;
        if (from + block > n) break;
        for (let k = 0; k < block; k += 1) if (chars[from + k] !== chars[start + k]) break outer;
        repeats += 1;
      }
      // One character must appear three times in a row to count; a longer block, twice.
      if (repeats >= (block === 1 ? 3 : 2) && block * repeats > bestBlock * bestRepeats) {
        bestBlock = block;
        bestRepeats = repeats;
      }
    }
    if (bestBlock === 0) {
      start += 1;
      continue;
    }
    const end = start + bestBlock * bestRepeats;
    const unit = chars.slice(start, start + bestBlock);
    found.push({
      start,
      end,
      text: chars.slice(start, end).join(""),
      kind: "repeat",
      bits: blockBits(unit) + log2(bestRepeats),
      repeat: { unit: unit.join(""), count: bestRepeats, single: bestBlock === 1 },
      note: bestBlock === 1 ? `one character repeated ${bestRepeats} times` : `“${unit.join("")}” repeated ${bestRepeats} times`,
    });
    start = end;
  }
  return found;
}

/* ------------------------------------------------------------------ dates */

const MIN_YEAR_SPACE = 20;

function yearSpace(year: number, referenceYear: number): number {
  return Math.max(Math.abs(year - referenceYear), MIN_YEAR_SPACE);
}

function fullYear(twoDigits: number, referenceYear: number): number {
  const century = Math.floor(referenceYear / 100) * 100;
  return twoDigits + (twoDigits > referenceYear % 100 ? century - 100 : century);
}

function validDayMonth(a: number, b: number): boolean {
  return (a >= 1 && a <= 31 && b >= 1 && b <= 12) || (a >= 1 && a <= 12 && b >= 1 && b <= 31);
}

function isDigits(chars: readonly string[], from: number, to: number): boolean {
  for (let i = from; i < to; i += 1) if (chars[i] < "0" || chars[i] > "9") return false;
  return true;
}

function dateMatches(chars: readonly string[], referenceYear: number): Segment[] {
  const found: Segment[] = [];
  const n = chars.length;
  const num = (from: number, to: number) => Number(chars.slice(from, to).join(""));
  const validYear = (y: number) => y >= 1900 && y <= 2099;

  for (let start = 0; start < n; start += 1) {
    // A year on its own.
    if (start + 4 <= n && isDigits(chars, start, start + 4)) {
      const year = num(start, start + 4);
      if (validYear(year)) {
        found.push({
          start,
          end: start + 4,
          text: chars.slice(start, start + 4).join(""),
          kind: "year",
          bits: log2(yearSpace(year, referenceYear)),
          note: "a recent year",
        });
      }
    }
    // Dates without separators: ddmmyyyy, mmddyyyy, yyyymmdd, ddmmyy, mmddyy, yymmdd.
    for (const length of [8, 6]) {
      if (start + length > n || !isDigits(chars, start, start + length)) continue;
      const years: number[] = [];
      if (length === 8) {
        if (validYear(num(start + 4, start + 8)) && validDayMonth(num(start, start + 2), num(start + 2, start + 4))) years.push(num(start + 4, start + 8));
        if (validYear(num(start, start + 4)) && validDayMonth(num(start + 4, start + 6), num(start + 6, start + 8))) years.push(num(start, start + 4));
      } else {
        if (validDayMonth(num(start, start + 2), num(start + 2, start + 4))) years.push(fullYear(num(start + 4, start + 6), referenceYear));
        if (validDayMonth(num(start + 2, start + 4), num(start + 4, start + 6))) years.push(fullYear(num(start, start + 2), referenceYear));
      }
      if (years.length === 0) continue;
      const space = Math.min(...years.map((y) => yearSpace(y, referenceYear)));
      found.push({
        start,
        end: start + length,
        text: chars.slice(start, start + length).join(""),
        kind: "date",
        bits: log2(365 * space),
        note: "a date",
      });
    }
  }

  // Dates with separators, such as 14/02/1990 or 1990-02-14.
  // One placeholder per astral character (an emoji) keeps regex indexes equal to `chars` indexes.
  const text = chars.map((c) => (c.length === 1 ? c : "\uFFFD")).join("");
  if (text.length === chars.length) {
    const pattern = /(\d{1,4})([\/.\-_ ])(\d{1,2})\2(\d{1,4})/g;
    for (let from = 0; from < text.length; from += 1) {
      pattern.lastIndex = from;
      const m = pattern.exec(text);
      if (!m) break;
      from = m.index;
      const [full, a, , b, cFull] = m;
      const first = Number(a);
      const mid = Number(b);
      // The last number is matched greedily ("14/02/901" gives 901): also try its first two digits.
      for (const c of cFull.length > 2 ? [cFull, cFull.slice(0, 2)] : [cFull]) {
        const whole = full.slice(0, full.length - (cFull.length - c.length));
        const last = Number(c);
        let year: number | null = null;
        if (a.length === 4 && validYear(first) && c.length <= 2 && validDayMonth(mid, last)) year = first;
        else if (c.length === 4 && validYear(last) && a.length <= 2 && validDayMonth(first, mid)) year = last;
        else if (a.length <= 2 && c.length === 2 && validDayMonth(first, mid)) year = fullYear(last, referenceYear);
        if (year === null) continue;
        found.push({
          start: m.index,
          end: m.index + whole.length,
          text: whole,
          kind: "date",
          bits: log2(365 * yearSpace(year, referenceYear) * 4),
          note: "a date",
        });
        break;
      }
    }
  }
  return found;
}

/* ------------------------------------------------------------- the search */

interface Cover {
  segments: Segment[];
  bits: number;
}

const NOTHING_FOUND = "no pattern found";

/** The cheapest way to cover everything with matches and, where `price` says what they cost, single leftover characters. */
function cheapestCover(chars: readonly string[], matches: readonly Segment[], price?: (ch: string) => number): Segment[] {
  const n = chars.length;
  const endingAt: Segment[][] = Array.from({ length: n + 1 }, () => []);
  for (const m of matches) endingAt[m.end].push(m);

  const cost = new Array<number>(n + 1).fill(Infinity);
  const via = new Array<Segment | null>(n + 1).fill(null);
  cost[0] = 0;
  for (let end = 1; end <= n; end += 1) {
    if (price) cost[end] = cost[end - 1] + price(chars[end - 1]);
    for (const m of endingAt[end]) {
      const total = cost[m.start] + m.bits;
      if (total < cost[end]) {
        cost[end] = total;
        via[end] = m;
      }
    }
  }

  const reversed: Segment[] = [];
  /** Whether the piece on the right is made of leftovers too. */
  let loose = false;
  let end = n;
  while (end > 0) {
    const m = via[end];
    if (m) {
      reversed.push(m);
      loose = false;
      end = m.start;
      continue;
    }
    const last = reversed[reversed.length - 1];
    const bits = price ? price(chars[end - 1]) : 0;
    if (loose) reversed[reversed.length - 1] = { ...last, start: end - 1, text: chars[end - 1] + last.text, bits: last.bits + bits };
    else reversed.push({ start: end - 1, end, text: chars[end - 1], kind: "random", bits, note: NOTHING_FOUND });
    loose = true;
    end -= 1;
  }
  return reversed.reverse();
}

/** The same filler used again, a separator between words for example, is nearly free to guess. */
function summed(segments: readonly Segment[]): Cover {
  const seen = new Set<string>();
  let bits = 0;
  const final = segments.map((one) => {
    if (one.kind !== "random") {
      bits += one.bits;
      return one;
    }
    const again = seen.has(one.text);
    seen.add(one.text);
    const own = again ? 1 : Math.max(one.bits, 1);
    bits += own;
    return { ...one, bits: own, note: again ? "the same filler as before" : one.note };
  });
  // What stands side by side without a pattern is one piece for the reader.
  const joined: Segment[] = [];
  for (const one of final) {
    const last = joined.at(-1);
    if (last?.kind === "random" && one.kind === "random") joined[joined.length - 1] = { ...last, end: one.end, text: last.text + one.text, bits: last.bits + one.bits, note: NOTHING_FOUND };
    else joined.push(one);
  }
  return { segments: joined, bits };
}

/** Short pieces turn up in random characters by chance: a date in 32 hexadecimal digits means nothing. */
const CHANCE_BITS = 4;

/** The hyphen in "KFQP-3391-XNVB": a sign that cuts everything into blocks of one length. The last one may be shorter. */
function separatorOf(chars: readonly string[]): string | null {
  for (const sign of "- _.:/") {
    const lengths = chars.join("").split(sign).map((block) => Array.from(block).length);
    if (lengths.length > 2 && lengths[0] > 1 && lengths.at(-1)! > 0 && lengths.every((length, at) => (at < lengths.length - 1 ? length === lengths[0] : length <= lengths[0]))) return sign;
  }
  return null;
}

/** Such signs tell hardly anything. The first one shows the pattern. */
const separators = (chars: readonly string[]): Segment[] => {
  const sign = separatorOf(chars);
  return chars.flatMap((ch, at) => (ch === sign ? [{ start: at, end: at + 1, text: ch, kind: "random" as const, bits: chars.indexOf(ch) === at ? TURN_BITS : 1, note: NOTHING_FOUND }] : []));
};

/** As if the leftovers had been drawn at random. */
function coverByChance(chars: readonly string[], all: readonly Segment[]): Cover {
  const cuts = separators(chars);
  const matches = [...all.map((one) => (one.end - one.start < chars.length ? { ...one, bits: one.bits + CHANCE_BITS } : one)), ...cuts];
  // What a leftover character costs depends on the other leftovers, and those are only known once
  // the cover is chosen. Start from the whole password and look twice.
  let segments = cheapestCover(chars, matches, pricesFor(chars.filter((ch) => ch !== cuts[0]?.text)));
  for (let pass = 0; pass < 2; pass += 1) {
    const leftovers = segments.filter((one) => one.kind === "random" && !cuts.includes(one)).flatMap((one) => Array.from(one.text));
    if (leftovers.length === 0) break;
    segments = cheapestCover(chars, matches, pricesFor(leftovers));
  }
  return summed(segments);
}

const LONGEST_FILLER = 16;
/** What it takes to guess that something else begins here: around words, where there are habits, between characters that mean nothing, and between separators. */
const TURN_BITS = 2;
const FREE_TURN_BITS = 3.2;
const BLOCK_TURN_BITS = log2(3);

/** What people put around words: a digit or two, an exclamation mark at the end, a hyphen between. */
function fillerBits(token: readonly string[], habits: boolean, turn: number): number {
  const [first] = token;
  const { common, size } = signOf(first);
  if (habits && common === "digit") return token.length * log2(10) + 0.5;
  if (habits && common === "space") return 1;
  if (habits && common === "symbol" && token.every((ch) => ch === first)) return (first === "!" || "-_.,".includes(first) ? 2 : "?*#@$&+%/:".includes(first) ? 4 : 6) + log2(token.length);
  return turn + token.reduce((sum, ch) => sum + log2(common ? CLASS_SIZE[common] : size) + (signOf(ch).accent ? ACCENT_BITS : 0), 0);
}

/** As if it had been put together from blocks of one kind: words with decoration around them, or "KFQP-3391-xnvb". */
function coverByBlocks(chars: readonly string[], matches: readonly Segment[], habits: boolean): Cover {
  const fillers: Segment[] = separators(chars);
  const cut = fillers[0]?.text;
  const cutAt = (at: number) => cut !== undefined && (chars[at] ?? cut) === cut;
  const familyOf = (ch: string) => {
    const { common, script, upper } = signOf(ch);
    return common ?? `${script}${upper}`;
  };
  for (let start = 0; start < chars.length; start += 1) {
    for (let end = start + 1; end <= Math.min(chars.length, start + LONGEST_FILLER) && familyOf(chars[end - 1]) === familyOf(chars[start]); end += 1) {
      const token = chars.slice(start, end);
      const turn = habits ? TURN_BITS : cutAt(start - 1) && cutAt(end) ? BLOCK_TURN_BITS : FREE_TURN_BITS;
      fillers.push({ start, end, text: token.join(""), kind: "random", bits: fillerBits(token, habits, turn), note: NOTHING_FOUND });
    }
  }
  return summed(cheapestCover(chars, [...matches, ...fillers]));
}

/** Whether at least half of it was recognised, so that somebody seems to have made it up. */
function isMadeUp({ segments }: Cover, length: number): boolean {
  const known = segments.filter((one) => one.kind !== "random");
  const total = known.reduce((sum, one) => sum + one.end - one.start, 0);
  return total === length || (total * 2 >= length && known.some((one) => one.end - one.start >= 4));
}

function decompose(chars: readonly string[], matches: readonly Segment[]): Cover {
  const habits = coverByBlocks(chars, matches, true);
  const covers = [coverByChance(chars, matches), coverByBlocks(chars, matches, false), ...(isMadeUp(habits, chars.length) ? [habits] : [])];
  return covers.reduce((best, one) => (one.bits < best.bits ? one : best));
}

function findMatches(chars: readonly string[], referenceYear: number, allowRepeats: boolean): Segment[] {
  const listed = dictionaryMatches(chars);
  const matches = [
    ...settleShortWords(chars, listed),
    ...spacedMatches(chars),
    ...wordlikeMatches(chars, listed),
    ...uuidMatches(chars),
    ...sequenceMatches(chars),
    ...keyboardMatches(chars),
    ...dateMatches(chars, referenceYear),
  ];
  if (allowRepeats) {
    matches.push(
      ...repeatMatches(chars, (block) =>
        // The repeated unit is costed with and without repeats inside it, whichever is cheaper:
        // "aaaaaaaaaaaaaaaaaaaaab" typed twice is not 44 random characters.
        block.length === 1
          ? pricesFor(block)(block[0])
          : Math.min(decompose(block, findMatches(block, referenceYear, false)).bits, decompose(block, findMatches(block, referenceYear, true)).bits),
      ),
    );
  }
  return matches;
}

/* --------------------------------------------------------------- feedback */

function feedback(chars: readonly string[], segments: readonly Segment[], bits: number): { warnings: string[]; suggestions: string[] } {
  const warnings: string[] = [];
  const suggestions: string[] = [];
  const has = (kind: SegmentKind) => segments.some((s) => s.kind === kind);
  const whole = segments.length === 1 ? segments[0] : null;

  if (whole?.source === "passwords") {
    warnings.push(
      whole.exact
        ? "This is one of the most common passwords. Guessing programs try it right at the start."
        : "This is one of the most common passwords with small changes. Guessing programs try such changes right away.",
    );
  } else if (segments.some((s) => s.source === "passwords")) {
    warnings.push("It contains a very common password. Adding characters around one barely helps.");
  }
  if (segments.some((s) => s.source === "phrases")) warnings.push("Well-known phrases are on the lists of guessing programs, with and without spaces.");
  else if (whole?.kind === "dictionary" && whole.source !== "passwords") warnings.push("A single word or name, even with capitals or swapped letters, is among the first things tried.");
  if (has("wordlike")) warnings.push("A part of it reads like a word or a name. Guessing programs know millions of them.");
  if (has("keyboard")) warnings.push("Runs of neighbouring keys such as “qwerty” or “asdf” are well known to guessing programs.");
  if (has("sequence")) warnings.push("Counting sequences such as “abc” or “1234” add almost nothing.");
  if (has("repeat")) warnings.push("Repeated characters or repeated blocks add very little.");
  if (has("date") || has("year")) warnings.push("Dates and years are easy to guess, especially ones that matter to you.");
  if (segments.some((s) => s.source === "names")) warnings.push("Names are among the first things a guessing program tries.");
  if (chars.every((c) => classOf(c) === "digit") && chars.length > 0) warnings.push("Digits alone give only ten choices per position.");

  if (chars.length < 12) suggestions.push("Make it longer. Length helps more than anything else: aim for at least 14 characters.");
  if (bits < 70) {
    suggestions.push("Use a randomly generated password or a passphrase of five or more random words instead of something you made up.");
  }
  if (segments.filter((s) => s.kind === "dictionary").length >= 3 && bits >= 50) {
    suggestions.push("Several words in a row are only strong if they were picked at random, not chosen as a phrase.");
  }
  suggestions.push("Use a different password for every account, and keep them in a password manager.");
  return { warnings, suggestions };
}

/* -------------------------------------------------------------------- API */

export function analyzePassword(password: string, referenceYear: number = new Date().getFullYear()): Analysis {
  const chars = Array.from(password).slice(0, MAX_ANALYSED_LENGTH);
  const classes = { lower: false, upper: false, digits: false, symbols: false, other: false };
  for (const ch of chars) {
    const cls = classOf(ch);
    if (cls === "lower") classes.lower = true;
    else if (cls === "upper") classes.upper = true;
    else if (cls === "digit") classes.digits = true;
    else if (cls === "symbol" || cls === "space") classes.symbols = true;
    else classes.other = true;
  }
  if (chars.length === 0) return { length: 0, bits: 0, segments: [], classes, warnings: [], suggestions: [] };

  const { segments, bits } = decompose(chars, findMatches(chars, referenceYear, true));
  return { length: chars.length, bits, segments, classes, ...feedback(chars, segments, bits) };
}
