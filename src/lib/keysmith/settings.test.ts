import { describe, expect, it } from "vitest";
import { toCsv, toTxt } from "./export";
import { DEFAULT_SETTINGS, planFor, sanitizeSettings } from "./settings";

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
    expect(cleaned.password.symbolSet).toHaveLength(128);
    expect(cleaned.passphrase).toMatchObject({ words: 3, separator: "-", capitalisation: "title" });
    expect(cleaned.pin.length).toBe(4);
    expect(cleaned.bulkCount).toBe(500);
    expect(cleaned.clipboardClearSeconds).toBe(DEFAULT_SETTINGS.clipboardClearSeconds);
  });

  it("only ever contains choices, never a generated or checked password", () => {
    const cleaned = sanitizeSettings({ ...DEFAULT_SETTINGS, lastPassword: "hunter2", history: ["a", "b"], checked: "secret" });
    expect(Object.keys(cleaned).sort()).toEqual(["bulkCount", "clipboardClearSeconds", "mode", "passphrase", "password", "pin", "pronounceable", "reveal"]);
    expect(JSON.stringify(cleaned)).not.toContain("hunter2");
  });

  it("builds a plan for every mode", () => {
    for (const mode of ["password", "passphrase", "pin", "pronounceable"] as const) {
      expect(planFor({ ...DEFAULT_SETTINGS, mode })).toMatchObject({ ok: true });
    }
  });
});

describe("bulk export", () => {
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
