import { describe, expect, it } from "vitest";
import { effWords, EFF_WORD_COUNT } from "./eff-wordlist";
import {
  ALL_SYMBOLS,
  CONSONANTS,
  DEFAULT_SYMBOLS,
  EXTRA_SYMBOLS,
  LOOKALIKES,
  VOWELS,
  generateMany,
  isObviousPin,
  parseSymbolSet,
  passwordCharSets,
  passwordEntropyBits,
  planPassphrase,
  planPassword,
  planPin,
  planPronounceable,
  type PasswordOptions,
  type Plan,
  type ReadyPlan,
} from "./generate";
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
};

function ready(plan: Plan): ReadyPlan {
  if (!plan.ok) throw new Error(`expected a usable plan, got: ${plan.error}`);
  return plan;
}

function sample(plan: Plan, count: number): string[] {
  return generateMany(ready(plan), count, cryptoRng);
}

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
    expect(2 ** plan.bits).toBeCloseTo(720, 6);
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
            const bits = passwordEntropyBits(sets.map((s) => s.length), length, requireEach, noRepeats);
            if (count === 0) expect(bits).toBe(-Infinity);
            else expect(bits).toBeCloseTo(Math.log2(count), 9);
          }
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

describe("EFF word list", () => {
  it("is the complete large list", () => {
    const words = effWords();
    expect(words).toHaveLength(EFF_WORD_COUNT);
    expect(words).toHaveLength(6 ** 5);
    expect(new Set(words).size).toBe(7776);
    expect(words[0]).toBe("abacus");
    expect(words[7775]).toBe("zoom");
    expect(words.every((w) => /^[a-z]+(-[a-z]+)?$/.test(w))).toBe(true);
  });
});

describe("passphrases", () => {
  const options = { words: 6, separator: "-", capitalisation: "lower", addNumber: false, addSymbol: false } as const;
  const list = new Set(effWords());

  it("joins the requested number of list words", () => {
    for (const count of [3, 6, 12]) {
      for (const phrase of sample(planPassphrase({ ...options, words: count, separator: " " }), 100)) {
        const parts = phrase.split(" ");
        expect(parts).toHaveLength(count);
        for (const word of parts) expect(list.has(word)).toBe(true);
      }
    }
  });

  it("applies separators and capitalisation", () => {
    for (const phrase of sample(planPassphrase({ ...options, separator: ".", capitalisation: "title" }), 100)) {
      for (const word of phrase.split(".")) {
        expect(word[0]).toBe(word[0].toUpperCase());
        expect(list.has(word.toLowerCase())).toBe(true);
      }
    }
    for (const phrase of sample(planPassphrase({ ...options, separator: "", capitalisation: "upper" }), 20)) {
      expect(phrase).toBe(phrase.toUpperCase());
    }
    const mixed = sample(planPassphrase({ ...options, separator: " ", capitalisation: "mixed" }), 200).flatMap((p) => p.split(" "));
    expect(mixed.some((w) => /^[A-Z]/.test(w))).toBe(true);
    expect(mixed.some((w) => /^[a-z]/.test(w))).toBe(true);
  });

  it("adds exactly one digit and one symbol when asked to", () => {
    for (const phrase of sample(planPassphrase({ ...options, separator: " ", addNumber: true, addSymbol: true }), 300)) {
      expect(phrase.match(/[0-9]/g)).toHaveLength(1);
      expect([...phrase].filter((c) => EXTRA_SYMBOLS.includes(c))).toHaveLength(1);
      expect(phrase.split(" ")).toHaveLength(6);
    }
  });

  it("reports the entropy of the choices made", () => {
    expect(ready(planPassphrase(options)).bits).toBeCloseTo(6 * Math.log2(7776), 9);
    expect(ready(planPassphrase({ ...options, capitalisation: "mixed" })).bits).toBeCloseTo(6 * Math.log2(7776) + 6, 9);
    expect(ready(planPassphrase({ ...options, addNumber: true, addSymbol: true })).bits).toBeCloseTo(
      6 * Math.log2(7776) + Math.log2(60) + Math.log2(EXTRA_SYMBOLS.length * 6),
      9,
    );
  });
});

describe("PINs", () => {
  it("contains digits only", () => {
    for (const length of [3, 4, 6, 32]) {
      for (const pin of sample(planPin({ length, avoidObvious: false }), 100)) expect(pin).toMatch(new RegExp(`^[0-9]{${length}}$`));
    }
  });

  it("recognises obvious PINs", () => {
    for (const pin of ["0000", "111111", "1234", "4321", "7890", "2109", "89012", "0987"]) expect(isObviousPin(pin)).toBe(true);
    for (const pin of ["1235", "1122", "1212", "2580", "9080"]) expect(isObviousPin(pin)).toBe(false);
  });

  it("skips exactly thirty PINs at each length", () => {
    for (const length of [3, 4, 5]) {
      let obvious = 0;
      for (let i = 0; i < 10 ** length; i += 1) if (isObviousPin(String(i).padStart(length, "0"))) obvious += 1;
      expect(obvious).toBe(30);
      expect(2 ** ready(planPin({ length, avoidObvious: true })).bits).toBeCloseTo(10 ** length - 30, 6);
    }
  });

  it("never returns an obvious PIN when they are excluded", () => {
    for (const pin of sample(planPin({ length: 3, avoidObvious: true }), 5000)) expect(isObviousPin(pin)).toBe(false);
  });
});

describe("pronounceable passwords", () => {
  const options = { length: 12, capitalisation: "lower", addDigits: false, addSymbol: false } as const;
  const c = `[${CONSONANTS}]`;
  const v = `[${VOWELS}]`;

  it("alternates consonants and vowels", () => {
    for (const length of [6, 7, 12, 64]) {
      for (const word of sample(planPronounceable({ ...options, length }), 100)) {
        expect(word).toHaveLength(length);
        expect(word).toMatch(new RegExp(`^(${c}${v})*${c}?$`));
      }
    }
  });

  it("fits digits and a symbol inside the requested length", () => {
    for (const word of sample(planPronounceable({ ...options, capitalisation: "first", addDigits: true, addSymbol: true }), 200)) {
      expect(word).toHaveLength(12);
      expect(word).toMatch(new RegExp(`^[${CONSONANTS.toUpperCase()}]${v}(${c}${v})*${c}?[0-9]{2}[!@#$%&*?]$`));
    }
  });

  it("reports the entropy of the choices made", () => {
    expect(ready(planPronounceable(options)).bits).toBeCloseTo(6 * Math.log2(18) + 6 * Math.log2(5), 9);
    expect(ready(planPronounceable({ ...options, length: 9, capitalisation: "mixed", addDigits: true })).bits).toBeCloseTo(
      4 * Math.log2(18) + 3 * Math.log2(5) + 7 + Math.log2(100),
      9,
    );
  });
});

describe("bulk generation", () => {
  it("produces the requested number of different passwords", () => {
    const passwords = sample(planPassword({ ...base, length: 20 }), 500);
    expect(passwords).toHaveLength(500);
    expect(new Set(passwords).size).toBe(500);
  });
});
