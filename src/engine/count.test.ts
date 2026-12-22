import { describe, expect, it } from "vitest";
import { isTangled, log2Of, passwordCounter, type CountedRules } from "./count";
import { cryptoRng } from "./random";

/** Every way to fill `length` places with members of the sets, tried one by one. */
function byHand({ sets, distinct, run }: CountedRules, length: number): number {
  const members = sets.flatMap((set, index) => Array.from({ length: set.size }, (_, member) => ({ set: index, member })));
  let count = 0;
  const walk = (chosen: { set: number; member: number }[]) => {
    if (chosen.length === length) {
      if (sets.every((set, index) => chosen.filter((one) => one.set === index).length >= set.min)) count += 1;
      return;
    }
    for (const one of members) {
      if (chosen.length === 0 && !sets[one.set].first) continue;
      if (distinct && chosen.includes(one)) continue;
      if (run > 0 && chosen.length >= run && chosen.slice(-run).every((before) => before === one)) continue;
      walk([...chosen, one]);
    }
  };
  walk([]);
  return count;
}

describe("counting passwords under rules", () => {
  const cases: CountedRules[] = [];
  for (const distinct of [false, true])
    for (const run of [0, 1, 2])
      for (const first of [true, false])
        for (const mins of [
          [0, 0, 0],
          [1, 0, 2],
          [1, 1, 1],
        ])
          cases.push({ sets: [2, 1, 3].map((size, index) => ({ size, min: mins[index], first: first || index === 0 })), distinct, run });

  it("agrees with trying them all", () => {
    for (const rules of cases) for (const length of [1, 2, 3, 4, 5]) expect(passwordCounter(rules)(length).total).toBe(BigInt(byHand(rules, length)));
  });

  it("draws each of them equally often", () => {
    for (const rules of cases.filter((_, index) => index % 5 === 0)) {
      const { total, draw } = passwordCounter(rules)(4);
      if (total === 0n) continue;
      const count = Number(total);
      const seen = new Map<string, number>();
      for (let time = 0; time < count * 40; time += 1) {
        const key = draw(cryptoRng).join(";");
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
      expect(seen.size).toBe(count);
      const chiSquare = [...seen.values()].reduce((sum, times) => sum + (times - 40) ** 2 / 40, 0);
      // Seven standard deviations above the mean: a fair draw fails this about once in a trillion runs.
      expect(chiSquare).toBeLessThan(count + 7 * Math.sqrt(2 * count));
    }
  });

  it("stays exact and quick for the longest password with every rule", () => {
    const rules: CountedRules = { sets: [26, 26, 10, 32].map((size) => ({ size, min: 3, first: size === 26 })), distinct: false, run: 2 };
    const started = performance.now();
    const { total, draw } = passwordCounter(rules)(128);
    const places = draw(cryptoRng);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(places).toHaveLength(128);
    expect(log2Of(total)).toBeGreaterThan(835);
    expect(log2Of(total)).toBeLessThan(128 * Math.log2(94));
  });

  it("shares large demands out instead of counting state by state", () => {
    const factorial = (n: number): bigint => (n < 2 ? 1n : BigInt(n) * factorial(n - 1));
    const sizes = [26, 10, 32];
    /** The formula from the textbook, for every way to divide the places. */
    const byFormula = (length: number, min: number): bigint => {
      let sum = 0n;
      for (let a = min; a <= length; a += 1)
        for (let b = min; a + b <= length; b += 1) {
          const c = length - a - b;
          if (c >= min) sum += (factorial(length) / (factorial(a) * factorial(b) * factorial(c))) * 26n ** BigInt(a) * 10n ** BigInt(b) * 32n ** BigInt(c);
        }
      return sum;
    };
    const demanding: CountedRules = { sets: sizes.map((size) => ({ size, min: 8, first: true })), distinct: false, run: 0 };
    for (const length of [23, 24, 25, 40, 128]) expect(passwordCounter(demanding)(length).total).toBe(byFormula(length, 8));

    const absurd: CountedRules = { sets: [26, 26, 10, 23].map((size) => ({ size, min: 20, first: true })), distinct: false, run: 0 };
    const started = performance.now();
    const places = passwordCounter(absurd)(128).draw(cryptoRng);
    expect(performance.now() - started).toBeLessThan(1500);
    for (const set of [0, 1, 2, 3]) expect(places.filter((place) => place[0] === set).length).toBeGreaterThanOrEqual(20);
    expect(isTangled(absurd, 128)).toBe(false);
    expect(isTangled({ ...absurd, run: 2 }, 128)).toBe(true);
  });

  it("says 0 when the rules cannot be kept", () => {
    expect(passwordCounter({ sets: [{ size: 2, min: 3, first: true }], distinct: true, run: 0 })(3).total).toBe(0n);
    expect(passwordCounter({ sets: [{ size: 5, min: 4, first: true }], distinct: false, run: 0 })(3).total).toBe(0n);
  });
});

describe("the logarithm of large counts", () => {
  it("is exact for small numbers and close for huge ones", () => {
    expect(log2Of(1n)).toBe(0);
    expect(log2Of(720n)).toBeCloseTo(Math.log2(720), 12);
    expect(log2Of(2n ** 1000n)).toBeCloseTo(1000, 9);
    expect(log2Of(94n ** 128n)).toBeCloseTo(128 * Math.log2(94), 9);
  });
});
