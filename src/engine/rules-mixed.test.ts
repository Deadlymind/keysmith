import { describe, expect, it } from "vitest";
import { readRules } from "./rules";

/** Always the same row of numbers, so that a failure can be repeated. */
function dice(seed: number) {
  let state = seed;
  return (sides: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * sides);
  };
}

const NAMES = {
  upper: ["uppercase letter", "capital letter", "upper case letter"],
  lower: ["lowercase letter", "small letter", "lower case letter"],
  digits: ["number", "digit", "numeral"],
  symbols: ["special character", "symbol", "punctuation mark"],
};
const DENIED: [string, string[], Record<string, unknown>][] = [
  ["spaces", ["spaces", "blank spaces", "whitespace"], { spaces: true }],
  ["signs", ["< > &", "the characters < > &", "<, > or &"], { avoid: "&<>" }],
  ["personal", ["your name", "your username", "your email address"], { personal: true }],
  ["words", ["dictionary words", "common words"], { words: true }],
  ["foreign", ["accents", "umlauts", "emojis"], { foreign: true }],
];

/** A text with rules, and what it demands. */
function mixture(roll: (sides: number) => number): { text: string; demands: Record<string, unknown> } {
  const pick = <T>(list: readonly T[]): T => list[roll(list.length)];
  const some = <T>(list: readonly T[], count: number): T[] => {
    const rest = [...list];
    return Array.from({ length: count }, () => rest.splice(roll(rest.length), 1)[0]);
  };
  const joined = (list: string[], word: string) => (list.length < 2 ? list[0] : `${list.slice(0, -1).join(", ")}${pick([",", ""])} ${word} ${list.at(-1)}`);
  const demands: Record<string, unknown> = {};
  const parts: string[] = [];

  const min = 6 + roll(9);
  const max = min + 4 + roll(20);
  const length = roll(4);
  if (length === 0) parts.push(pick([`${min} to ${max} characters`, `between ${min} and ${max} characters long`, `${min}-${max} characters`]));
  if (length === 1) parts.push(pick([`at least ${min} characters`, `a minimum of ${min} characters`, `${min} or more characters`, `${min}+ characters`]));
  if (length === 2) parts.push(pick([`at most ${max} characters`, `no more than ${max} characters`, `not longer than ${max} characters`]));
  if (length < 2) demands.min = min;
  if (length === 0 || length === 2) demands.max = max;

  const kinds = some(["upper", "lower", "digits", "symbols"] as const, roll(5));
  for (const kind of kinds) demands[kind] = 1;
  if (kinds.length > 0) parts.push(roll(2) ? `at least ${joined(kinds.map((kind) => `${pick(["one", "1"])} ${pick(NAMES[kind])}`), "and")}` : `a mix of ${joined(kinds.map((kind) => `${pick(NAMES[kind])}s`), "and")}`);

  const denied = some(DENIED, roll(4));
  for (const [, , facts] of denied) Object.assign(demands, facts);
  if (denied.length > 0) parts.push(`${pick(["no", "must not contain", "cannot contain", "do not use"])} ${joined(denied.map(([, ways]) => pick(ways)), "or")}`);

  if (roll(4) === 0) {
    parts.push(pick(["no more than 2 identical characters in a row", "at most 2 consecutive identical characters"]));
    demands.run = 2;
  }
  if (roll(4) === 0) {
    parts.push(pick(["must start with a letter", "the first character must be a letter"]));
    demands.start = "letter";
  }
  const lines = some(parts, parts.length).map((part) => part[0].toUpperCase() + part.slice(1));
  return { text: pick([`${lines.join(". ")}.`, lines.map((line) => `- ${line}`).join("\n"), lines.join("; "), `Your password must have:\n* ${lines.join("\n* ")}`]), demands };
}

describe("rules put together at random", () => {
  it("finds exactly the demands a text was made from", () => {
    const roll = dice(2026);
    for (let run = 0; run < 1500; run += 1) {
      const { text, demands } = mixture(roll);
      const { found, unread } = readRules(text);
      const read: Record<string, unknown> = {};
      if (found) {
        if (found.min !== null) read.min = found.min;
        if (found.max !== null) read.max = found.max;
        for (const id of ["lower", "upper", "digits", "symbols"] as const) {
          if (found.need[id] > 0) read[id] = found.need[id];
          if (found.sets[id] === false) read[`no ${id}`] = true;
        }
        for (const id of ["spaces", "personal", "words", "foreign"] as const) if (found.spans.has(id)) read[id] = true;
        if (found.symbols) read.only = found.symbols;
        if (found.avoid) read.avoid = [...found.avoid].sort().join("");
        if (found.run > 0) read.run = found.run;
        if (found.start !== "any") read.start = found.start;
      }
      expect(read, text).toEqual(demands);
      expect(unread, text).toEqual([]);
    }
  });
});
