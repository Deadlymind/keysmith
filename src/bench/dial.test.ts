import { describe, expect, it } from "vitest";
import { readRules, siteRulesOf } from "@/engine/rules";
import { DEFAULT_SETTINGS, planFor, SECRET_KINDS, type Mode, type SecretKind, type Settings } from "@/engine/settings";
import { rateBits } from "@/engine/strength";
import { dialOf, marksOf, turned } from "./dial";

const of = (mode: Mode, kind: SecretKind = "token"): Settings => ({ ...DEFAULT_SETTINGS, mode, secret: { ...DEFAULT_SETTINGS.secret, kind } });
const turnable = [of("password"), of("passphrase"), of("pin"), of("pronounceable"), of("secret", "token"), of("secret", "bytes")];

describe("the length of a key", () => {
  it("can be turned from the shortest to the longest and no further", () => {
    for (const settings of turnable) {
      const dial = dialOf(settings);
      if (!dial) throw new Error(settings.mode);
      const { min, max } = dial.scale;
      expect(dialOf(turned(settings, max))?.value).toBe(max);
      expect(dialOf(turned(settings, max + 100))?.value).toBe(max);
      expect(dialOf(turned(settings, -3))?.value).toBe(min);
      expect(turned(settings, dial.value)).toEqual(settings);
    }
  });

  it("does not exist where the length is not a choice", () => {
    expect(dialOf(of("pattern"))).toBeNull();
    for (const kind of SECRET_KINDS.filter((one) => one !== "token" && one !== "bytes")) {
      expect(dialOf(of("secret", kind))).toBeNull();
      expect(turned(of("secret", kind), 12)).toEqual(of("secret", kind));
      expect(marksOf(of("secret", kind))).toEqual([]);
    }
  });

  it("stays inside what a site accepts", () => {
    const { found } = readRules("8 to 16 characters");
    if (!found) throw new Error("not understood");
    const settings: Settings = { ...DEFAULT_SETTINGS, password: { ...DEFAULT_SETTINGS.password, length: 16, site: siteRulesOf(found) } };
    expect(dialOf(settings)?.allowed).toEqual({ min: 8, max: 16 });
    expect(dialOf(turned(settings, 40))?.value).toBe(16);
    expect(dialOf(turned(settings, 4))?.value).toBe(8);
    // The ruler still shows the whole scale.
    expect(marksOf(settings).at(-1)?.label).toBe("Excellent");
  });
});

describe("the marks on the ruler", () => {
  it("stand exactly where the rating changes", () => {
    for (const settings of turnable) {
      const marks = marksOf(settings);
      expect(marks[0].count).toBe(dialOf(settings)?.scale.min);
      for (const { count, label } of marks) {
        const plan = planFor(turned(settings, count));
        const shorter = planFor(turned(settings, count - 1));
        expect(plan?.ok && rateBits(plan.bits).label).toBe(label);
        if (count !== marks[0].count) expect(shorter?.ok && rateBits(shorter.bits).label).not.toBe(label);
      }
    }
  });

  it("are the ones people should know", () => {
    expect(marksOf(of("passphrase")).map((mark) => `${mark.label} ${mark.count}`)).toEqual(["Weak 3", "Fair 4", "Strong 6", "Excellent 8"]);
    expect(marksOf(of("password")).map((mark) => `${mark.label} ${mark.count}`)).toEqual(["Very weak 4", "Weak 6", "Fair 8", "Strong 11", "Excellent 16"]);
  });

  it("end where a key cannot get any stronger", () => {
    const digit = { ...DEFAULT_SETTINGS, password: { ...DEFAULT_SETTINGS.password, lower: false, upper: false, symbols: false, noRepeats: true } };
    expect(marksOf(digit).map((mark) => mark.label)).toEqual(["Very weak"]);
  });
});
