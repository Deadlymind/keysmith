"use client";

import { plural, rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  ALL_SYMBOLS,
  DEFAULT_SYMBOLS,
  EFF_WORD_COUNT,
  EXTRA_SYMBOLS,
  LIMITS,
  LOOKALIKES,
  SAFE_SYMBOLS,
  SEPARATORS,
  parseSymbolSet,
  type LetterCase,
  type WordCase,
} from "@/lib/keysmith/generate";
import type { Settings } from "@/lib/keysmith/settings";
import { cn } from "@/lib/utils";

type Update = (next: Settings) => void;

/* ------------------------------------------------------------ building blocks */

function LengthControl({
  label,
  unit,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  unit: "characters" | "digits" | "words";
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  // What is being typed, which may be out of range for a moment ("1" on the way to "16").
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id={id}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            value={draft ?? String(value)}
            onChange={(e) => {
              setDraft(e.target.value);
              const n = Number(e.target.value);
              if (e.target.value.trim() !== "" && Number.isInteger(n) && n >= min && n <= max) onChange(n);
            }}
            onBlur={() => {
              // A number outside the range was not applied while typing ("40" for a PIN of at most 12 left it
              // at 4): on leaving the field, use the nearest allowed value instead of the last valid prefix.
              const n = Math.round(Number(draft));
              if (draft !== null && draft.trim() !== "" && Number.isFinite(n)) {
                const clamped = Math.min(max, Math.max(min, n));
                if (clamped !== value) onChange(clamped);
              }
              setDraft(null);
            }}
            className="h-8 w-20 text-right font-mono tabular"
            aria-describedby={`${id}-range`}
          />
          <span translate="no" className="min-w-16 text-sm text-muted-foreground">
            {plural(value, unit.slice(0, -1), unit)}
          </span>
        </div>
      </div>
      <Slider
        dir="ltr"
        value={[value]}
        min={min}
        max={max}
        step={1}
        onValueChange={([n]) => {
          setDraft(null);
          onChange(n);
        }}
        aria-label={label}
        className="[&_[data-slot=slider-range]]:bg-brand [&_[data-slot=slider-thumb]]:size-4 [&_[data-slot=slider-track]]:h-1.5"
      />
      <div id={`${id}-range`} dir="ltr" className="flex justify-between text-xs text-muted-foreground tabular">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <Label htmlFor={id} className={cn("text-sm font-medium", disabled && "text-muted-foreground")}>
          {label}
        </Label>
        {hint && (
          <p id={`${id}-hint`} className="mt-0.5 text-xs text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
      <Switch
        dir="ltr"
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mt-0.5 data-checked:bg-brand dark:data-checked:bg-brand"
      />
    </div>
  );
}

function SelectRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-2">
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
      </Label>
      <Select dir={rtl() ? "rtl" : "ltr"} value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id} className="w-fit min-w-48 max-w-full whitespace-normal data-[size=default]:h-auto">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              <span translate="no">{t(o.label)}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Mono({ children }: { children: React.ReactNode }) {
  return <span dir="ltr" translate="no" className="font-mono text-[0.95em] text-foreground">{children}</span>;
}

/** Let each translation position the unchanged sample characters. */
function WithSymbols({ message, symbols }: { message: string; symbols: string }) {
  const [before, after] = t(message).split("{symbols}");
  return <span translate="no">{before}<Mono>{[...symbols].join(" ")}</Mono>{after}</span>;
}

/* ------------------------------------------------------------------- password */

const SYMBOL_PRESETS = [
  { label: "Default", value: DEFAULT_SYMBOLS },
  { label: "Widely accepted", value: SAFE_SYMBOLS },
  { label: "All 32", value: ALL_SYMBOLS },
];

function PasswordSettings({ settings, update }: { settings: Settings; update: Update }) {
  const o = settings.password;
  const set = (patch: Partial<Settings["password"]>) => update({ ...settings, password: { ...o, ...patch } });
  const enabled = [o.lower, o.upper, o.digits, o.symbols].filter(Boolean).length;
  const symbolId = useId();
  const usableSymbols = parseSymbolSet(o.symbolSet).filter((c) => !o.excludeLookalikes || !LOOKALIKES.includes(c));
  // The last set left on cannot be switched off: a password needs something to be made of.
  const lock = (on: boolean) => on && enabled === 1;

  return (
    <div className="space-y-6">
      <LengthControl
        label="Length"
        unit="characters"
        value={o.length}
        min={LIMITS.password.min}
        max={LIMITS.password.max}
        onChange={(length) => set({ length })}
      />

      <fieldset>
        <legend className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Characters</legend>
        <div className="mt-1 divide-y">
          <SwitchRow label={<>Lowercase <Mono>a–z</Mono></>} checked={o.lower} disabled={lock(o.lower)} onChange={(lower) => set({ lower })} />
          <SwitchRow label={<>Uppercase <Mono>A–Z</Mono></>} checked={o.upper} disabled={lock(o.upper)} onChange={(upper) => set({ upper })} />
          <SwitchRow label={<>Digits <Mono>0–9</Mono></>} checked={o.digits} disabled={lock(o.digits)} onChange={(digits) => set({ digits })} />
          <SwitchRow label="Symbols" checked={o.symbols} disabled={lock(o.symbols)} onChange={(symbols) => set({ symbols })} />
        </div>
        {o.symbols && (
          <div className="mt-2 rounded-xl border bg-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor={symbolId} className="text-sm font-medium">
                Symbols to use
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {SYMBOL_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => set({ symbolSet: preset.value })}
                    aria-pressed={o.symbolSet === preset.value}
                    className={cn(
                      "rounded-md border px-2 py-0.5 text-xs transition-colors outline-none hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/50",
                      o.symbolSet === preset.value ? "border-brand bg-brand-soft text-foreground" : "bg-background/60 text-muted-foreground",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <Input
              id={symbolId}
              translate="no"
              dir="ltr"
              value={o.symbolSet}
              onChange={(e) => set({ symbolSet: e.target.value })}
              maxLength={128}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              aria-invalid={usableSymbols.length === 0}
              aria-describedby={`${symbolId}-hint`}
              className="mt-2 bg-background font-mono"
            />
            <p id={`${symbolId}-hint`} translate="no" className="mt-1.5 text-xs text-muted-foreground">
              {usableSymbols.length === 0
                ? t("No usable symbols. Type the symbols a site accepts.")
                : plural(
                    usableSymbols.length,
                    "{count} symbol in use. Letters, digits, spaces and duplicates are ignored.",
                    "{count} symbols in use. Letters, digits, spaces and duplicates are ignored.",
                  )}
            </p>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Rules</legend>
        <div className="mt-1 divide-y">
          <SwitchRow
            label="Exclude look-alike characters"
            hint={<WithSymbols message="Leaves out {symbols}, which are easy to misread." symbols={LOOKALIKES} />}
            checked={o.excludeLookalikes}
            onChange={(excludeLookalikes) => set({ excludeLookalikes })}
          />
          <SwitchRow
            label="At least one of each selected set"
            hint="For sites that insist on a letter, a digit and a symbol."
            checked={o.requireEach}
            onChange={(requireEach) => set({ requireEach })}
          />
          <SwitchRow
            label="No repeated characters"
            hint="Every character appears at most once."
            checked={o.noRepeats}
            onChange={(noRepeats) => set({ noRepeats })}
          />
        </div>
      </fieldset>
    </div>
  );
}

/* ----------------------------------------------------------------- passphrase */

const WORD_CASES: { value: WordCase; label: string }[] = [
  { value: "lower", label: "lowercase" },
  { value: "title", label: "Capitalised" },
  { value: "upper", label: "UPPERCASE" },
  { value: "mixed", label: "Random capitals" },
];

function PassphraseSettings({ settings, update }: { settings: Settings; update: Update }) {
  const lang = useLocale();
  const o = settings.passphrase;
  const set = (patch: Partial<Settings["passphrase"]>) => update({ ...settings, passphrase: { ...o, ...patch } });
  // Radix Select cannot hold an empty string, so separators are addressed by position.
  const separatorIndex = String(Math.max(0, SEPARATORS.findIndex((s) => s.value === o.separator)));

  return (
    <div className="space-y-6">
      <LengthControl label="Words" unit="words" value={o.words} min={LIMITS.passphrase.min} max={LIMITS.passphrase.max} onChange={(words) => set({ words })} />
      <div className="divide-y">
        <SelectRow
          label="Separator"
          value={separatorIndex}
          options={SEPARATORS.map((s, i) => ({ value: String(i), label: s.label }))}
          onChange={(i) => set({ separator: SEPARATORS[Number(i)].value })}
        />
        <SelectRow label="Capitalisation" value={o.capitalisation} options={WORD_CASES} onChange={(capitalisation) => set({ capitalisation })} />
        <SwitchRow label="Add a digit" hint="One digit after a random word, for sites that require a number." checked={o.addNumber} onChange={(addNumber) => set({ addNumber })} />
        <SwitchRow
          label="Add a symbol"
          hint={<WithSymbols message="One of {symbols} after a random word." symbols={EXTRA_SYMBOLS} />}
          checked={o.addSymbol}
          onChange={(addSymbol) => set({ addSymbol })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        <span translate="no">
          {t("Words come from the EFF Large Wordlist: {size} words chosen to be easy to read, spell and tell apart.", {
            size: EFF_WORD_COUNT.toLocaleString(lang),
          })}
        </span>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------------ pin */

function PinSettings({ settings, update }: { settings: Settings; update: Update }) {
  const o = settings.pin;
  const set = (patch: Partial<Settings["pin"]>) => update({ ...settings, pin: { ...o, ...patch } });
  return (
    <div className="space-y-6">
      <LengthControl label="Length" unit="digits" value={o.length} min={LIMITS.pin.min} max={LIMITS.pin.max} onChange={(length) => set({ length })} />
      <div className="divide-y">
        <SwitchRow
          label="Avoid obvious PINs"
          hint="Skips PINs with one repeated digit (0000) or a sequence (1234, 9876)."
          checked={o.avoidObvious}
          onChange={(avoidObvious) => set({ avoidObvious })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        A PIN is only safe where wrong guesses are limited, such as a phone or a bank card. Do not use one as a password.
      </p>
    </div>
  );
}

/* -------------------------------------------------------------- pronounceable */

const LETTER_CASES: { value: LetterCase; label: string }[] = [
  { value: "lower", label: "lowercase" },
  { value: "first", label: "First letter capital" },
  { value: "mixed", label: "Random capitals" },
];

function PronounceableSettings({ settings, update }: { settings: Settings; update: Update }) {
  const o = settings.pronounceable;
  const set = (patch: Partial<Settings["pronounceable"]>) => update({ ...settings, pronounceable: { ...o, ...patch } });
  return (
    <div className="space-y-6">
      <LengthControl
        label="Length"
        unit="characters"
        value={o.length}
        min={LIMITS.pronounceable.min}
        max={LIMITS.pronounceable.max}
        onChange={(length) => set({ length })}
      />
      <div className="divide-y">
        <SelectRow label="Capitalisation" value={o.capitalisation} options={LETTER_CASES} onChange={(capitalisation) => set({ capitalisation })} />
        <SwitchRow label="End with two digits" checked={o.addDigits} onChange={(addDigits) => set({ addDigits })} />
        <SwitchRow label="End with a symbol" hint={<WithSymbols message="One of {symbols}." symbols={EXTRA_SYMBOLS} />} checked={o.addSymbol} onChange={(addSymbol) => set({ addSymbol })} />
      </div>
      <p className="text-xs text-muted-foreground">
        Consonants and vowels alternate, so the result can be read aloud. That pattern makes it weaker per character than a fully random password: use more
        characters to compensate.
      </p>
    </div>
  );
}

export function SettingsPanel({ settings, update }: { settings: Settings; update: Update }) {
  useLocale();
  switch (settings.mode) {
    case "passphrase":
      return <PassphraseSettings settings={settings} update={update} />;
    case "pin":
      return <PinSettings settings={settings} update={update} />;
    case "pronounceable":
      return <PronounceableSettings settings={settings} update={update} />;
    default:
      return <PasswordSettings settings={settings} update={update} />;
  }
}
