import { LIMITS } from "./limits";
import type { Pair, PairKind } from "./pairs";
import { fromDice, planPassphrase, SEPARATORS, type PassphraseOptions, type WordCase } from "./passphrase";
import { DEFAULT_SYMBOLS, parseSymbolSet, planPassword, SET_IDS, type PasswordChoices, type PasswordOptions, type SetId, type SiteRules } from "./password";
import { MAX_MASK, planPattern, type PatternOptions } from "./pattern";
import { planPin, type PinOptions } from "./pin";
import type { Plan } from "./plan";
import { planPronounceable, type LetterCase, type PronounceableOptions } from "./pronounceable";
import { NO_LIMIT } from "./rules";
import { cleanPrefix, ENCODINGS, ENV_KINDS, MAX_ENV_LINES, planBytes, planEnv, planToken, planUuid, type BytesOptions, type EnvLine, type TokenOptions, type UuidVersion } from "./secrets";
import { STORAGE_KEY } from "./storage";

export type Mode = "password" | "passphrase" | "pin" | "pronounceable" | "pattern" | "secret";
export const MODES: readonly Mode[] = ["password", "passphrase", "pin", "pronounceable", "pattern", "secret"];

export type SecretKind = "token" | "bytes" | "uuid" | "env" | PairKind;
export const SECRET_KINDS: readonly SecretKind[] = ["token", "bytes", "uuid", "env", "ssh", "wireguard", "age"];

export interface SecretOptions {
  kind: SecretKind;
  token: TokenOptions;
  bytes: BytesOptions;
  uuid: UuidVersion;
  env: EnvLine[];
  /** Stands at the end of a public SSH key. */
  comment: string;
}

/**
 * Everything Keysmith remembers between visits. Only choices live here: no generated password, no
 * checked password and no history is ever part of this object or written to storage.
 */
export interface Settings {
  mode: Mode;
  password: PasswordOptions;
  passphrase: PassphraseOptions;
  /** Words from real dice instead of the browser's random numbers. */
  dice: boolean;
  pin: PinOptions;
  pronounceable: PronounceableOptions;
  pattern: PatternOptions;
  secret: SecretOptions;
  /** Seconds until the clipboard is cleared after copying. 0 turns it off. */
  clipboardClearSeconds: number;
  /** Whether generated passwords are shown or masked. */
  reveal: boolean;
  bulkCount: number;
}

export const CLIPBOARD_CLEAR_CHOICES = [0, 15, 30, 60, 120];

export const DEFAULT_SETTINGS: Settings = {
  mode: "password",
  password: {
    length: 20,
    lower: true,
    upper: true,
    digits: true,
    symbols: true,
    symbolSet: DEFAULT_SYMBOLS,
    excludeLookalikes: false,
    requireEach: true,
    noRepeats: false,
    site: null,
  },
  passphrase: { words: 6, separator: "-", capitalisation: "lower", addNumber: false, addSymbol: false },
  dice: false,
  pin: { length: 6, avoidObvious: true },
  pronounceable: { length: 16, capitalisation: "first", addDigits: true, addSymbol: false },
  pattern: { mask: "Aaa-999-!!-www" },
  secret: {
    kind: "token",
    token: { prefix: "acme_live", length: 36, checksum: true },
    bytes: { bytes: 32, encoding: "hex" },
    uuid: 4,
    env: [
      { name: "SESSION_SECRET", kind: "hex" },
      { name: "DATABASE_PASSWORD", kind: "password" },
      { name: "API_TOKEN", kind: "token" },
    ],
    comment: "",
  },
  clipboardClearSeconds: 30,
  reveal: true,
  bulkCount: 10,
};

function int(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function text(value: unknown, max: number, fallback: string): string {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function passwordChoices(value: unknown): PasswordChoices {
  const d = DEFAULT_SETTINGS.password;
  const raw = record(value);
  return {
    length: int(raw.length, LIMITS.password.min, LIMITS.password.max, d.length),
    lower: bool(raw.lower, d.lower),
    upper: bool(raw.upper, d.upper),
    digits: bool(raw.digits, d.digits),
    symbols: bool(raw.symbols, d.symbols),
    symbolSet: text(raw.symbolSet, 128, d.symbolSet),
    excludeLookalikes: bool(raw.excludeLookalikes, d.excludeLookalikes),
    requireEach: bool(raw.requireEach, d.requireEach),
    noRepeats: bool(raw.noRepeats, d.noRepeats),
  };
}

function siteRules(value: unknown): SiteRules | null {
  if (value === null || typeof value !== "object") return null;
  const raw = record(value);
  const need = record(raw.need);
  const was = record(raw.was);
  const min = int(raw.min, 1, NO_LIMIT, 1);
  const counts = Object.fromEntries(SET_IDS.map((id) => [id, int(need[id], 0, LIMITS.password.max, 0)])) as Record<SetId, number>;
  return {
    min,
    max: int(raw.max, min, NO_LIMIT, NO_LIMIT),
    need: counts,
    start: oneOf(raw.start, ["any", "letter", "upper"], "any"),
    run: int(raw.run, 0, LIMITS.password.max, 0),
    avoid: parseSymbolSet(text(raw.avoid, 128, "")).join(""),
    ...(was.before && was.followed ? { was: { before: passwordChoices(was.before), followed: passwordChoices(was.followed) } } : {}),
  };
}

function envLines(value: unknown, fallback: EnvLine[]): EnvLine[] {
  if (!Array.isArray(value)) return fallback;
  return value.slice(0, MAX_ENV_LINES).map((line: unknown) => ({ name: text(record(line).name, 64, ""), kind: oneOf(record(line).kind, ENV_KINDS, "hex") }));
}

/** Rebuilds a valid `Settings` from anything, keeping every value that is usable. */
export function sanitizeSettings(input: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  const raw = record(input);
  const password = record(raw.password);
  const passphrase = record(raw.passphrase);
  const pin = record(raw.pin);
  const pronounceable = record(raw.pronounceable);
  const secret = record(raw.secret);
  const token = record(secret.token);
  const bytes = record(secret.bytes);
  return {
    mode: oneOf(raw.mode, MODES, d.mode),
    password: { ...passwordChoices(password), site: siteRules(password.site) },
    passphrase: {
      words: int(passphrase.words, LIMITS.passphrase.min, LIMITS.passphrase.max, d.passphrase.words),
      separator: oneOf(
        passphrase.separator,
        SEPARATORS.map((s) => s.value),
        d.passphrase.separator,
      ),
      capitalisation: oneOf<WordCase>(passphrase.capitalisation, ["lower", "title", "upper", "mixed"], d.passphrase.capitalisation),
      addNumber: bool(passphrase.addNumber, d.passphrase.addNumber),
      addSymbol: bool(passphrase.addSymbol, d.passphrase.addSymbol),
    },
    dice: bool(raw.dice, d.dice),
    pin: {
      length: int(pin.length, LIMITS.pin.min, LIMITS.pin.max, d.pin.length),
      avoidObvious: bool(pin.avoidObvious, d.pin.avoidObvious),
    },
    pronounceable: {
      length: int(pronounceable.length, LIMITS.pronounceable.min, LIMITS.pronounceable.max, d.pronounceable.length),
      capitalisation: oneOf<LetterCase>(pronounceable.capitalisation, ["lower", "first", "mixed"], d.pronounceable.capitalisation),
      addDigits: bool(pronounceable.addDigits, d.pronounceable.addDigits),
      addSymbol: bool(pronounceable.addSymbol, d.pronounceable.addSymbol),
    },
    pattern: { mask: text(record(raw.pattern).mask, MAX_MASK, d.pattern.mask) },
    secret: {
      kind: oneOf(secret.kind, SECRET_KINDS, d.secret.kind),
      token: {
        prefix: cleanPrefix(text(token.prefix, 24, d.secret.token.prefix)),
        length: int(token.length, LIMITS.token.min, LIMITS.token.max, d.secret.token.length),
        checksum: bool(token.checksum, d.secret.token.checksum),
      },
      bytes: {
        bytes: int(bytes.bytes, LIMITS.bytes.min, LIMITS.bytes.max, d.secret.bytes.bytes),
        encoding: oneOf(bytes.encoding, ENCODINGS, d.secret.bytes.encoding),
      },
      uuid: oneOf<UuidVersion>(secret.uuid, [4, 7], d.secret.uuid),
      env: envLines(secret.env, d.secret.env),
      comment: text(secret.comment, 80, d.secret.comment),
    },
    clipboardClearSeconds: oneOf(raw.clipboardClearSeconds, CLIPBOARD_CLEAR_CHOICES, d.clipboardClearSeconds),
    reveal: bool(raw.reveal, d.reveal),
    bulkCount: int(raw.bulkCount, LIMITS.bulk.min, LIMITS.bulk.max, d.bulkCount),
  };
}

export function loadSettings(): Settings {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? sanitizeSettings(JSON.parse(stored)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Whether the choice was kept. Storage can be full or blocked (private mode). The app works without it. */
export function saveSettings(settings: Settings): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

/** The key pairs come from the browser's own cryptography and take a moment. */
export function pairKindOf(settings: Settings): PairKind | null {
  if (settings.mode !== "secret") return null;
  const { kind } = settings.secret;
  return kind === "ssh" || kind === "wireguard" || kind === "age" ? kind : null;
}

/** The plan for whichever mode is selected, or null for key pairs. */
export function planFor(settings: Settings, lang?: string): Plan | null {
  switch (settings.mode) {
    case "passphrase":
      return planPassphrase(settings.dice ? fromDice(settings.passphrase) : settings.passphrase, undefined, lang);
    case "pin":
      return planPin(settings.pin, lang);
    case "pronounceable":
      return planPronounceable(settings.pronounceable, lang);
    case "pattern":
      return planPattern(settings.pattern, undefined, lang);
    case "secret":
      switch (settings.secret.kind) {
        case "bytes":
          return planBytes(settings.secret.bytes);
        case "uuid":
          return planUuid(settings.secret.uuid);
        case "env":
          return planEnv(settings.secret.env, lang);
        case "token":
          return planToken(settings.secret.token, lang);
        default:
          return null;
      }
    default:
      return planPassword(settings.password, lang);
  }
}

/** The security of Curve25519: an attacker needs about 2^128 steps to find the private key. */
export const PAIR_BITS = 128;

/** What people copy first: the public key goes to the server, the private one stays. */
export const partOf = (pair: Pair, id: "public" | "private" | "shared") => pair.parts.find((part) => part.id === id)?.text ?? "";
