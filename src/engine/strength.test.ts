import { describe, expect, it } from "vitest";
import { SCENARIOS, crackEstimates, formatBits, formatDuration, log10SecondsToCrack, rateBits } from "./strength";

describe("ratings", () => {
  it("rises with entropy", () => {
    expect(rateBits(0).id).toBe("very-weak");
    expect(rateBits(13.3).id).toBe("very-weak");
    expect(rateBits(30).id).toBe("weak");
    expect(rateBits(55).id).toBe("fair");
    expect(rateBits(77.5).id).toBe("strong");
    expect(rateBits(100).id).toBe("excellent");
    expect(rateBits(900).id).toBe("excellent");
    expect(rateBits(Number.NaN).id).toBe("very-weak");
  });
});

describe("crack times", () => {
  it("is half the search space divided by the guessing rate", () => {
    // 2^40 possibilities at 10,000 guesses a second: 2^39 / 1e4 seconds, about 1.74 years.
    const seconds = 10 ** log10SecondsToCrack(40, 1e4);
    expect(seconds).toBeCloseTo(2 ** 39 / 1e4, 0);
    expect(formatDuration(log10SecondsToCrack(40, 1e4))).toBe("1.7 years");
  });

  it("states three attacker models, slowest to fastest", () => {
    expect(SCENARIOS.map((s) => s.id)).toEqual(["online", "offline-slow", "offline-fast"]);
    const estimates = crackEstimates(60);
    expect(estimates[0].log10Seconds).toBeGreaterThan(estimates[1].log10Seconds);
    expect(estimates[1].log10Seconds).toBeGreaterThan(estimates[2].log10Seconds);
  });

  it("formats durations in plain words", () => {
    expect(formatDuration(-3)).toBe("Less than a second");
    expect(formatDuration(Math.log10(30))).toBe("30 seconds");
    expect(formatDuration(Math.log10(90))).toBe("1.5 minutes");
    expect(formatDuration(Math.log10(7200))).toBe("2 hours");
    expect(formatDuration(Math.log10(86_400 * 3))).toBe("3 days");
    expect(formatDuration(Math.log10(31_557_600 * 250))).toBe("250 years");
    expect(formatDuration(Math.log10(31_557_600) + 3.5)).toBe("3.2 thousand years");
    expect(formatDuration(Math.log10(31_557_600) + 9)).toBe("1 billion years");
    expect(formatDuration(Math.log10(31_557_600) + 13.3)).toBe("20 trillion years");
    expect(formatDuration(Math.log10(31_557_600) + 250)).toBe("10^250 years");
  });

  it("copes with very long passwords without overflowing", () => {
    const text = crackEstimates(128 * Math.log2(200))[2].text;
    expect(text).toMatch(/^10\^\d+ years$/);
  });

  it("formats bits", () => {
    expect(formatBits(77.548)).toBe("77.5");
    expect(formatBits(131.09)).toBe("131");
    expect(formatBits(-Infinity)).toBe("0");
  });
});
