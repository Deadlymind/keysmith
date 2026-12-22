import { describe, expect, it } from "vitest";
import { ALL_SYMBOLS, DEFAULT_SYMBOLS, LOOKALIKES, parseSymbolSet, passwordCharSets, planPassword, type PasswordOptions, type SiteRules } from "./password";
import { generateMany } from "./plan";
import { ready, sample } from "./plan.testing";
import { cryptoRng } from "./random";

const base: PasswordOptions = {
  length: 16,
  lower: true,
  upper: true,
  digits: true,
  symbols: true,
  symbolSet: DEFAULT_SYMBOLS,
  excludeLookalikes: false,
  requireEach: false,
  noRepeats: false,
  site: null,
};

describe("random passwords", () => {
  it("has the requested length and only uses the selected sets", () => {
    for (const length of [4, 5, 17, 64, 128]) {
      for (const password of sample(planPassword({ ...base, length }), 50)) {
        expect(password).toHaveLength(length);
        expect(password).toMatch(/^[a-zA-Z0-9!@#$%^&*()\-_=+[\]{};:,.?]+$/);
      }
    }
    for (const password of sample(planPassword({ ...base, upper: false, symbols: false }), 200)) {
      expect(password).toMatch(/^[a-z0-9]{16}$/);
    }
  });

  it("includes at least one character of each selected set when asked to", () => {
    // Length 4 with four sets is the tightest case: exactly one of each.
    for (const length of [4, 5, 8, 20]) {
      for (const password of sample(planPassword({ ...base, length, requireEach: true }), 1500)) {
        expect(password).toMatch(/[a-z]/);
        expect(password).toMatch(/[A-Z]/);
        expect(password).toMatch(/[0-9]/);
        expect(password).toMatch(/[^a-zA-Z0-9]/);
      }
    }
    for (const password of sample(planPassword({ ...base, length: 4, symbols: false, requireEach: true }), 1500)) {
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toMatch(/^[a-zA-Z0-9]{4}$/);
    }
  });

  it("without the rule, short passwords do sometimes miss a set", () => {
    const missing = sample(planPassword({ ...base, length: 4 }), 400).filter((p) => !/[0-9]/.test(p));
    expect(missing.length).toBeGreaterThan(0);
  });

  it("honours no repeated characters, alone and together with the other rules", () => {
    for (const password of sample(planPassword({ ...base, length: 40, noRepeats: true }), 300)) {
      expect(new Set(password).size).toBe(40);
    }
    const all = { ...base, length: 12, noRepeats: true, requireEach: true, excludeLookalikes: true };
    for (const password of sample(planPassword(all), 500)) {
      expect(new Set(password).size).toBe(12);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toMatch(/[^a-zA-Z0-9]/);
      for (const ch of LOOKALIKES) expect(password).not.toContain(ch);
    }
  });

  it("can use every available character exactly once", () => {
    const options = { ...base, lower: false, upper: false, symbols: false, length: 10, noRepeats: true };
    for (const password of sample(planPassword(options), 50)) {
      expect([...password].sort().join("")).toBe("0123456789");
    }
  });

  it("excludes look-alike characters", () => {
    const sets = passwordCharSets({ ...base, symbolSet: ALL_SYMBOLS, excludeLookalikes: true });
    const pool = sets.flatMap((s) => s.chars).join("");
    for (const ch of LOOKALIKES) expect(pool).not.toContain(ch);
    expect(pool).toHaveLength(26 + 26 + 10 + 32 - LOOKALIKES.length);
    for (const password of sample(planPassword({ ...base, length: 64, symbolSet: ALL_SYMBOLS, excludeLookalikes: true }), 100)) {
      expect(password).not.toMatch(/[0Oo1lI|]/);
    }
  });

  it("uses a custom symbol set", () => {
    expect(parseSymbolSet("!!?? a1B\t#\n")).toEqual(["!", "?", "#"]);
    expect(parseSymbolSet("abc 123")).toEqual([]);
    const options = { ...base, lower: false, upper: false, digits: false, symbolSet: "+-+ x9" };
    for (const password of sample(planPassword(options), 100)) expect(password).toMatch(/^[+-]{16}$/);
  });

  it("explains settings that cannot work", () => {
    expect(planPassword({ ...base, lower: false, upper: false, digits: false, symbols: false })).toMatchObject({ ok: false });
    expect(planPassword({ ...base, symbolSet: "abc" })).toMatchObject({ ok: false, error: expect.stringContaining("symbol set is empty") });
    expect(planPassword({ ...base, symbolSet: "|", excludeLookalikes: true })).toMatchObject({ ok: false });
    const tooLong = planPassword({ ...base, lower: false, upper: false, symbols: false, length: 11, noRepeats: true });
    expect(tooLong).toMatchObject({ ok: false, error: expect.stringContaining("Only 10 different characters") });
  });

  it("does not favour any password when a rule applies", () => {
    // Digits plus two symbols, three characters, at least one of each: 12^3 - 10^3 - 2^3 = 720 passwords.
    const plan = ready(planPassword({ ...base, lower: false, upper: false, symbolSet: "!?", length: 3, requireEach: true }));
    expect(plan.count).toBe(720n);
    const draws = 72_000;
    const counts = new Map<string, number>();
    for (const password of generateMany(plan, draws, cryptoRng)) counts.set(password, (counts.get(password) ?? 0) + 1);
    expect(counts.size).toBe(720);
    const expected = draws / 720;
    let chiSquare = 0;
    for (const count of counts.values()) chiSquare += (count - expected) ** 2 / expected;
    // 719 degrees of freedom: mean 719, standard deviation about 38. Putting one character of each
    // set in place first and shuffling would land in the thousands.
    expect(chiSquare).toBeLessThan(960);
  });
});

/**
 * The entropy with the rules "one of each set" and "no repeats", worked out by inclusion and
 * exclusion: a wholly different way than the counting in count.ts, so it can check it.
 */
function bitsByExclusion(sizes: number[], length: number, requireEach: boolean, noRepeats: boolean): number {
  const pool = sizes.reduce((sum, size) => sum + size, 0);
  /** Passwords of this length from n characters, relative to pool^length so that nothing overflows. */
  const share = (n: number) => {
    let value = 1;
    for (let i = 0; i < length; i += 1) value *= Math.max(0, noRepeats ? n - i : n) / pool;
    return value;
  };
  let sum = 0;
  for (let mask = 0; mask < (requireEach ? 2 ** sizes.length : 1); mask += 1) {
    const missing = sizes.filter((_, i) => (mask >> i) & 1);
    sum += (missing.length % 2 ? -1 : 1) * share(pool - missing.reduce((a, b) => a + b, 0));
  }
  return sum <= 1e-15 ? -Infinity : Math.log2(sum) + length * Math.log2(pool);
}

describe("password entropy", () => {
  /** Counts the valid passwords by trying every string. */
  function countByBruteForce(sets: string[], length: number, requireEach: boolean, noRepeats: boolean): number {
    const pool = sets.join("");
    let count = 0;
    const walk = (prefix: string) => {
      if (prefix.length === length) {
        if (noRepeats && new Set(prefix).size !== length) return;
        if (requireEach && !sets.every((set) => [...prefix].some((c) => set.includes(c)))) return;
        count += 1;
        return;
      }
      for (const ch of pool) walk(prefix + ch);
    };
    walk("");
    return count;
  }

  it("matches an exhaustive count for every combination of rules", () => {
    const cases = [["ab", "A", "12"], ["abc", "XY"], ["a", "B", "1", "!"], ["abcd"]];
    for (const sets of cases) {
      for (const length of [1, 2, 3, 4, 5]) {
        for (const requireEach of [false, true]) {
          for (const noRepeats of [false, true]) {
            const count = countByBruteForce(sets, length, requireEach, noRepeats);
            const bits = bitsByExclusion(
              sets.map((s) => s.length),
              length,
              requireEach,
              noRepeats,
            );
            if (count === 0) expect(bits).toBe(-Infinity);
            else expect(bits).toBeCloseTo(Math.log2(count), 9);
          }
        }
      }
    }
  });

  it("agrees with inclusion and exclusion for real settings", () => {
    for (const length of [4, 8, 12, 20, 40, 62]) {
      for (const requireEach of [false, true]) {
        for (const noRepeats of [false, true]) {
          const options = { ...base, length, requireEach, noRepeats };
          const sizes = passwordCharSets(options).map((set) => set.chars.length);
          expect(ready(planPassword(options)).bits).toBeCloseTo(bitsByExclusion(sizes, length, requireEach, noRepeats), 6);
        }
      }
    }
  });

  it("is length times log2(pool) without rules", () => {
    expect(ready(planPassword({ ...base, symbolSet: ALL_SYMBOLS })).bits).toBeCloseTo(16 * Math.log2(94), 9);
    expect(ready(planPassword({ ...base, length: 128, symbolSet: ALL_SYMBOLS })).bits).toBeCloseTo(128 * Math.log2(94), 6);
  });

  it("drops slightly when rules remove combinations", () => {
    const free = ready(planPassword({ ...base, length: 8 })).bits;
    const each = ready(planPassword({ ...base, length: 8, requireEach: true })).bits;
    const distinct = ready(planPassword({ ...base, length: 8, noRepeats: true })).bits;
    expect(each).toBeLessThan(free);
    expect(distinct).toBeLessThan(free);
    expect(free - each).toBeLessThan(2);
  });
});

describe("bulk generation", () => {
  it("produces the requested number of different passwords", () => {
    const passwords = sample(planPassword({ ...base, length: 20 }), 500);
    expect(passwords).toHaveLength(500);
    expect(new Set(passwords).size).toBe(500);
  });
});

describe("site rules", () => {
  const anything: SiteRules = { min: 1, max: 9999, need: { lower: 0, upper: 0, digits: 0, symbols: 0 }, start: "any", run: 0, avoid: "" };
  const longestRun = (text: string) => Math.max(...(text.match(/(.)\1*/gsu) ?? []).map((run) => run.length));

  it("keeps minimum counts, the first letter, runs and forbidden characters", () => {
    const site: SiteRules = { ...anything, need: { lower: 0, upper: 2, digits: 3, symbols: 2 }, start: "letter", run: 1, avoid: "<>&!" };
    for (const length of [8, 12, 30]) {
      for (const password of sample(planPassword({ ...base, length, symbolSet: ALL_SYMBOLS, site }), 400)) {
        expect(password).toHaveLength(length);
        expect(password).toMatch(/^[a-zA-Z]/);
        expect(password.match(/[A-Z]/g)?.length).toBeGreaterThanOrEqual(2);
        expect(password.match(/[0-9]/g)?.length).toBeGreaterThanOrEqual(3);
        expect(password.match(/[^a-zA-Z0-9]/g)?.length).toBeGreaterThanOrEqual(2);
        expect(password).not.toMatch(/[<>&!]/);
        expect(longestRun(password)).toBe(1);
      }
    }
  });

  it("allows two equal characters in a row but not three", () => {
    const options = { ...base, lower: false, upper: false, symbols: false, length: 12, site: { ...anything, run: 2 } };
    const runs = sample(planPassword(options), 600).map(longestRun);
    expect(Math.max(...runs)).toBe(2);
    expect(runs.filter((run) => run === 2).length).toBeGreaterThan(200);
  });

  it("starts with a capital letter when the site wants one", () => {
    for (const password of sample(planPassword({ ...base, length: 8, noRepeats: true, site: { ...anything, start: "upper" } }), 300)) expect(password).toMatch(/^[A-Z]/);
  });

  it("does not favour any password under these rules either", () => {
    // Four digits and small letters from a tiny pool, counted by hand below.
    const options = { ...base, upper: false, lower: false, symbolSet: "!?", length: 3, site: { ...anything, need: { ...anything.need, symbols: 1 }, run: 1 } };
    const plan = ready(planPassword(options));
    const pool = "0123456789!?";
    let count = 0;
    for (const a of pool) for (const b of pool) for (const c of pool) if (a !== b && b !== c && /[!?]/.test(a + b + c)) count += 1;
    expect(plan.count).toBe(BigInt(count));
    const draws = count * 100;
    const seen = new Map<string, number>();
    for (const password of generateMany(plan, draws, cryptoRng)) seen.set(password, (seen.get(password) ?? 0) + 1);
    expect(seen.size).toBe(count);
    const chiSquare = [...seen.values()].reduce((sum, times) => sum + (times - 100) ** 2 / 100, 0);
    expect(chiSquare).toBeLessThan(count + 7 * Math.sqrt(2 * count));
  });

  it("says why rules cannot be kept", () => {
    const error = (options: Partial<PasswordOptions>) => {
      const plan = planPassword({ ...base, ...options });
      return plan.ok ? "" : plan.error;
    };
    expect(error({ digits: false, site: { ...anything, need: { ...anything.need, digits: 1 } } })).toBe("The site asks for digits, but they are switched off.");
    expect(error({ lower: false, upper: false, site: { ...anything, start: "letter" } })).toContain("letter at the start");
    expect(error({ length: 5, site: { ...anything, need: { lower: 2, upper: 2, digits: 2, symbols: 0 } } })).toContain("No password of 5 characters");
    expect(error({ length: 128, site: { ...anything, min: 200 } })).toBe("The site wants at least 200 characters. Keysmith makes up to 128.");
    expect(error({ length: 4, site: { ...anything, max: 3 } })).toBe("The site accepts at most 3 characters. A password here has at least 4.");
    // Thirty of everything and no three in a row: told apart from what is merely demanding.
    expect(error({ length: 128, site: { ...anything, run: 2, need: { lower: 30, upper: 30, digits: 30, symbols: 30 } } })).toContain("So many rules at once");
    expect(error({ length: 128, site: { ...anything, need: { lower: 30, upper: 30, digits: 30, symbols: 30 } } })).toBe("");
  });
});
