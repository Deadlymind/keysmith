"use client";

import { Copy, Trash2, X } from "lucide-react";
import { bitUnit, formatBits } from "@/engine/strength";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { copySecret } from "@/bench/clipboard";
import { Secret } from "@/bench/Secret";
import { forget, forgetAll, useVisit } from "@/bench/visit";

const FIRST_LINE = 90;

/** Earlier keys of this visit, in case the one before was the better one. */
export function Visit({ reveal, clearAfter }: { reveal: boolean; clearAfter: number }) {
  const lang = useLocale();
  const list = useVisit();
  const clock = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  if (list.length === 0) {
    return (
      <div className="drawer-empty">
        <p>Nothing yet. Passwords you copied, or looked at for a moment before generating another, appear here.</p>
        <p className="hint">Kept in this tab&apos;s memory only. Never saved, gone when you reload or leave.</p>
      </div>
    );
  }
  return (
    <div className="visit">
      <div className="row">
        <p className="hint">Kept in this tab&apos;s memory only. Never saved, gone when you reload or leave.</p>
        <button type="button" className="btn small" onClick={forgetAll}>
          <Trash2 size={16} aria-hidden="true" />
          <span>Clear history</span>
        </button>
      </div>
      <ul data-testid="visit">
        {list.map((made) => {
          const line = made.text.trim().split("\n");
          const shown = line[0].length > FIRST_LINE ? `${line[0].slice(0, FIRST_LINE)}…` : line[0];
          return (
            <li key={made.id}>
              <Secret text={line.length > 1 ? `${shown} …` : shown} reveal={reveal} />
              <span className="visit-facts" translate="no">
                <span>{t(made.name)}</span>
                <span>
                  {formatBits(made.bits, lang)} {bitUnit(made.bits, lang)}
                </span>
                <time dateTime={new Date(made.time).toISOString()}>{clock.format(made.time)}</time>
              </span>
              <button type="button" className="icon-button" aria-label={t("Copy this password")} title={t("Copy this password")} onClick={() => void copySecret(made.text, clearAfter)}>
                <Copy size={18} aria-hidden="true" />
              </button>
              <button type="button" className="icon-button" aria-label={t("Remove from history")} title={t("Remove from history")} onClick={() => forget(made.id)}>
                <X size={18} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
