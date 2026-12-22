import { describe, expect, it } from "vitest";
import { effWords, EFF_WORD_COUNT } from "./eff-wordlist";
import { EXTRA_SYMBOLS, planPassphrase, wordOfRolls, wordsOfRolls } from "./passphrase";
import { textOf } from "./plan";
import { ready, sample } from "./plan.testing";
import { cryptoRng } from "./random";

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

  it("has no word that begins another one, so phrases without a separator are unambiguous", () => {
    const words = effWords();
    const known = new Set(words);
    for (const word of words) for (let length = 1; length < word.length; length += 1) expect(known.has(word.slice(0, length))).toBe(false);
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

describe("pieces of a passphrase", () => {
  it("tells words and separators apart", () => {
    const pieces = ready(planPassphrase({ words: 4, separator: "-", capitalisation: "title", addNumber: true, addSymbol: false })).make(cryptoRng);
    expect(pieces.map((piece) => piece.kind)).toEqual(["word", "fixed", "word", "fixed", "word", "fixed", "word"]);
    expect(textOf(pieces).split("-")).toHaveLength(4);
  });
});

describe("paper dice", () => {
  it("finds the word of five rolls as in the printed list", () => {
    expect(wordOfRolls([1, 1, 1, 1, 1])).toBe("abacus");
    expect(wordOfRolls([6, 6, 6, 6, 6])).toBe("zoom");
    expect(wordOfRolls([1, 1, 1, 1, 2])).toBe(effWords()[1]);
    expect(wordOfRolls([2, 1, 1, 1, 1])).toBe(effWords()[1296]);
  });

  it("gives every word exactly one row of rolls", () => {
    const seen = new Set<string>();
    for (let index = 0; index < 7776; index += 1) seen.add(wordOfRolls([1296, 216, 36, 6, 1].map((value) => (Math.floor(index / value) % 6) + 1)));
    expect(seen.size).toBe(7776);
  });

  it("keeps the rolls of an unfinished word aside", () => {
    expect(wordsOfRolls([1, 1, 1, 1])).toEqual([]);
    expect(wordsOfRolls([1, 1, 1, 1, 1, 6, 6])).toEqual(["abacus"]);
    expect(() => wordOfRolls([1, 2, 3, 4, 7])).toThrow(RangeError);
  });
});
