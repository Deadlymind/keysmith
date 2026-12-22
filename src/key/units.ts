import type { Segment } from "@/engine/analyze";
import type { Piece } from "@/engine/plan";
import { CONSONANTS, VOWELS } from "@/engine/pronounceable";
import type { Mode } from "@/engine/settings";
import { kindOf, type CharKind } from "@/engine/spelling";
import { depthOf, numbersFrom } from "./teeth";
import type { Shape } from "./shape";

/** Something that stands on the key: a character on its cut, or a word on its bit. */
export interface Unit {
  text: string;
  /** The separator behind a word. */
  after: string;
  kind: CharKind | "word" | "fixed";
  cuts: number[];
}

export const SHAPES: Record<Mode, Shape> = { password: "cylinder", passphrase: "lever", pin: "locker", pronounceable: "wave", pattern: "hex", secret: "dimple" };

/** A word of the list is five rolls of a die, so its bit has five steps with six heights. */
const STEPS = 5;

const BITS_OF_WORD = Math.log2(7776);

function wordsOf(pieces: readonly Piece[], text: string): Unit[] {
  const units: Unit[] = [];
  for (const piece of pieces) {
    if (piece.kind === "fixed" && units.length > 0) units[units.length - 1].after += piece.text;
    else units.push({ text: piece.text, after: "", kind: "word", cuts: [] });
  }
  const numbers = numbersFrom(text, units.length * STEPS);
  units.forEach((unit, index) => {
    unit.cuts = numbers.slice(index * STEPS, (index + 1) * STEPS).map((number) => Math.floor(number * 6) / 5);
  });
  return units;
}

/** Every character with the depth of its cut. `bits` is what the whole text is worth. */
export function unitsOf(mode: Mode, pieces: readonly Piece[], bits: number): Unit[] {
  const text = pieces.map((piece) => piece.text).join("");
  if (mode === "passphrase") return wordsOf(pieces, text);
  const free = pieces.reduce((sum, piece) => sum + (piece.kind === "free" ? Array.from(piece.text).length : 0), 0);
  const words = pieces.filter((piece) => piece.kind === "word").length;
  const each = free > 0 ? Math.max(0, bits - words * BITS_OF_WORD) / free : 0;
  const worth = (piece: Piece, character: string) => {
    if (piece.kind === "fixed") return 0;
    if (piece.kind === "word") return BITS_OF_WORD / piece.text.length;
    if (mode !== "pronounceable" || kindOf(character) !== "letter") return mode === "pronounceable" ? Math.log2(10) : each;
    return Math.log2((VOWELS.includes(character.toLowerCase()) ? VOWELS : CONSONANTS).length);
  };
  const numbers = numbersFrom(text, Array.from(text).length);
  let index = 0;
  return pieces.flatMap((piece) =>
    Array.from(piece.text).map((character): Unit => {
      const cut = depthOf(numbers[index], worth(piece, character));
      index += 1;
      return { text: character, after: "", kind: piece.kind === "fixed" ? "fixed" : kindOf(character), cuts: [cut] };
    }),
  );
}

/** For a password somebody typed: what is easy to guess hardly leaves a mark. */
export function unitsOfSegments(segments: readonly Segment[]): Unit[] {
  const text = segments.map((segment) => segment.text).join("");
  const numbers = numbersFrom(text, Array.from(text).length);
  let index = 0;
  return segments.flatMap((segment) => {
    const characters = Array.from(segment.text);
    return characters.map((character): Unit => {
      const cut = depthOf(numbers[index], segment.bits / characters.length);
      index += 1;
      return { text: character, after: "", kind: kindOf(character), cuts: [cut] };
    });
  });
}

/** The dimples of a key for machines: one for every byte that is left to chance. */
export function dimplesFor(text: string, bits: number): number[] {
  if (text === "") return [];
  return numbersFrom(text, Math.min(128, Math.max(8, Math.round(bits / 8)))).map((number) => Math.round(number * 5) / 5);
}
