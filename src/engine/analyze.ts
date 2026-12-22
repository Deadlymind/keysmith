/**
 * A local, pattern-aware strength estimate for a password somebody typed.
 *
 * The password is split into the cheapest possible sequence of recognisable pieces (dictionary
 * words, keyboard runs, sequences, repeats, dates) and leftover characters, and the cost of
 * guessing each piece is added up in bits. It is an estimate of how a smart guessing program
 * would fare, not a proof.
 *
 * Privacy: this module is pure computation. It makes no network requests, writes nothing to
 * storage and logs nothing. The password only exists in the arguments and the returned value.
 */
import { dictionaries, longestEntryLength, type Dictionary } from "./common";
import { effWords } from "./eff-wordlist";

export type SegmentKind = "dictionary" | "sequence" | "keyboard" | "repeat" | "date" | "year" | "random";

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
  /** Which dictionary matched, when `kind` is "dictionary". */
  source?: Dictionary["id"];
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

export const MAX_ANALYSED_LENGTH = 256;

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

const CLASS_SIZE: Record<CharClass, number> = { lower: 26, upper: 26, digit: 10, symbol: 32, space: 1, other: 100 };

/** Size of the smallest standard character pool that contains every given character. */
function poolSize(chars: string[]): number {
  const seen = new Set<CharClass>();
  for (const ch of chars) seen.add(classOf(ch));
  let size = 0;
  for (const cls of seen) size += CLASS_SIZE[cls];
  return Math.max(size, 1);
}

/* ------------------------------------------------------------- dictionary */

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
function capitalisationBits(token: string[]): number {
  let upper = 0;
  let lower = 0;
  for (const ch of token) {
    const cls = classOf(ch);
    if (cls === "upper") upper += 1;
    else if (cls === "lower") lower += 1;
  }
  if (upper === 0) return 0;
  const firstOnly = upper === 1 && classOf(token[0]) === "upper";
  const lastOnly = upper === 1 && classOf(token[token.length - 1]) === "upper";
  if (lower === 0 || firstOnly || lastOnly) return 1;
  let variations = 0;
  for (let k = 1; k <= Math.min(upper, lower); k += 1) variations += nCk(upper + lower, k);
  return log2(Math.max(variations, 2));
}

/** The token with look-alike digits and symbols turned back into letters, in each plausible way. */
function unleet(lowered: string[]): { text: string; substitutions: number }[] {
  const used = new Set<string>();
  let ambiguous = false;
  for (const ch of lowered) {
    const options = LEET[ch];
    if (options) {
      used.add(ch);
      if (options.length > 1) ambiguous = true;
    }
  }
  if (used.size === 0) return [];
  const variants = ambiguous ? [0, 1] : [0];
  return variants.map((choice) => ({
    text: lowered.map((ch) => (LEET[ch] ? LEET[ch][Math.min(choice, LEET[ch].length - 1)] : ch)).join(""),
    substitutions: used.size,
  }));
}

/** What stands on the same keys without shift: "!QAZ" is "1qaz". */
const UNSHIFTED = new Map([..."!@#$%^&*()"].map((sign, index) => [sign, "1234567890"[index]]));
const unshifted = (lowered: string[]) => lowered.map((ch) => UNSHIFTED.get(ch) ?? ch).join("");

const withoutAccents = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");

type How = "plain" | "reversed" | "swapped";
/** What is said about a word that was found, in small letters and with capitals. Whole sentences: every language puts the parts in an order of its own. */
const FOUND: Record<Dictionary["id"], Record<How, readonly [small: string, capitals: string]>> = {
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

function dictionaryMatches(chars: string[], lists: Dictionary[], maxLength: number): Segment[] {
  const found: Segment[] = [];
  const n = chars.length;
  for (let start = 0; start < n; start += 1) {
    for (let end = start + 3; end <= Math.min(n, start + maxLength); end += 1) {
      const token = chars.slice(start, end);
      const lowered = token.map((c) => c.toLowerCase());
      const plain = lowered.join("");
      const candidates: { text: string; extraBits: number; how: How }[] = [
        { text: plain, extraBits: 0, how: "plain" },
        { text: withoutAccents(plain), extraBits: 0, how: "plain" },
        { text: unshifted(lowered), extraBits: 1, how: "plain" },
      ];
      candidates.push({ text: [...lowered].reverse().join(""), extraBits: 1, how: "reversed" });
      for (const variant of unleet(lowered)) {
        candidates.push({ text: variant.text, extraBits: variant.substitutions, how: "swapped" });
      }

      let best: Segment | null = null;
      for (const candidate of candidates) {
        for (const list of lists) {
          const rank = list.ranks.get(candidate.text);
          if (rank === undefined) continue;
          const caps = capitalisationBits(token);
          const bits = Math.max(log2(list.offset + rank), 1) + candidate.extraBits + caps;
          if (best && best.bits <= bits) continue;
          best = {
            start,
            end,
            text: token.join(""),
            kind: "dictionary",
            bits,
            note: FOUND[list.id][candidate.how][caps > 0 ? 1 : 0],
            source: list.id,
          };
        }
      }
      if (best) found.push(best);
    }
  }
  return found;
}

/* -------------------------------------------------------------- sequences */

function sequenceMatches(chars: string[]): Segment[] {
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

/** The keys as they lie below each other. The first row counts twice, once with shift. */
const KEYBOARD_ROWS: [row: number, firstColumn: number, keys: string][] = [
  [0, -1, "`1234567890-="],
  [0, -1, "~!@#$%^&*()_+"],
  [1, 0, "qwertyuiop[]\\"],
  [2, 0, "asdfghjkl;'"],
  [3, 0, "zxcvbnm,./"],
];
const KEY_POSITION = new Map<string, [row: number, column: number]>();
for (const [row, firstColumn, keys] of KEYBOARD_ROWS) [...keys].forEach((key, index) => KEY_POSITION.set(key, [row, firstColumn + index]));
const KEY_COUNT = KEY_POSITION.size;

function keyboardMatches(chars: string[]): Segment[] {
  const found: Segment[] = [];
  const n = chars.length;
  const at = (i: number) => KEY_POSITION.get(chars[i].toLowerCase());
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

function repeatMatches(chars: string[], blockBits: (block: string[]) => number): Segment[] {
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

function isDigits(chars: string[], from: number, to: number): boolean {
  for (let i = from; i < to; i += 1) if (chars[i] < "0" || chars[i] > "9") return false;
  return true;
}

function dateMatches(chars: string[], referenceYear: number): Segment[] {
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

interface Decomposition {
  segments: Segment[];
  bits: number;
}

/** The cheapest way to cover the whole password with matches and single leftover characters. */
function cheapestCover(chars: string[], matches: Segment[], bitsPerLeftover: number): Segment[] {
  const n = chars.length;
  const endingAt: Segment[][] = Array.from({ length: n + 1 }, () => []);
  for (const m of matches) endingAt[m.end].push(m);

  const cost = new Array<number>(n + 1).fill(Infinity);
  const via = new Array<Segment | null>(n + 1).fill(null);
  cost[0] = 0;
  for (let end = 1; end <= n; end += 1) {
    cost[end] = cost[end - 1] + bitsPerLeftover;
    via[end] = null;
    for (const m of endingAt[end]) {
      const total = cost[m.start] + m.bits;
      if (total < cost[end]) {
        cost[end] = total;
        via[end] = m;
      }
    }
  }

  const reversed: Segment[] = [];
  let end = n;
  while (end > 0) {
    const m = via[end];
    if (m) {
      reversed.push(m);
      end = m.start;
    } else {
      const last = reversed[reversed.length - 1];
      if (last && last.kind === "random" && last.start === end) {
        last.start = end - 1;
        last.text = chars[end - 1] + last.text;
      } else {
        reversed.push({ start: end - 1, end, text: chars[end - 1], kind: "random", bits: 0, note: "no pattern found" });
      }
      end -= 1;
    }
  }
  return reversed.reverse();
}

function decompose(chars: string[], matches: Segment[]): Decomposition {
  // Leftover characters are costed against the pool of the leftovers themselves, which is only
  // known once the cover is chosen. Start from the whole password's pool and refine once.
  let perChar = log2(poolSize(chars));
  let segments = cheapestCover(chars, matches, perChar);
  for (let pass = 0; pass < 2; pass += 1) {
    const leftovers = segments.filter((s) => s.kind === "random").flatMap((s) => Array.from(s.text));
    if (leftovers.length === 0) break;
    const refined = log2(poolSize(leftovers));
    if (refined === perChar) break;
    perChar = refined;
    segments = cheapestCover(chars, matches, perChar);
  }

  const leftovers = segments.filter((s) => s.kind === "random").flatMap((s) => Array.from(s.text));
  const finalPerChar = leftovers.length > 0 ? log2(poolSize(leftovers)) : 0;
  const seen = new Set<string>();
  let bits = 0;
  segments = segments.map((s) => {
    if (s.kind !== "random") {
      bits += s.bits;
      return s;
    }
    // The same filler used again (a separator between words, say) is nearly free to guess.
    const repeated = seen.has(s.text);
    seen.add(s.text);
    const own = repeated ? 1 : Math.max(Array.from(s.text).length * finalPerChar, 1);
    bits += own;
    return { ...s, bits: own, note: repeated ? "the same filler as before" : "no pattern found" };
  });
  return { segments, bits };
}

let longestEntry = 0;

function findMatches(chars: string[], referenceYear: number, allowRepeats: boolean): Segment[] {
  const lists = dictionaries(effWords());
  longestEntry ||= longestEntryLength(lists);
  const matches = [
    ...dictionaryMatches(chars, lists, longestEntry),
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
          ? log2(CLASS_SIZE[classOf(block[0])])
          : Math.min(
              decompose(block, findMatches(block, referenceYear, false)).bits,
              decompose(block, findMatches(block, referenceYear, true)).bits,
            ),
      ),
    );
  }
  return matches;
}

/* --------------------------------------------------------------- feedback */

function feedback(chars: string[], segments: Segment[], bits: number): { warnings: string[]; suggestions: string[] } {
  const warnings: string[] = [];
  const suggestions: string[] = [];
  const has = (kind: SegmentKind) => segments.some((s) => s.kind === kind);
  const whole = segments.length === 1 ? segments[0] : null;

  if (whole?.source === "passwords") {
    warnings.push("This is one of the most common passwords. Guessing programs try it within the first few hundred attempts.");
  } else if (segments.some((s) => s.source === "passwords")) {
    warnings.push("It contains a very common password. Adding characters around one barely helps.");
  }
  if (whole?.kind === "dictionary" && whole.source !== "passwords") warnings.push("A single word or name, even with capitals or swapped letters, is among the first things tried.");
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
