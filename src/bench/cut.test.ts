import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, MODES, SECRET_KINDS, type Settings } from "@/engine/settings";
import { textOf } from "@/engine/plan";
import { cutFor, cutFromDice, cutPair, isFinished, nameOf, rollsNeeded } from "./cut";

const dice: Settings = { ...DEFAULT_SETTINGS, mode: "passphrase", dice: true, passphrase: { ...DEFAULT_SETTINGS.passphrase, words: 3, separator: " ", capitalisation: "lower", addNumber: true, addSymbol: true } };

describe("a key from real dice", () => {
  it("looks up a word for every five rolls and waits for the rest", () => {
    const half = cutFromDice(dice, [1, 1, 1, 1, 1, 6, 6]);
    expect(half.text).toBe("abacus");
    expect(half.bits).toBeCloseTo(12.925, 3);
    expect(isFinished({ settings: dice, cut: half })).toBe(false);
  });

  it("is finished with the last roll, without anything the browser would have to choose", () => {
    const rolls = [1, 1, 1, 1, 1, 6, 6, 6, 6, 6, 1, 1, 1, 1, 2];
    expect(rollsNeeded(dice)).toBe(rolls.length);
    const cut = cutFromDice(dice, rolls);
    expect(cut.text).toBe("abacus zoom abdomen");
    expect(isFinished({ settings: dice, cut })).toBe(true);
    expect(cutFor(dice, cut).text).toBe(cut.text);
  });

  it("ignores rolls beyond the last word", () => {
    expect(cutFromDice(dice, Array(40).fill(1)).rolls).toHaveLength(15);
  });
});

describe("a key from the browser", () => {
  it("has the same text in one piece and in parts, for every kind that is made at once", async () => {
    const all: Settings[] = [
      ...MODES.map((mode): Settings => ({ ...DEFAULT_SETTINGS, mode })),
      ...SECRET_KINDS.map((kind): Settings => ({ ...DEFAULT_SETTINGS, mode: "secret", secret: { ...DEFAULT_SETTINGS.secret, kind } })),
    ];
    for (const settings of all) {
      const cut = cutFor(settings);
      expect(nameOf(settings)).not.toBe("");
      if (cut.waiting) {
        expect(isFinished({ settings, cut })).toBe(false);
        const made = await cutPair(settings);
        expect(made.pair === null).toBe(made.refused);
      } else {
        expect(isFinished({ settings, cut })).toBe(true);
        expect(textOf(cut.pieces)).toBe(cut.text);
        expect(cut.bits).toBeGreaterThan(10);
      }
    }
  });

  it("stays a blank when nothing fits the settings", () => {
    const settings: Settings = { ...DEFAULT_SETTINGS, mode: "pattern", pattern: { mask: "---" } };
    const cut = cutFor(settings);
    expect(cut.text).toBe("");
    expect(isFinished({ settings, cut })).toBe(false);
  });
});
