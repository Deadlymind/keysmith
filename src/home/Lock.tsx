"use client";

import { useState } from "react";
import { log2Of } from "@/engine/count";
import { formatDuration, log10SecondsToCrack } from "@/engine/strength";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** Characters on a keyboard, and words in the list. */
const SIGNS = 94;
const WORDS = 7776;
const EIGHT = BigInt(SIGNS) ** 8n;
/** A stolen database with a fast hash, the worst case. */
const GUESSES = 1e11;

const ADDED = [
  { id: "word", label: "One more word", count: EIGHT * BigInt(WORDS) },
  { id: "symbol", label: "One more symbol", count: EIGHT * BigInt(SIGNS) },
  { id: "nothing", label: "Neither", count: EIGHT },
] as const;
type Added = (typeof ADDED)[number]["id"];

/** Distance between two holes. The same everywhere, so areas can be compared. */
const P = 6;
const PIN = { columns: 2, rows: 47 };
/** 7,776 holes, for a wide and for a narrow screen. */
const PLATES = { wide: { columns: 162, rows: 48 }, slim: { columns: 108, rows: 72 } };
/** Which hole of each pin is the right one. */
const CHOSEN = [31, 77, 12, 58, 88, 44, 5, 66];
const GAP = 14;

function Holes({ x = 0, y = 0, columns, rows, chosen }: { x?: number; y?: number; columns: number; rows: number; chosen: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={columns * P} height={rows * P} fill="url(#holes)" />
      <circle cx={((chosen % columns) + 0.5) * P} cy={(Math.floor(chosen / columns) + 0.5) * P} r="4.6" className="lock-chosen" />
    </g>
  );
}

const pinsWide = 8 * PIN.columns * P + 7 * GAP;

function Plate({ size, added }: { size: keyof typeof PLATES; added: Added }) {
  const { columns, rows } = PLATES[size];
  return (
    <svg viewBox={`-1 -1 ${columns * P + 2} ${rows * P + 2}`} className={`lock-added lock-${size}`} aria-hidden="true">
      <rect x="0" y="0" width={columns * P} height={rows * P} className="lock-recess" />
      {added === "word" ? <Holes columns={columns} rows={rows} chosen={size === "wide" ? 3353 : 3290} /> : null}
      {added === "symbol" ? <Holes y={size === "wide" ? 3 : 0} columns={PIN.columns} rows={PIN.rows} chosen={39} /> : null}
    </svg>
  );
}

/** Why a word is worth more than a symbol, drawn to scale. */
export function Lock() {
  const lang = useLocale();
  const [added, setAdded] = useState<Added>("word");
  const { count } = ADDED.find((one) => one.id === added) ?? ADDED[0];
  const time = formatDuration(log10SecondsToCrack(log2Of(count), GUESSES), lang);
  const number = (value: number) => value.toLocaleString(lang);
  const caption = {
    word: t("One word, {count} positions", { count: number(WORDS) }),
    symbol: t("One symbol, {count} positions", { count: number(SIGNS) }),
    nothing: t("Room for more"),
  }[added];
  return (
    <section className="lock" aria-labelledby="lock">
      <div className="wide">
        <div className="lock-head">
          <h2 id="lock">One more word beats one more symbol</h2>
          <p translate="no">{t("Every place in a password is a pin in a lock, and an attacker has to find its one right position. A character has {signs} of them. A word from the list has {words}.", { signs: number(SIGNS), words: number(WORDS) })}</p>
        </div>
        <fieldset className="lock-choice">
          <legend>Eight random characters, and then</legend>
          <div>
            {ADDED.map(({ id, label }) => (
              <label key={id}>
                <input type="radio" name="added" value={id} checked={added === id} onChange={() => setAdded(id)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="lock-body">
          <svg viewBox={`0 0 ${pinsWide} ${PIN.rows * P}`} className="lock-pins" aria-hidden="true">
            <defs>
              <pattern id="holes" width={P} height={P} patternUnits="userSpaceOnUse">
                <circle cx={P / 2} cy={P / 2} r="1.9" className="lock-hole" />
              </pattern>
            </defs>
            {CHOSEN.map((chosen, index) => (
              <Holes key={chosen} x={index * (PIN.columns * P + GAP)} columns={PIN.columns} rows={PIN.rows} chosen={chosen} />
            ))}
          </svg>
          <Plate size="wide" added={added} />
          <Plate size="slim" added={added} />
          <p className="lock-caption" translate="no">
            {t("Eight characters, {count} positions each", { count: number(SIGNS) })}
          </p>
          <p className="lock-caption lock-caption-added" translate="no">
            {caption}
          </p>
        </div>
        <div className="lock-result" role="status">
          <p>
            <strong className="lock-count" translate="no" data-testid="lock-count">
              {count.toLocaleString(lang)}
            </strong>
            <span>passwords to try</span>
          </p>
          <p>
            <strong className="lock-time" translate="no" data-testid="lock-time">
              {time}
            </strong>
            <span>on average, at 100 billion guesses a second</span>
          </p>
        </div>
        <p className="lock-honest">A word takes about seven letters to type, but you only have to remember one thing. That is why passphrases work.</p>
      </div>
    </section>
  );
}
