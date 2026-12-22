import { LIMITS } from "@/engine/limits";
import { lengthRange } from "@/engine/rules";
import { planFor, type Settings } from "@/engine/settings";
import { rateBits } from "@/engine/strength";
import { plural, t } from "@/i18n";
import type { Scale } from "@/key/layout";

/** The one number that a key is cut to: characters, digits, words or bytes. */
export interface Dial {
  label: string;
  /** The number with its unit, for example "20 characters". */
  text: string;
  value: number;
  scale: Scale;
  /** What the site accepts, if it said so. */
  allowed: { min: number; max: number } | null;
}

/** The usual lengths get most of the bench, the long ones share the rest. */
const SCALES = {
  password: { ...LIMITS.password, knee: 24, share: 0.78 },
  passphrase: { ...LIMITS.passphrase, knee: 6, share: 0.88 },
  pin: { ...LIMITS.pin, knee: 12, share: 0.8 },
  pronounceable: { ...LIMITS.pronounceable, knee: 20, share: 0.8 },
  token: { ...LIMITS.token, knee: 40, share: 0.7 },
  bytes: { ...LIMITS.bytes, knee: 32, share: 0.6 },
} satisfies Record<string, Scale>;

export const scaleFor = (settings: Settings): Scale => {
  if (settings.mode === "secret") return settings.secret.kind === "token" ? SCALES.token : SCALES.bytes;
  return settings.mode === "pattern" ? SCALES.password : SCALES[settings.mode];
};

const characters = (count: number) => plural(count, "{count} character", "{count} characters");

/** Null where the length is not a choice: patterns, UUIDs, files and key pairs. */
export function dialOf(settings: Settings): Dial | null {
  const scale = scaleFor(settings);
  const plain = (label: string, value: number, text: string): Dial => ({ label: t(label), value, text, scale, allowed: null });
  switch (settings.mode) {
    case "password": {
      const { length, site } = settings.password;
      return { ...plain("Length", length, characters(length)), allowed: site ? lengthRange(site) : null };
    }
    case "passphrase":
      return plain("Words", settings.passphrase.words, plural(settings.passphrase.words, "{count} word", "{count} words"));
    case "pin":
      return plain("Length", settings.pin.length, plural(settings.pin.length, "{count} digit", "{count} digits"));
    case "pronounceable":
      return plain("Length", settings.pronounceable.length, characters(settings.pronounceable.length));
    case "pattern":
      return null;
    case "secret": {
      const { kind, token, bytes } = settings.secret;
      if (kind === "token") return plain("Length", token.length, characters(token.length));
      return kind === "bytes" ? plain("Bytes", bytes.bytes, plural(bytes.bytes, "{count} byte", "{count} bytes")) : null;
    }
  }
}

/** The same settings with another length, kept inside what the generator and the site allow. */
export function turned(settings: Settings, wanted: number): Settings {
  const dial = dialOf(settings);
  if (!dial) return settings;
  const { min, max } = dial.allowed ?? dial.scale;
  const value = Math.min(max, Math.max(min, wanted));
  switch (settings.mode) {
    case "password":
      return { ...settings, password: { ...settings.password, length: value } };
    case "passphrase":
      return { ...settings, passphrase: { ...settings.passphrase, words: value } };
    case "pin":
      return { ...settings, pin: { ...settings.pin, length: value } };
    case "pronounceable":
      return { ...settings, pronounceable: { ...settings.pronounceable, length: value } };
    default: {
      const { secret } = settings;
      return { ...settings, secret: secret.kind === "token" ? { ...secret, token: { ...secret.token, length: value } } : { ...secret, bytes: { ...secret.bytes, bytes: value } } };
    }
  }
}

export interface Mark {
  /** From this length on. */
  count: number;
  /** An English text. */
  label: string;
}

/** Where "Fair", "Strong" and "Excellent" begin under these settings. */
export function marksOf(settings: Settings): Mark[] {
  const dial = dialOf(settings);
  if (!dial) return [];
  const free: Settings = { ...settings, password: { ...settings.password, site: settings.password.site && { ...settings.password.site, min: 1, max: dial.scale.max } } };
  const marks: Mark[] = [];
  let level = 0;
  for (let count = dial.scale.min; count <= dial.scale.max && level < 5; count += 1) {
    const plan = planFor(turned(free, count), "en");
    if (!plan?.ok) continue;
    const rating = rateBits(plan.bits);
    if (rating.level <= level) continue;
    level = rating.level;
    marks.push({ count: marks.length ? count : dial.scale.min, label: rating.label });
  }
  return marks;
}
