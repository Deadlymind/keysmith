"use client";

import { type ReactNode, useId, useState } from "react";
import { t } from "@/i18n";

/** A number that may be out of range while somebody is typing it: "1" on the way to "16". */
export function NumberField({
  label,
  quiet,
  unit,
  value,
  min,
  max,
  onChange,
  onEnter,
}: {
  label: string;
  /** The label is only read out, because the place says it already. */
  quiet?: boolean;
  unit?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Gets the number that the field shows from now on. */
  onEnter?: (value: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  /** What the field says, brought into range. The value before when it says nothing usable. */
  const typed = () => {
    const number = Math.round(Number(draft));
    return draft !== null && draft.trim() !== "" && Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : value;
  };
  return (
    <span className="number">
      <label htmlFor={id} className={quiet ? "aloud" : undefined}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={draft ?? String(value)}
        onChange={(event) => {
          setDraft(event.target.value);
          const number = Number(event.target.value);
          if (event.target.value.trim() !== "" && Number.isInteger(number) && number >= min && number <= max) onChange(number);
        }}
        onBlur={() => {
          const next = typed();
          if (next !== value) onChange(next);
          setDraft(null);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          const next = typed();
          if (next !== value) onChange(next);
          setDraft(null);
          onEnter?.(next);
        }}
      />
      {unit ? <span className="number-unit">{unit}</span> : null}
    </span>
  );
}

/** A switch that looks like a sliding bolt. */
export function Bolt({ label, hint, checked, disabled, onChange }: { label: ReactNode; hint?: ReactNode; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="bolt" data-disabled={disabled || undefined}>
      <input type="checkbox" role="switch" id={id} checked={checked} disabled={disabled} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(event) => onChange(event.target.checked)} />
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface Option<T extends string> {
  value: T;
  /** An English text. It is looked up here. */
  label: string;
}

export function Select<T extends string>({ label, value, options, onChange, hint }: { label: string; value: T; options: readonly Option<T>[]; onChange: (value: T) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A few choices side by side, one of them taken. */
export function Choice<T extends string>({ label, name, value, options, onChange }: { label: string; name: string; value: T; options: readonly Option<T>[]; onChange: (value: T) => void }) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div>
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
            <span>{t(option.label)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Sample characters inside a translated sentence: each language puts them where they belong. */
export function WithSigns({ message, signs }: { message: string; signs: string }) {
  const [before, after = ""] = t(message).split("{symbols}");
  return (
    <span translate="no">
      {before}
      <span className="signs" dir="ltr">
        {[...signs].join(" ")}
      </span>
      {after}
    </span>
  );
}
