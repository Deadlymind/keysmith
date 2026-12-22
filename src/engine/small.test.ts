import { describe, expect, it } from "vitest";
import { ALL_SYMBOLS, DIGITS, LOWERCASE, UPPERCASE } from "./password";
import { kindOf, spell } from "./spelling";
import { wifiProblem, wifiText } from "./wifi";

describe("reading aloud", () => {
  it("has a different name for every character", () => {
    const all = [...LOWERCASE, ...UPPERCASE, ...DIGITS, ...ALL_SYMBOLS, " "];
    expect(new Set(all.map(spell)).size).toBe(all.length);
    for (const character of [...ALL_SYMBOLS, " "]) expect(spell(character)).not.toBe(character);
  });

  it("tells O from zero and small from capital", () => {
    expect(["O", "o", "0", "l", "I", "1"].map(spell)).toEqual(["capital Oscar", "Oscar", "zero", "Lima", "capital India", "one"]);
    expect(["a", "7", "#"].map(kindOf)).toEqual(["letter", "digit", "symbol"]);
  });
});

describe("Wi-Fi cards", () => {
  it("escapes the signs with a meaning", () => {
    expect(wifiText({ name: "Attic", password: "tea-at-five", hidden: false })).toBe("WIFI:T:WPA;S:Attic;P:tea-at-five;;");
    expect(wifiText({ name: 'Mum; "Dad"', password: "a\\b:c,d;e", hidden: true })).toBe('WIFI:T:WPA;S:Mum\\; \\"Dad\\";P:a\\\\b\\:c\\,d\\;e;H:true;;');
  });

  it("knows what routers refuse", () => {
    const password = "long enough";
    expect(wifiProblem({ name: "", password, hidden: false })).toBe("no name");
    expect(wifiProblem({ name: "ü".repeat(17), password, hidden: false })).toBe("long name");
    expect(wifiProblem({ name: "Attic", password: "short", hidden: false })).toBe("short password");
    expect(wifiProblem({ name: "Attic", password: "x".repeat(64), hidden: false })).toBe("long password");
    expect(wifiProblem({ name: "Attic", password: "pässword1", hidden: false })).toBe("foreign characters");
    expect(wifiProblem({ name: "Attic", password, hidden: false })).toBeUndefined();
  });
});
