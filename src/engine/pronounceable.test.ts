import { describe, expect, it } from "vitest";
import { CONSONANTS, planPronounceable, VOWELS } from "./pronounceable";
import { ready, sample } from "./plan.testing";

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
