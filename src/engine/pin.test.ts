import { describe, expect, it } from "vitest";
import { isObviousPin, planPin } from "./pin";
import { ready, sample } from "./plan.testing";

describe("PINs", () => {
  it("contains digits only", () => {
    for (const length of [3, 4, 6, 32]) {
      for (const pin of sample(planPin({ length, avoidObvious: false }), 100)) expect(pin).toMatch(new RegExp(`^[0-9]{${length}}$`));
    }
  });

  it("recognises obvious PINs", () => {
    for (const pin of ["0000", "111111", "1234", "4321", "7890", "2109", "89012", "0987"]) expect(isObviousPin(pin)).toBe(true);
    for (const pin of ["1235", "1122", "1212", "2580", "9080"]) expect(isObviousPin(pin)).toBe(false);
  });

  it("skips exactly thirty PINs at each length", () => {
    for (const length of [3, 4, 5]) {
      let obvious = 0;
      for (let i = 0; i < 10 ** length; i += 1) if (isObviousPin(String(i).padStart(length, "0"))) obvious += 1;
      expect(obvious).toBe(30);
      expect(ready(planPin({ length, avoidObvious: true })).count).toBe(BigInt(10 ** length - 30));
    }
  });

  it("never returns an obvious PIN when they are excluded", () => {
    for (const pin of sample(planPin({ length: 3, avoidObvious: true }), 5000)) expect(isObviousPin(pin)).toBe(false);
  });
});
