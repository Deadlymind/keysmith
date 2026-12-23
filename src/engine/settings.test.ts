import { describe, expect, it } from "vitest";
import { spreadsheetChanges, toCsv, toTxt } from "./export";
import { ALL_SYMBOLS, DEFAULT_SYMBOLS, SAFE_SYMBOLS } from "./password";
import { follow, readRules } from "./rules";
import { DEFAULT_SETTINGS, MODES, pairKindOf, planFor, sanitizeSettings, SECRET_KINDS, type Settings } from "./settings";

describe("settings", () => {
  it("falls back to defaults for anything unusable", () => {
    for (const junk of [null, undefined, 42, "x", [], { mode: "nope", password: "oops" }]) {
      expect(sanitizeSettings(junk)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it("clamps numbers and keeps valid values", () => {
    const cleaned = sanitizeSettings({
      mode: "pin",
      password: { length: 5000, lower: false, symbolSet: "#".repeat(500) },
      passphrase: { words: 1, separator: "<script>", capitalisation: "title" },
      pin: { length: 3.6 },
      bulkCount: 100000,
      clipboardClearSeconds: 7,
    });
    expect(cleaned.mode).toBe("pin");
    expect(cleaned.password.length).toBe(128);
    expect(cleaned.password.lower).toBe(false);
    expect(cleaned.password.symbolSet).toBe("#");
    expect(cleaned.passphrase).toMatchObject({ words: 3, separator: "-", capitalisation: "title" });
    expect(cleaned.pin.length).toBe(4);
    expect(cleaned.bulkCount).toBe(500);
    expect(cleaned.clipboardClearSeconds).toBe(DEFAULT_SETTINGS.clipboardClearSeconds);
  });

  it("only ever contains choices, never a generated or checked password", () => {
    const cleaned = sanitizeSettings({ ...DEFAULT_SETTINGS, lastPassword: "hunter2", history: ["a", "b"], checked: "secret" });
    expect(Object.keys(cleaned).sort()).toEqual(["bulkCount", "clipboardClearSeconds", "dice", "mode", "passphrase", "password", "pattern", "pin", "pronounceable", "reveal", "secret"]);
    expect(JSON.stringify(cleaned)).not.toContain("hunter2");
  });

  it("lets nothing but symbols into the set of symbols", () => {
    const set = (symbolSet: string) => sanitizeSettings({ password: { symbolSet } }).password.symbolSet;
    // A password in the wrong field. Its letters and digits have no use here and must not be written down.
    expect(set("meinPasswort77!")).toBe("!");
    expect(set("Tr0ub4dor&3 §§ ñ")).toBe("&§");
    for (const ready of [DEFAULT_SYMBOLS, SAFE_SYMBOLS, ALL_SYMBOLS]) expect(set(ready)).toBe(ready);
    const site = { min: 8, avoid: "hunter<", was: { before: { symbolSet: "hunter2!" }, followed: { symbolSet: "hunter2?" } } };
    expect(JSON.stringify(sanitizeSettings({ password: { site } }))).not.toContain("hunter");
  });

  it("keeps what earlier versions stored", () => {
    // Exactly what version 1 wrote, before site rules, patterns and secrets existed.
    const before = {
      mode: "passphrase",
      password: { length: 31, lower: true, upper: false, digits: true, symbols: true, symbolSet: "!@#", excludeLookalikes: true, requireEach: false, noRepeats: false },
      passphrase: { words: 8, separator: " ", capitalisation: "mixed", addNumber: true, addSymbol: false },
      pin: { length: 8, avoidObvious: false },
      pronounceable: { length: 20, capitalisation: "lower", addDigits: false, addSymbol: true },
      clipboardClearSeconds: 60,
      reveal: false,
      bulkCount: 25,
    };
    expect(sanitizeSettings(JSON.parse(JSON.stringify(before)))).toEqual({ ...DEFAULT_SETTINGS, ...before, password: { ...before.password, site: null } });
  });

  it("keeps the rules of a site, but not a broken version of them", () => {
    const { found } = readRules("8 to 16 characters, at least one digit, no spaces");
    if (!found) throw new Error("the rules were not understood");
    const password = follow(found, DEFAULT_SETTINGS.password);
    expect(sanitizeSettings(JSON.parse(JSON.stringify({ ...DEFAULT_SETTINGS, password }))).password).toEqual(password);
    const broken = sanitizeSettings({ password: { site: { min: 20, max: 3, need: "x", start: "digit", run: -4, avoid: "ab<>" } } });
    expect(broken.password.site).toEqual({ min: 20, max: 20, need: { lower: 0, upper: 0, digits: 0, symbols: 0 }, start: "any", run: 0, avoid: "<>" });
  });

  it("builds a plan for every mode", () => {
    for (const mode of MODES) expect(planFor({ ...DEFAULT_SETTINGS, mode })).toMatchObject({ ok: true });
    for (const kind of SECRET_KINDS) {
      const settings: Settings = { ...DEFAULT_SETTINGS, mode: "secret", secret: { ...DEFAULT_SETTINGS.secret, kind } };
      // Key pairs are made by the browser and have no plan.
      if (pairKindOf(settings)) expect(planFor(settings)).toBeNull();
      else expect(planFor(settings)).toMatchObject({ ok: true });
    }
  });
});

describe("bulk export", () => {
  it("knows what a spreadsheet would change when it opens the file", () => {
    for (const changed of ["=SUM(A1)", "+4917", "-abcdef", "@home", "007123", "123456789012", "12e4", "3E10", "12-34", "3/4", "1.5", "12:30", "01-02-2026", "12-2026", "50%"]) expect(spreadsheetChanges(changed), changed).toBe(true);
    for (const kept of ["482915", "x=1", "a-b-c", "tulip-anvil", "12e4x", "KFQP-3391", "1234-5678-9012", "Tr0ub4dor&3", "~#12"]) expect(spreadsheetChanges(kept), kept).toBe(false);
  });

  it("writes one password per line", () => {
    expect(toTxt(["a", "b"])).toBe("a\nb\n");
    expect(toTxt([])).toBe("");
  });

  it("quotes CSV fields that need it", () => {
    expect(toCsv(["plain", 'has"quote', "has,comma", " padded "])).toBe(
      'number,password\r\n1,plain\r\n2,"has""quote"\r\n3,"has,comma"\r\n4," padded "\r\n',
    );
  });
});
