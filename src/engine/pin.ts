import { locale, t } from "../i18n";
import { DIGITS } from "./password";
import { ready, twoDecimals, type Plan } from "./plan";
import { pick } from "./random";

export interface PinOptions {
  length: number;
  /** Skip PINs made of one repeated digit or a straight run such as 1234 or 9876. */
  avoidObvious: boolean;
}

/** One repeated digit, or a straight run up or down (wrapping past 9 and 0, as in 7890). */
export function isObviousPin(pin: string): boolean {
  if (pin.length < 2) return false;
  const steps = new Set(Array.from(pin.slice(1), (digit, before) => (digit.charCodeAt(0) - pin.charCodeAt(before) + 10) % 10));
  return steps.size === 1 && (steps.has(0) || steps.has(1) || steps.has(9));
}

/** There are exactly ten PINs of each obvious kind at every length from 3 digits up. */
export const OBVIOUS_PINS = 30;

export function planPin({ length, avoidObvious }: PinOptions, lang = locale()): Plan {
  const explain = [t("{length} digits ({bits} bits per digit)", { length, bits: twoDecimals(Math.log2(10), lang) })];
  if (avoidObvious) explain.push(t("{count} obvious PINs are skipped (one repeated digit, or a straight run such as 1234 or 9876)", { count: OBVIOUS_PINS }));
  return ready(10n ** BigInt(length) - BigInt(avoidObvious ? OBVIOUS_PINS : 0), explain, (rng) => {
    for (;;) {
      const text = Array.from({ length }, () => pick(DIGITS, rng)).join("");
      if (!avoidObvious || !isObviousPin(text)) return [{ kind: "free", text }];
    }
  });
}
