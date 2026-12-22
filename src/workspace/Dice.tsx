"use client";

import { ROLLS } from "@/engine/passphrase";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";

const PIPS: Record<number, readonly (readonly [x: number, y: number])[]> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [3, 1], [1, 3], [3, 3]],
  5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
  6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]],
};

function Face({ value }: { value: number }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      {PIPS[value].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x * 10} cy={y * 10} r="4" />
      ))}
    </svg>
  );
}

/** Five rolls of a real die for every word. Type them, or press the face that came up. */
export function Dice({ rolls, needed, onRoll }: { rolls: readonly number[]; needed: number; onRoll: (rolls: readonly number[]) => void }) {
  useLocale();
  const left = needed - rolls.length;
  const word = Math.floor(rolls.length / ROLLS) + 1;
  return (
    <section className="dice" aria-labelledby="dice">
      <h2 id="dice">Your dice</h2>
      <p translate="no" role="status">
        {left === 0 ? t("All words are rolled.") : plural(ROLLS - (rolls.length % ROLLS), "Word {word}: {count} more roll", "Word {word}: {count} more rolls", { word })}
      </p>
      <div className="dice-faces">
        {[1, 2, 3, 4, 5, 6].map((value) => (
          <button key={value} type="button" className="die" aria-label={String(value)} disabled={left === 0} onClick={() => onRoll([...rolls, value])}>
            <Face value={value} />
          </button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="rolls">Or type the numbers</label>
        <input
          id="rolls"
          className="mono"
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          data-user-content=""
          value={rolls.join("").replace(/(.{5})(?=.)/g, "$1 ")}
          onChange={(event) => onRoll([...event.target.value].map(Number).filter((roll) => roll >= 1 && roll <= 6))}
        />
      </div>
      <div className="row">
        <button type="button" className="btn small" disabled={rolls.length === 0} onClick={() => onRoll(rolls.slice(0, -1))}>
          Take back a roll
        </button>
        <button type="button" className="btn small" disabled={rolls.length === 0} onClick={() => onRoll([])}>
          Start again
        </button>
      </div>
    </section>
  );
}
