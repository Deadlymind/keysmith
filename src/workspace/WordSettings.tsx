"use client";

import { useRef } from "react";
import { effWords } from "@/engine/eff-wordlist";
import { EXTRA_SYMBOLS, SEPARATORS, type WordCase } from "@/engine/passphrase";
import { MAX_MASK, PATTERN_SIGNS } from "@/engine/pattern";
import type { LetterCase } from "@/engine/pronounceable";
import type { Settings } from "@/engine/settings";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Bolt, type Option, Select, WithSigns } from "@/bench/controls";

type Change = (next: Settings, label?: string) => void;
interface Props {
  settings: Settings;
  onChange: Change;
}

const WORD_CASES: Option<WordCase>[] = [
  { value: "lower", label: "lowercase" },
  { value: "title", label: "Capitalised" },
  { value: "upper", label: "UPPERCASE" },
  { value: "mixed", label: "Random capitals" },
];

export function PassphraseSettings({ settings, onChange }: Props) {
  const lang = useLocale();
  const { passphrase, dice } = settings;
  const set = (patch: Partial<Settings["passphrase"]>) => onChange({ ...settings, passphrase: { ...passphrase, ...patch } });
  return (
    <>
      <section className="panel" aria-labelledby="words">
        <h2 id="words">Words</h2>
        {/* The value "none" stands for no separator: an empty value would mean "not chosen". */}
        <Select label="Separator" value={passphrase.separator || "none"} options={SEPARATORS.map(({ value, label }) => ({ value: value || "none", label }))} onChange={(value) => set({ separator: value === "none" ? "" : value })} />
        <Select
          label="Capitalisation"
          value={dice && passphrase.capitalisation === "mixed" ? "title" : passphrase.capitalisation}
          options={dice ? WORD_CASES.filter((one) => one.value !== "mixed") : WORD_CASES}
          onChange={(capitalisation) => set({ capitalisation })}
        />
        <p className="hint" translate="no">
          {t("Words come from the EFF Large Wordlist: {size} words chosen to be easy to read, spell and tell apart.", { size: effWords().length.toLocaleString(lang) })}
        </p>
      </section>
      <section className="panel" aria-labelledby="extras">
        <h2 id="extras">Extras</h2>
        <Bolt label="Add a digit" hint={dice ? "Not with real dice: the browser would have to choose it." : "One digit after a random word, for sites that require a number."} checked={passphrase.addNumber && !dice} disabled={dice} onChange={(addNumber) => set({ addNumber })} />
        <Bolt
          label="Add a symbol"
          hint={dice ? "Not with real dice: the browser would have to choose it." : <WithSigns message="One of {symbols} after a random word." signs={EXTRA_SYMBOLS} />}
          checked={passphrase.addSymbol && !dice}
          disabled={dice}
          onChange={(addSymbol) => set({ addSymbol })}
        />
        <Bolt label="Roll real dice" hint="You roll, Keysmith looks up the words. Then not even the browser’s random numbers have to be trusted." checked={dice} onChange={(next) => onChange({ ...settings, dice: next })} />
      </section>
    </>
  );
}

export function PinSettings({ settings, onChange }: Props) {
  return (
    <section className="panel" aria-labelledby="pin-rules">
      <h2 id="pin-rules">Rules</h2>
      <Bolt
        label="Avoid obvious PINs"
        hint="Skips PINs with one repeated digit (0000) or a sequence (1234, 9876)."
        checked={settings.pin.avoidObvious}
        onChange={(avoidObvious) => onChange({ ...settings, pin: { ...settings.pin, avoidObvious } })}
      />
      <p className="note">A PIN is only safe where wrong guesses are limited, such as a phone or a bank card. Do not use one as a password.</p>
    </section>
  );
}

const LETTER_CASES: Option<LetterCase>[] = [
  { value: "lower", label: "lowercase" },
  { value: "first", label: "First letter capital" },
  { value: "mixed", label: "Random capitals" },
];

export function PronounceableSettings({ settings, onChange }: Props) {
  const { pronounceable } = settings;
  const set = (patch: Partial<Settings["pronounceable"]>) => onChange({ ...settings, pronounceable: { ...pronounceable, ...patch } });
  return (
    <>
      <section className="panel" aria-labelledby="letters">
        <h2 id="letters">Letters</h2>
        <Select label="Capitalisation" value={pronounceable.capitalisation} options={LETTER_CASES} onChange={(capitalisation) => set({ capitalisation })} />
        <p className="note">Consonants and vowels alternate, so the result can be read aloud. That pattern makes it weaker per character than a fully random password: use more characters to compensate.</p>
      </section>
      <section className="panel" aria-labelledby="endings">
        <h2 id="endings">Extras</h2>
        <Bolt label="End with two digits" checked={pronounceable.addDigits} onChange={(addDigits) => set({ addDigits })} />
        <Bolt label="End with a symbol" hint={<WithSigns message="One of {symbols}." signs={EXTRA_SYMBOLS} />} checked={pronounceable.addSymbol} onChange={(addSymbol) => set({ addSymbol })} />
      </section>
    </>
  );
}

const EXAMPLES: { name: string; mask: string }[] = [
  { name: "First password for a colleague", mask: "Aaaaa-9999-aaaa" },
  { name: "Licence key", mask: "[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}" },
  { name: "Three words and a number", mask: "W-w-w-99" },
  { name: "Voucher without look-alikes", mask: "TEA-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}" },
];

export function PatternSettings({ settings, onChange }: Props) {
  const field = useRef<HTMLInputElement>(null);
  const { mask } = settings.pattern;
  const write = (next: string, label?: string) => onChange({ ...settings, pattern: { mask: next } }, label);
  /** Puts a sign where the cursor stands. */
  const insert = (sign: string) => {
    const input = field.current;
    const from = input?.selectionStart ?? mask.length;
    const to = input?.selectionEnd ?? from;
    if (mask.length - (to - from) + sign.length > MAX_MASK) return;
    write(mask.slice(0, from) + sign + mask.slice(to));
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(from + sign.length, from + sign.length);
    });
  };
  return (
    <>
      <section className="panel wide-panel" aria-labelledby="pattern">
        <h2 id="pattern">Pattern</h2>
        <div className="field">
          <label htmlFor="mask">One sign for every place</label>
          <input ref={field} id="mask" className="mono large" dir="ltr" translate="no" value={mask} maxLength={MAX_MASK} spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" aria-describedby="mask-hint" onChange={(event) => write(event.target.value, "mask")} />
          <p id="mask-hint" className="hint">
            Anything that is not in the list stays as it is. A backslash takes the meaning from the next sign.
          </p>
          <p className="hint">The pattern is kept in this browser, so do not write anything secret into it.</p>
        </div>
        <ul className="signs-list">
          {PATTERN_SIGNS.map(({ sign, name }) => (
            <li key={sign}>
              <button type="button" className="btn small mono" translate="no" aria-label={`${sign}, ${t(name)}`} onClick={() => insert(sign)}>
                {sign}
              </button>
              <span>{name}</span>
            </li>
          ))}
          <li>
            <button type="button" className="btn small mono" translate="no" aria-label={`[xyz], ${t("one of these characters")}`} onClick={() => insert("[a-f0-9]")}>
              [xyz]
            </button>
            <span>one of these characters</span>
          </li>
          <li>
            <button type="button" className="btn small mono" translate="no" aria-label={`{4}, ${t("the same choice four times")}`} onClick={() => insert("{4}")}>
              {"{4}"}
            </button>
            <span>the same choice four times</span>
          </li>
        </ul>
      </section>
      <section className="panel" aria-labelledby="pattern-examples">
        <h2 id="pattern-examples">Start from an example</h2>
        <ul className="examples">
          {EXAMPLES.map((example) => (
            <li key={example.mask}>
              <button type="button" className="plain" aria-pressed={mask === example.mask} onClick={() => write(example.mask)}>
                {example.name}
              </button>
              <code dir="ltr">{example.mask}</code>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
