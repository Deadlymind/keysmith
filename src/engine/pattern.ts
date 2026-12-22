import { locale, t } from "../i18n";
import { effWords } from "./eff-wordlist";
import { titleCase } from "./passphrase";
import { DEFAULT_SYMBOLS, DIGITS, LOWERCASE, UPPERCASE } from "./password";
import { invalid, ready, type Piece, type Plan } from "./plan";
import { pick } from "./random";

export interface PatternOptions {
  /** For example `Aaa-999-!!` */
  mask: string;
}

/** The signs with a meaning, for the legend. Everything else in a pattern stays as it is. */
export const PATTERN_SIGNS: readonly { sign: string; name: string }[] = [
  { sign: "A", name: "capital letter" },
  { sign: "a", name: "small letter" },
  { sign: "9", name: "digit" },
  { sign: "!", name: "symbol" },
  { sign: "*", name: "letter, digit or symbol" },
  { sign: "w", name: "word" },
  { sign: "W", name: "capitalised word" },
];
const OWN_SET = "character from your own set";

const CHARACTERS: Record<string, readonly string[]> = {
  A: [...UPPERCASE],
  a: [...LOWERCASE],
  "9": [...DIGITS],
  "!": [...DEFAULT_SYMBOLS],
  "*": [...LOWERCASE, ...UPPERCASE, ...DIGITS, ...DEFAULT_SYMBOLS],
};

export const MAX_MASK = 200;
export const MAX_SLOTS = 128;

type Slot = { kind: "fixed"; text: string } | { kind: "free"; name: string; from: readonly string[] } | { kind: "word"; name: string; title: boolean };

class MaskError extends Error {}

/** The characters between square brackets. `a-z` is a range, `\` keeps the next sign as it is. */
function readSet(signs: readonly string[], open: number): { from: string[]; end: number } {
  const found: string[] = [];
  let at = open + 1;
  const next = () => {
    if (signs[at] === "\\" && at + 1 < signs.length) at += 1;
    return signs[at++];
  };
  while (at < signs.length && signs[at] !== "]") {
    const first = next();
    if (signs[at] === "-" && at + 1 < signs.length && signs[at + 1] !== "]") {
      at += 1;
      const from = first.codePointAt(0) as number;
      const to = next().codePointAt(0) as number;
      if (to < from || to - from > 255) throw new MaskError(t("The range in the brackets at position {position} runs the wrong way or is too long.", { position: open + 1 }));
      for (let code = from; code <= to; code += 1) found.push(String.fromCodePoint(code));
    } else found.push(first);
  }
  if (signs[at] !== "]") throw new MaskError(t("The bracket at position {position} is never closed.", { position: open + 1 }));
  if (found.length === 0) throw new MaskError(t("The brackets at position {position} are empty.", { position: open + 1 }));
  return { from: [...new Set(found)], end: at };
}

function readMask(mask: string): Slot[] {
  const signs = Array.from(mask);
  const slots: Slot[] = [];
  for (let at = 0; at < signs.length; at += 1) {
    const sign = signs[at];
    if (sign === "{") {
      const close = signs.indexOf("}", at);
      const times = close < 0 ? Number.NaN : Number(signs.slice(at + 1, close).join("") || Number.NaN);
      const last = slots.at(-1);
      if (!last || !Number.isInteger(times) || times < 1 || times > MAX_SLOTS) {
        throw new MaskError(t("The braces at position {position} need a number from 1 to {max} and something in front of them.", { position: at + 1, max: MAX_SLOTS }));
      }
      for (let more = 1; more < times; more += 1) slots.push(last);
      at = close;
    } else if (sign === "[") {
      const { from, end } = readSet(signs, at);
      slots.push(from.length > 1 ? { kind: "free", name: OWN_SET, from } : { kind: "fixed", text: from[0] });
      at = end;
    } else if (sign === "\\" && at + 1 < signs.length) {
      at += 1;
      slots.push({ kind: "fixed", text: signs[at] });
    } else if (sign === "w" || sign === "W") {
      slots.push({ kind: "word", name: sign === "w" ? "word" : "capitalised word", title: sign === "W" });
    } else {
      const from = CHARACTERS[sign];
      slots.push(from ? { kind: "free", name: PATTERN_SIGNS.find((one) => one.sign === sign)?.name ?? "", from } : { kind: "fixed", text: sign });
    }
    if (slots.length > MAX_SLOTS) throw new MaskError(t("A pattern can have at most {max} places.", { max: MAX_SLOTS }));
  }
  return slots;
}

/**
 * A result for every place of the mask. Each place is an independent, uniform choice. Characters
 * have one length and no word of the list begins another, so different choices always give
 * different texts and the count is exact.
 */
export function planPattern({ mask }: PatternOptions, words: readonly string[] = effWords(), lang = locale()): Plan {
  if (mask === "") return invalid(t("Write a pattern, for example {example}.", { example: "Aaa-999-!!" }));
  let slots: Slot[];
  try {
    slots = readMask(mask);
  } catch (error) {
    if (error instanceof MaskError) return invalid(error.message);
    throw error;
  }
  const choices = slots.flatMap((slot) => (slot.kind === "fixed" ? [] : [{ name: slot.name, size: slot.kind === "word" ? words.length : slot.from.length }]));
  if (choices.length === 0) return invalid(t("Nothing in this pattern is left to chance. Use A, a, 9, !, * or w for the places to fill."));

  const lines = new Map<string, { name: string; size: number; count: number }>();
  for (const { name, size } of choices) {
    const key = `${name} ${size}`;
    const line = lines.get(key) ?? { name, size, count: 0 };
    line.count += 1;
    lines.set(key, line);
  }
  const explain = [...lines.values()].map(({ name, size, count }) => t("{count} × {name}, {size} choices each", { count, name: t(name), size: size.toLocaleString(lang) }));
  if (choices.length < slots.length) explain.push(t("Fixed characters add nothing: an attacker is assumed to know the pattern."));

  return ready(
    choices.reduce((count, { size }) => count * BigInt(size), 1n),
    explain,
    (rng) => {
      const pieces: Piece[] = [];
      for (const slot of slots) {
        const text = slot.kind === "fixed" ? slot.text : pick(slot.kind === "word" ? words : slot.from, rng);
        const last = pieces.at(-1);
        if (slot.kind === "word") pieces.push({ kind: "word", text: slot.title ? titleCase(text) : text });
        else if (last?.kind === slot.kind) last.text += text;
        else pieces.push({ kind: slot.kind, text });
      }
      return pieces;
    },
  );
}
