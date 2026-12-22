import type { Layout } from "./layout";
import { bladePath, bowPath, type Shape } from "./shape";

const NONE: readonly number[] = [];
/** Cuts that belong to one character, or to one word. */
export const stepsOf = (shape: Shape): number => (shape === "lever" ? 5 : 1);

const tenth = (value: number) => Math.round(value * 10) / 10;

/** The whole key as one path. On keys with two sides the first half of the cuts is above. */
export function outline(layout: Layout, shape: Shape, cuts: readonly number[]): string {
  const { pitch, half, deepest, length, bow, sides, perSide } = layout;
  const above = sides === 2 ? perSide * stepsOf(shape) : cuts.length;
  const blade = shape === "dimple" ? { upper: NONE, lower: NONE } : { upper: cuts.slice(0, above), lower: cuts.slice(above) };
  return bowPath(shape, bow, half) + bladePath({ shape, ...blade, pitch, half, deepest, length });
}

/** The pins between the characters and their cuts. `lift` moves a pin together with its character. */
export function pinsOf(layout: Layout, cuts: readonly number[], lift: (index: number) => number = () => 0): string {
  const { slot, half, gap, deepest, perSide, sides, size } = layout;
  const wide = Math.min(size === "wide" ? 5 : 2.6, slot * 0.17) / 2;
  return cuts
    .map((cut, index) => {
      const below = sides === 2 && index >= perSide;
      const x = ((below ? index - perSide : index) + 0.5) * slot;
      const sign = below ? 1 : -1;
      const top = sign * (half + gap) + lift(index);
      const end = sign * half - sign * cut * deepest;
      const neck = end + sign * wide * 1.4;
      return `M${tenth(x - wide)} ${tenth(top)}V${tenth(neck)}L${tenth(x)} ${tenth(end)}L${tenth(x + wide)} ${tenth(neck)}V${tenth(top)}Z`;
    })
    .join("");
}

/** Where the characters will stand, on a blank that has not been cut yet. */
export function dotsOf({ perSide, sides, slot, half, gap, deepest, size }: Layout, shape: Shape): string {
  if (shape === "dimple") return "";
  const out = half + gap + (shape === "lever" ? deepest : 0) + (size === "wide" ? 14 : 7);
  const r = size === "wide" ? 4 : 2;
  return Array.from({ length: perSide * sides }, (_, index) => {
    const x = ((index % perSide) + 0.5) * slot;
    const y = index < perSide ? -out : out;
    return `M${tenth(x - r)} ${tenth(y)}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
  }).join("");
}

/** The wheel that cuts the first key. */
export const CUTTER = `M${Array.from({ length: 16 }, (_, index) => {
  const turn = (index / 16) * Math.PI * 2;
  const at = (angle: number, r: number) => `${tenth(Math.cos(angle) * r)} ${tenth(Math.sin(angle) * r)}`;
  return `${at(turn, 40)}L${at(turn + 0.2, 32)}`;
}).join("L")}Z`;
