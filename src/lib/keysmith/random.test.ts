import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRng, cryptoRng, pick, sampleDistinct, shuffle, uniformInt } from "./random";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("uniformInt (rejection sampling)", () => {
  // With an 8-bit word every possible input can be tried, so the check is exact rather than statistical.
  it.each([2, 3, 5, 6, 7, 10, 26, 62, 94, 100, 200, 255, 256])("maps every 8-bit word to %i results with no bias", (n) => {
    const counts = new Array<number>(n).fill(0);
    let rejected = 0;
    for (let word = 0; word < 256; word += 1) {
      let calls = 0;
      const REJECTED = -1;
      let result: number;
      try {
        result = uniformInt(
          n,
          () => {
            calls += 1;
            if (calls > 1) throw REJECTED; // the first word was thrown away and another was asked for
            return word;
          },
          256,
        );
      } catch (thrown) {
        expect(thrown).toBe(REJECTED);
        rejected += 1;
        continue;
      }
      counts[result] += 1;
    }
    const perResult = Math.floor(256 / n);
    expect(counts.every((c) => c === perResult)).toBe(true);
    expect(rejected).toBe(256 % n);
  });

  it("shows why plain modulo is not good enough", () => {
    const counts = new Array<number>(6).fill(0);
    for (let word = 0; word < 256; word += 1) counts[word % 6] += 1;
    expect(new Set(counts).size).toBeGreaterThan(1);
  });

  it("rejects 32-bit words above the last full block", () => {
    // 2^32 = 3 * 1431655765 + 1, so only the single word 0xFFFFFFFF is rejected for n = 3.
    const words = [0xffffffff, 0xffffffff, 7];
    let used = 0;
    expect(uniformInt(3, () => words[used++])).toBe(1);
    expect(used).toBe(3);
    expect(uniformInt(3, () => 0xfffffffe)).toBe(0xfffffffe % 3);
  });

  it("validates n", () => {
    const zero = () => 0;
    expect(() => uniformInt(0, zero)).toThrow(RangeError);
    expect(() => uniformInt(-3, zero)).toThrow(RangeError);
    expect(() => uniformInt(2.5, zero)).toThrow(RangeError);
    expect(() => uniformInt(2 ** 32 + 1, zero)).toThrow(RangeError);
    expect(uniformInt(1, () => { throw new Error("no randomness needed"); })).toBe(0);
    expect(uniformInt(2 ** 32, () => 123456)).toBe(123456);
  });
});

describe("createRng", () => {
  it("takes words from the filler in order, refilling when the batch runs out", () => {
    let fills = 0;
    let counter = 0;
    const rng = createRng((buffer) => {
      fills += 1;
      for (let i = 0; i < buffer.length; i += 1) buffer[i] = counter++;
    }, 4);
    const drawn = Array.from({ length: 10 }, () => rng.int(2 ** 32));
    expect(drawn).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(fills).toBe(3);
  });

  it("uses crypto.getRandomValues and never Math.random", () => {
    const mathRandom = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random must not be used");
    });
    const getRandomValues = vi.spyOn(globalThis.crypto, "getRandomValues");
    const rng = createRng();
    for (let i = 0; i < 500; i += 1) rng.int(94);
    expect(getRandomValues).toHaveBeenCalled();
    expect(mathRandom).not.toHaveBeenCalled();
  });

  it("is statistically flat for a range that does not divide 2^32", () => {
    const n = 7;
    const draws = 140_000;
    const counts = new Array<number>(n).fill(0);
    for (let i = 0; i < draws; i += 1) counts[cryptoRng.int(n)] += 1;
    const expected = draws / n;
    const chiSquare = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
    // 6 degrees of freedom: a fair generator exceeds 40 about once in two million runs.
    expect(chiSquare).toBeLessThan(40);
  });
});

describe("helpers", () => {
  it("pick stays inside the list", () => {
    const items = ["a", "b", "c"];
    for (let i = 0; i < 200; i += 1) expect(items).toContain(pick(items, cryptoRng));
    expect(() => pick([], cryptoRng)).toThrow(RangeError);
  });

  it("shuffle keeps the same elements", () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    const shuffled = shuffle(items.slice(), cryptoRng);
    expect(shuffled.slice().sort((a, b) => a - b)).toEqual(items);
  });

  it("sampleDistinct returns different elements", () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    for (let i = 0; i < 100; i += 1) {
      const sample = sampleDistinct(items, 30, cryptoRng);
      expect(new Set(sample).size).toBe(30);
    }
    expect(() => sampleDistinct(items, 31, cryptoRng)).toThrow(RangeError);
  });
});

describe("source code", () => {
  it("contains no call to Math.random anywhere in src", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts") && /Math\s*\.\s*random\s*\(/.test(readFileSync(full, "utf8"))) offenders.push(full);
      }
    };
    walk(path.resolve(__dirname, "..", ".."));
    expect(offenders).toEqual([]);
  });
});
