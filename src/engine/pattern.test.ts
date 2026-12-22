import { describe, expect, it } from "vitest";
import { effWords } from "./eff-wordlist";
import { planPattern } from "./pattern";
import { ready, sample } from "./plan.testing";
import { cryptoRng } from "./random";

const plan = (mask: string) => planPattern({ mask });

describe("own patterns", () => {
  it("fills every sign with the right kind of character", () => {
    for (const text of sample(plan("Aa9!-*"), 300)) expect(text).toMatch(/^[A-Z][a-z][0-9][!@#$%^&*()\-_=+[\]{};:,.?]-[a-zA-Z0-9!@#$%^&*()\-_=+[\]{};:,.?]$/);
    for (const text of sample(plan("KS-[0-9A-F]{4}-[xyz]"), 300)) expect(text).toMatch(/^KS-[0-9A-F]{4}-[xyz]$/);
    const words = new Set(effWords());
    for (const text of sample(plan("w.W"), 200)) {
      const [first, second] = text.split(".");
      expect(words.has(first)).toBe(true);
      expect(second[0]).toBe(second[0].toUpperCase());
      expect(words.has(second.toLowerCase())).toBe(true);
    }
  });

  it("keeps signs behind a backslash as they are", () => {
    expect(ready(plan("\\A\\a\\9\\\\-9")).generate(cryptoRng)).toMatch(/^Aa9\\-[0-9]$/);
  });

  it("counts the choices exactly", () => {
    expect(ready(plan("A9")).count).toBe(260n);
    expect(ready(plan("[01]{8}")).count).toBe(256n);
    expect(ready(plan("w-w")).count).toBe(7776n ** 2n);
    // A sign that is listed twice is still one sign.
    expect(ready(plan("[aab]")).count).toBe(2n);
  });

  it("marks what is fixed, so that the key is not cut there", () => {
    expect(ready(plan("KS-99")).make(cryptoRng).map((piece) => piece.kind)).toEqual(["fixed", "free"]);
  });

  it("explains patterns that cannot work", () => {
    for (const mask of ["", "hello", "[a-", "[]", "{3}", "9{0}", "9{", "[z-b]", "9{100}9{100}"]) {
      const result = plan(mask);
      expect(result.ok, mask).toBe(false);
      if (!result.ok) expect(result.error.length).toBeGreaterThan(10);
    }
  });
});
