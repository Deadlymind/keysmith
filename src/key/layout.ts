import type { Shape } from "./shape";

/**
 * Where everything lies on the bench, in units of a drawing that is 1440 wide on large screens and
 * 390 wide on phones. The text above the key is ordinary text on the page, so its size is worked
 * out here as well.
 */
export type Size = "wide" | "slim";

/** How the length of a key grows: evenly up to `knee`, which is reached at `share` of the room, then ever less. */
export interface Scale {
  min: number;
  max: number;
  knee: number;
  share: number;
}

export const FRAMES = {
  wide: { width: 1440, height: 366, start: 330, room: 1056, bow: 230 },
  slim: { width: 390, height: 190, start: 88, room: 272, bow: 96 },
} as const;

/** Height of one word on a phone, where the key for a passphrase hangs down. */
export const WORD_ROW = 42;

/** Where the shaft of a hanging key is. The names of the ratings stand beside it. */
const HANG = 88;

/** On a phone nearly all of the room goes to the usual lengths. */
const bendOf = ({ share }: Scale, size: Size) => (size === "wide" ? share : Math.min(0.9, share + 0.1)) * FRAMES[size].room;

export function along(count: number, scale: Scale, size: Size): number {
  const { knee, max } = scale;
  const { room } = FRAMES[size];
  const bend = bendOf(scale, size);
  if (count <= knee) return (count / knee) * bend;
  return bend + ((count - knee) / (max - knee)) * (room - bend);
}

/** The other way round: the length that belongs to a place on the bench. */
export function countAt(place: number, scale: Scale, size: Size): number {
  const { knee, min, max } = scale;
  const { room } = FRAMES[size];
  const bend = bendOf(scale, size);
  const count = place <= bend ? (place / bend) * knee : knee + ((place - bend) / (room - bend)) * (max - knee);
  return Math.min(max, Math.max(min, Math.round(count)));
}

export interface Layout {
  size: Size;
  /** Measures of the drawing. */
  width: number;
  height: number;
  /** The shoulder of the key. */
  x: number;
  y: number;
  /** On phones a key for words hangs down. */
  hanging: boolean;
  sides: 1 | 2;
  /** Characters or words on one side. */
  perSide: number;
  /** Room of one character or word. */
  slot: number;
  /** Distance between two cuts. */
  pitch: number;
  half: number;
  deepest: number;
  length: number;
  bow: number;
  /** Space between the key and the text. */
  gap: number;
  font: number;
  /** Characters stand on their cuts, or the text is a block above the key. */
  text: "standing" | "block";
  /** Where the bar of the stop begins: below the key, or below the characters under it. */
  floor: number;
}

/** Width of a character of the typeface for secrets, as a share of its size. */
export const ADVANCE = 0.6;

export interface Wanted {
  shape: Shape;
  /** Characters, words or bytes. */
  count: number;
  scale: Scale;
  /** The longest word, for keys with one bit per word. */
  longest: number;
}

export function layoutOf(size: Size, { shape, count, scale, longest }: Wanted): Layout {
  const frame = FRAMES[size];
  const wide = size === "wide";
  const base = { size, width: frame.width, x: frame.start, bow: frame.bow };
  const words = shape === "lever";
  const length = along(Math.max(count, scale.min), scale, size);

  if (shape === "dimple") {
    const half = wide ? 60 : 30;
    return { ...base, height: wide ? 260 : 112, y: wide ? 126 : 54, hanging: false, sides: 1, perSide: count, slot: 0, pitch: 0, half, deepest: 0, length, gap: 0, font: 0, text: "block", floor: wide ? 186 : 84 };
  }
  if (words && !wide) {
    const start = 122;
    const room = count * WORD_ROW;
    const font = Math.min(30, (frame.width - 190) / (Math.max(8, longest) * ADVANCE));
    return { ...base, height: start + room + 34, x: HANG, y: start, hanging: true, sides: 1, perSide: count, slot: WORD_ROW, pitch: WORD_ROW / 5, half: 9, deepest: 44, length: room, gap: 20, font, text: "standing", floor: start };
  }

  const twoSided = words || (wide ? count > 36 : shape !== "locker" || count > 12);
  const sides = twoSided ? 2 : 1;
  const perSide = Math.ceil(Math.max(count, 1) / sides);
  const slot = length / perSide;
  if (words) {
    const font = Math.min(58, (slot * 0.94) / (Math.max(8, longest) * ADVANCE));
    return { ...base, height: frame.height, y: 183, hanging: false, sides, perSide, slot, pitch: slot / 5, half: 17, deepest: 60, length, gap: 28, font, text: "standing", floor: 200 };
  }
  const roomy = shape === "locker" ? 0.8 : 0.6;
  const font = Math.min(wide ? (sides === 2 ? 62 : 88) : 46, slot / Math.max(roomy, ADVANCE));
  const tight = Math.min(1, slot / (wide ? 30 : 17));
  const half = wide ? (sides === 2 ? 64 : 62) : 33;
  const deepest = (sides === 2 ? half * 0.8 : half * 1.26) * Math.max(0.45, tight);
  const gap = wide ? (sides === 2 ? 28 : 46) : sides === 2 ? 17 : 24;
  const y = wide ? (sides === 2 ? 183 : 226) : sides === 2 ? 95 : 122;
  const text = font >= 14 ? "standing" : "block";
  const floor = y + half + (sides === 2 && text === "standing" ? gap + font * 0.95 : 0);
  return { ...base, height: frame.height, y, hanging: false, sides, perSide, slot, pitch: slot, half, deepest, length, gap, font, text, floor };
}
