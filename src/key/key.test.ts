import { describe, expect, it } from "vitest";
import { along, countAt, FRAMES, layoutOf, type Scale, type Size } from "./layout";
import { bladePath, bowPath, dimplesOf, holesOf, tipOf, type Shape } from "./shape";
import { depthOf, numbersFrom } from "./teeth";

const salt = new Uint8Array(16).fill(3);

describe("teeth", () => {
  it("are always the same for the same secret, and quite different for a similar one", () => {
    const one = numbersFrom("correct horse", 40, salt);
    expect(numbersFrom("correct horse", 40, salt)).toEqual(one);
    const other = numbersFrom("correct horsf", 40, salt);
    expect(one.filter((value, index) => Math.abs(value - other[index]) < 0.001).length).toBeLessThan(3);
    expect(numbersFrom("correct horse", 40, new Uint8Array(16).fill(4))).not.toEqual(one);
    // More teeth do not change the first ones.
    expect(numbersFrom("correct horse", 60, salt).slice(0, 40)).toEqual(one);
  });

  it("use a salt that nobody can know", () => {
    expect(numbersFrom("a", 3)).toEqual(numbersFrom("a", 3));
    expect(numbersFrom("a", 3)).not.toEqual(numbersFrom("a", 3, salt));
  });

  it("cut deeper the more bits a character carries", () => {
    const deepest = (bits: number) => depthOf(0.9999, bits);
    expect(depthOf(0.5, 0)).toBe(0);
    expect(deepest(0.8)).toBeLessThan(deepest(3.3));
    expect(deepest(3.3)).toBeLessThan(deepest(6.5));
    expect(deepest(6.6)).toBeLessThanOrEqual(1);
    for (const bits of [0.5, 2, 4, 6.5]) expect(depthOf(0, bits)).toBeGreaterThan(0);
  });
});

const scales: Record<string, Scale> = {
  password: { min: 4, max: 128, knee: 24, share: 0.78 },
  words: { min: 3, max: 12, knee: 6, share: 0.88 },
};

describe("the bench", () => {
  it("finds the length for every place and back again", () => {
    for (const scale of Object.values(scales)) {
      for (const size of ["wide", "slim"] as const) {
        const { room } = FRAMES[size];
        let before = 0;
        for (let count = scale.min; count <= scale.max; count += 1) {
          const place = along(count, scale, size);
          expect(place).toBeGreaterThan(before);
          before = place;
          expect(countAt(place, scale, size)).toBe(count);
        }
        expect(before).toBeCloseTo(room, 6);
        expect(countAt(-50, scale, size)).toBe(scale.min);
        expect(countAt(room * 2, scale, size)).toBe(scale.max);
      }
    }
  });

  it("keeps every key and its text inside the drawing", () => {
    const shapes: Shape[] = ["cylinder", "lever", "locker", "wave", "hex", "dimple"];
    for (const shape of shapes) {
      const scale = shape === "lever" ? scales.words : scales.password;
      for (const size of ["wide", "slim"] as Size[]) {
        for (let count = scale.min; count <= scale.max; count += 1) {
          const layout = layoutOf(size, { shape, count, scale, longest: 9 });
          const { width, height, x, y, half, gap, font, sides, slot, perSide, length } = layout;
          if (layout.hanging) {
            expect(y + perSide * slot).toBeLessThan(height);
            // The longest word ends before the edge of the screen.
            expect(x + half + gap + layout.deepest + 9 * font * 0.6).toBeLessThan(width);
            continue;
          }
          expect(x + length + (shape === "lever" ? 1.9 * half : tipOf(half))).toBeLessThan(width);
          if (layout.text === "block") continue;
          expect(perSide * sides).toBeGreaterThanOrEqual(count);
          const reach = half + gap + font * (shape === "lever" ? 1 : 0.95) + (shape === "lever" ? layout.deepest : 0);
          expect(y - reach, `${shape} ${size} ${count}`).toBeGreaterThanOrEqual(0);
          if (sides === 2) {
            expect(y + reach, `${shape} ${size} ${count}`).toBeLessThanOrEqual(height);
            // The bar of the stop begins below the characters and does not run through the last one.
            if (shape !== "lever") expect(layout.floor, `${shape} ${size} ${count}`).toBeGreaterThan(y + reach - 0.01);
          }
          expect(layout.floor).toBeLessThan(height);
          // A character is never wider than its place.
          if (shape !== "lever") expect(font * 0.6).toBeLessThanOrEqual(slot + 0.001);
        }
      }
    }
  });

  it("keeps the characters large enough to read", () => {
    for (const count of [8, 12, 16, 20, 24, 32, 40, 64]) {
      const wide = layoutOf("wide", { shape: "cylinder", count, scale: scales.password, longest: 0 });
      // At 768 pixels, the narrowest window for this drawing.
      expect((wide.font * 768) / 1440).toBeGreaterThan(18);
    }
    for (const count of [8, 12, 16, 20, 24]) expect(layoutOf("slim", { shape: "cylinder", count, scale: scales.password, longest: 0 }).font).toBeGreaterThan(28);
  });
});

describe("outlines", () => {
  it("are closed paths of finite numbers for every shape", () => {
    for (const shape of ["cylinder", "lever", "locker", "wave", "hex", "dimple"] as Shape[]) {
      for (const lower of [[], [0.2, 0.9, 0.4, 0.1, 1]]) {
        const d = bladePath({ shape, upper: [0.1, 1, 0.5, 0, 0.7], lower, pitch: 30, half: 60, deepest: 48, length: 150 }) + bowPath(shape, 230, 60) + holesOf(shape, 230);
        expect(d).not.toMatch(/NaN|Infinity|undefined/);
        expect(d.match(/M/g)?.length).toBe(d.match(/Z/g)?.length);
      }
    }
  });

  it("has a dimple for every byte, none outside the blade", () => {
    for (const bytes of [8, 16, 32, 64, 128]) {
      const dimples = dimplesOf(new Array<number>(bytes).fill(1), 600, 60);
      expect(dimples).toHaveLength(bytes);
      for (const { x, y, r } of dimples) {
        expect(x - r).toBeGreaterThan(0);
        expect(x + r).toBeLessThan(600);
        expect(Math.abs(y) + r).toBeLessThan(60);
      }
    }
  });
});
