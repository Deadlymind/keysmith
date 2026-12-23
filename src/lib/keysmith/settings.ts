import {
  DEFAULT_SYMBOLS,
  LIMITS,
  SEPARATORS,
  parseSymbolSet,
  planPassphrase,
  planPassword,
  planPin,
  planPronounceable,
  type LetterCase,
  type Mode,
  type PassphraseOptions,
  type PasswordOptions,
  type PinOptions,
  type Plan,
  type PronounceableOptions,
  type WordCase,
} from "./generate";

/**
 * Everything Keysmith remembers between visits. Only choices live here: no generated password,
 * no checked password and no history is ever part of this object or written to storage.
 */
export interface Settings {
  mode: Mode;
  password: PasswordOptions;
  passphrase: PassphraseOptions;
  pin: PinOptions;
  pronounceable: PronounceableOptions;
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
  },
  passphrase: { words: 6, separator: "-", capitalisation: "lower", addNumber: false, addSymbol: false },
  pin: { length: 6, avoidObvious: true },
  pronounceable: { length: 16, capitalisation: "first", addDigits: true, addSymbol: false },
  clipboardClearSeconds: 30,
  reveal: true,
  bulkCount: 10,
};

export const STORAGE_KEY = "keysmith:settings:v1";

function int(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/** Rebuilds a valid `Settings` from anything, keeping every value that is usable. */
export function sanitizeSettings(input: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  const raw = record(input);
  const password = record(raw.password);
  const passphrase = record(raw.passphrase);
  const pin = record(raw.pin);
  const pronounceable = record(raw.pronounceable);
  return {
    mode: oneOf<Mode>(raw.mode, ["password", "passphrase", "pin", "pronounceable"], d.mode),
    password: {
      length: int(password.length, LIMITS.password.min, LIMITS.password.max, d.password.length),
      lower: bool(password.lower, d.password.lower),
      upper: bool(password.upper, d.password.upper),
      digits: bool(password.digits, d.password.digits),
      symbols: bool(password.symbols, d.password.symbols),
      symbolSet: typeof password.symbolSet === "string" ? password.symbolSet.slice(0, 128) : d.password.symbolSet,
      excludeLookalikes: bool(password.excludeLookalikes, d.password.excludeLookalikes),
      requireEach: bool(password.requireEach, d.password.requireEach),
      noRepeats: bool(password.noRepeats, d.password.noRepeats),
    },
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
    clipboardClearSeconds: oneOf(raw.clipboardClearSeconds, CLIPBOARD_CLEAR_CHOICES, d.clipboardClearSeconds),
    reveal: bool(raw.reveal, d.reveal),
    bulkCount: int(raw.bulkCount, LIMITS.bulk.min, LIMITS.bulk.max, d.bulkCount),
  };
}

/** Somebody may paste a whole password into the field for symbols. Only the symbols in it are saved. */
const symbolsOnly = (settings: Settings): Settings => ({
  ...settings,
  password: { ...settings.password, symbolSet: parseSymbolSet(settings.password.symbolSet).join("") },
});

export function loadSettings(): Settings {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_SETTINGS;
    const asTyped = sanitizeSettings(JSON.parse(stored));
    const settings = symbolsOnly(asTyped);
    // Earlier versions saved the field as it was typed. That text goes now.
    if (settings.password.symbolSet !== asTyped.password.symbolSet) saveSettings(settings);
    return settings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(symbolsOnly(settings)));
  } catch {
    // Storage can be full or blocked (private mode). The app works without it.
  }
}

export function clearSettings(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** The plan for whichever mode is selected. */
export function planFor(settings: Settings, lang?: string): Plan {
  switch (settings.mode) {
    case "passphrase":
      return planPassphrase(settings.passphrase, undefined, lang);
    case "pin":
      return planPin(settings.pin);
    case "pronounceable":
      return planPronounceable(settings.pronounceable);
    default:
      return planPassword(settings.password, lang);
  }
}
