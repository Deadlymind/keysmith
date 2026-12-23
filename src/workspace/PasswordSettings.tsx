"use client";

import { useId } from "react";
import { ALL_SYMBOLS, DEFAULT_SYMBOLS, LOOKALIKES, parseSymbolSet, passwordCharSets, SAFE_SYMBOLS, SET_IDS, type PasswordOptions, type SetId } from "@/engine/password";
import { plural, t } from "@/i18n";
import { Bolt, WithSigns } from "@/bench/controls";

const PLATES: Record<SetId, { name: string; sample: string }> = {
  lower: { name: "Lowercase", sample: "abc" },
  upper: { name: "Uppercase", sample: "ABC" },
  digits: { name: "Digits", sample: "123" },
  symbols: { name: "Symbols", sample: "#%&" },
};
const PRESETS = [
  { label: "Default", value: DEFAULT_SYMBOLS },
  { label: "Widely accepted", value: SAFE_SYMBOLS },
  { label: "All 32", value: ALL_SYMBOLS },
];

function SymbolSet({ options, set }: { options: PasswordOptions; set: (patch: Partial<PasswordOptions>) => void }) {
  const id = useId();
  const left = `${options.excludeLookalikes ? LOOKALIKES : ""}${options.site?.avoid ?? ""}`;
  const usable = parseSymbolSet(options.symbolSet).filter((sign) => !left.includes(sign)).length;
  return (
    <div className="field symbol-set">
      <label htmlFor={id}>Symbols to use</label>
      <input
        id={id}
        className="mono"
        dir="ltr"
        translate="no"
        value={options.symbolSet}
        maxLength={128}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        aria-invalid={usable === 0}
        aria-describedby={`${id}-hint`}
        onChange={(event) => set({ symbolSet: event.target.value })}
      />
      <div className="presets" role="group" aria-label={t("Symbols to use")}>
        {PRESETS.map((preset) => (
          <button key={preset.label} type="button" className="btn small" aria-pressed={options.symbolSet === preset.value} onClick={() => set({ symbolSet: preset.value })}>
            {preset.label}
          </button>
        ))}
      </div>
      <p id={`${id}-hint`} className="hint" translate="no">
        {usable === 0
          ? t("No usable symbols. Type the symbols a site accepts.")
          : plural(usable, "{count} symbol in use. Letters, digits, spaces and duplicates are ignored.", "{count} symbols in use. Letters, digits, spaces and duplicates are ignored.")}
      </p>
    </div>
  );
}

export function PasswordSettings({ options, onChange }: { options: PasswordOptions; onChange: (next: PasswordOptions, label?: string) => void }) {
  const set = (patch: Partial<PasswordOptions>) => onChange({ ...options, ...patch }, "symbolSet" in patch ? "symbols" : undefined);
  const sizes = Object.fromEntries(passwordCharSets({ ...options, lower: true, upper: true, digits: true, symbols: true }).map((one) => [one.id, one.chars.length]));
  const on = SET_IDS.filter((id) => options[id]);
  return (
    <>
      <section className="panel" aria-labelledby="characters">
        <h2 id="characters">Characters</h2>
        <div className="plates" role="group" aria-labelledby="characters">
          {SET_IDS.map((id) => {
            // Something has to be left to make a password of.
            const last = on.length === 1 && on[0] === id;
            return (
              <label key={id} className="plate">
                <input type="checkbox" checked={options[id]} disabled={last} aria-describedby={last ? "last-set" : undefined} onChange={(event) => set({ [id]: event.target.checked })} />
                <span className="plate-sample" aria-hidden="true" translate="no">
                  {PLATES[id].sample}
                </span>
                <span className="plate-name">{PLATES[id].name}</span>
                <span className="plate-size" aria-hidden="true">
                  {sizes[id]}
                </span>
              </label>
            );
          })}
        </div>
        {on.length === 1 ? (
          <p id="last-set" className="hint">
            One kind of character has to stay on.
          </p>
        ) : null}
        {options.symbols ? <SymbolSet options={options} set={set} /> : null}
      </section>
      <section className="panel" aria-labelledby="own-rules">
        <h2 id="own-rules">Rules</h2>
        <Bolt label="Exclude look-alike characters" hint={<WithSigns message="Leaves out {symbols}, which are easy to misread." signs={LOOKALIKES} />} checked={options.excludeLookalikes} onChange={(excludeLookalikes) => set({ excludeLookalikes })} />
        <Bolt label="At least one of each selected set" hint="For sites that insist on a letter, a digit and a symbol. Where they stand is left to chance." checked={options.requireEach} onChange={(requireEach) => set({ requireEach })} />
        <Bolt label="No repeated characters" hint="Every character appears at most once." checked={options.noRepeats} onChange={(noRepeats) => set({ noRepeats })} />
      </section>
    </>
  );
}
