import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from "@/engine/settings";
import { forgetSettings, loadSettings, saveSettings, settingsAreSaved } from "./remembered";

const CLASSIC = "keysmith:settings:v1";
const drawer = new Map<string, string>();
const place = {
  getItem: (name: string) => drawer.get(name) ?? null,
  setItem: (name: string, value: string) => void drawer.set(name, value),
  removeItem: (name: string) => void drawer.delete(name),
};

/** What the classic design writes: only the fields it knows, in its own order. */
function saveThere(patch: Partial<Settings>): string {
  const { mode, password, passphrase, pin, pronounceable, clipboardClearSeconds, reveal, bulkCount } = { ...DEFAULT_SETTINGS, ...patch };
  const text = JSON.stringify({ bulkCount, reveal, clipboardClearSeconds, pronounceable, pin, passphrase, password: { ...password, site: undefined }, mode });
  drawer.set(CLASSIC, text);
  return text;
}
const pin = (length: number): Partial<Settings> => ({ mode: "pin", pin: { length, avoidObvious: true } });

describe("settings of two designs in one browser", () => {
  beforeEach(() => {
    drawer.clear();
    vi.stubGlobal("window", { localStorage: place });
    vi.stubGlobal("localStorage", place);
  });

  it("begins with what the classic design has saved, and leaves it as it is", () => {
    const there = saveThere(pin(9));
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, ...pin(9) });
    saveSettings({ ...DEFAULT_SETTINGS, ...pin(11) });
    expect(loadSettings().pin.length).toBe(11);
    expect(drawer.get(CLASSIC)).toBe(there);
  });

  it("follows a later change over there, and keeps what only this design knows", () => {
    saveThere(pin(9));
    const here: Settings = { ...DEFAULT_SETTINGS, mode: "pattern", pattern: { mask: "AAA-999" }, secret: { ...DEFAULT_SETTINGS.secret, comment: "teapot" } };
    saveSettings(here);
    expect(loadSettings()).toEqual(here);
    saveThere(pin(7));
    expect(loadSettings()).toEqual({ ...here, ...pin(7) });
    // The next change here is the last word again.
    saveSettings({ ...loadSettings(), pin: { length: 5, avoidObvious: true } });
    expect(loadSettings().pin.length).toBe(5);
  });

  it("does not take the same settings for news when they are only written anew", () => {
    saveThere(pin(9));
    saveSettings({ ...DEFAULT_SETTINGS, ...pin(11) });
    // The same choices with their fields in another order.
    drawer.set(CLASSIC, JSON.stringify(sanitizeSettings(JSON.parse(drawer.get(CLASSIC) ?? ""))));
    expect(loadSettings().pin.length).toBe(11);
  });

  it("lets the rules of a website go when the password was changed over there", () => {
    const site = { min: 12, max: 30, need: { lower: 0, upper: 0, digits: 1, symbols: 0 }, start: "any" as const, run: 0, avoid: "" };
    saveSettings({ ...DEFAULT_SETTINGS, password: { ...DEFAULT_SETTINGS.password, site } });
    saveThere(pin(9));
    expect(loadSettings().password.site).toEqual(site);
    saveThere({ password: { ...DEFAULT_SETTINGS.password, length: 8 } });
    expect(loadSettings().password).toMatchObject({ length: 8, site: null });
  });

  it("reads what this design wrote while it was the only one", () => {
    const own: Settings = { ...DEFAULT_SETTINGS, mode: "secret", secret: { ...DEFAULT_SETTINGS.secret, kind: "ssh", comment: "teapot-server" } };
    drawer.set(CLASSIC, JSON.stringify(own));
    expect(loadSettings()).toEqual(own);
  });

  it("never writes down a password that was pasted into the field for symbols", () => {
    saveSettings({ ...DEFAULT_SETTINGS, password: { ...DEFAULT_SETTINGS.password, symbolSet: "meinPasswort77!" } });
    expect([...drawer.values()].join()).not.toContain("Passwort");
    expect(loadSettings().password.symbolSet).toBe("!");
  });

  it("forgets both when asked to, and minds no browser that keeps nothing", () => {
    saveThere(pin(9));
    saveSettings(DEFAULT_SETTINGS);
    expect(settingsAreSaved()).toBe(true);
    forgetSettings();
    expect(settingsAreSaved()).toBe(false);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    const refuses = () => {
      throw new Error("no storage");
    };
    vi.stubGlobal("window", { localStorage: { getItem: refuses, setItem: refuses, removeItem: refuses } });
    expect(saveSettings(DEFAULT_SETTINGS)).toBe(false);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(settingsAreSaved()).toBe(false);
  });
});
