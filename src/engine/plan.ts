import { log2Of } from "./count";
import type { Rng } from "./random";

/** A stretch of a result. The drawn key has a block for every word and stays uncut where the text is fixed. */
export interface Piece {
  text: string;
  kind: "free" | "word" | "fixed";
}

/** A validated set of options, ready to generate from. */
export interface ReadyPlan {
  ok: true;
  /** How many different results there are, each equally likely. */
  count: bigint;
  /** log2 of the count: the entropy of the generator itself. */
  bits: number;
  /** How the count was worked out, one fact per line. */
  explain: string[];
  make(rng: Rng): Piece[];
  /** The same as `make`, as plain text. */
  generate(rng: Rng): string;
}

export interface InvalidPlan {
  ok: false;
  /** What is wrong and what to do about it. */
  error: string;
}

export type Plan = ReadyPlan | InvalidPlan;

export const textOf = (pieces: readonly Piece[]): string => pieces.map((piece) => piece.text).join("");

export function ready(count: bigint, explain: string[], make: (rng: Rng) => Piece[]): ReadyPlan {
  return { ok: true, count, bits: log2Of(count), explain, make, generate: (rng) => textOf(make(rng)) };
}

export const invalid = (error: string): InvalidPlan => ({ ok: false, error });

export function generateMany(plan: ReadyPlan, count: number, rng: Rng): string[] {
  return Array.from({ length: count }, () => plan.generate(rng));
}

/** 12.9248 → "12.92", in the notation of the language. */
export function twoDecimals(value: number, lang: string): string {
  return Number(value.toFixed(2)).toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Between the entries of a list. */
export function comma(lang: string): string {
  if (lang === "ar" || lang === "ur") return "، ";
  return lang === "ja" || lang === "zh" ? "、" : ", ";
}
