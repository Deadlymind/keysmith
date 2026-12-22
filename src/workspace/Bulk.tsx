"use client";

import { Copy, Download, ListPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toCsv, toTxt } from "@/engine/export";
import { LIMITS } from "@/engine/limits";
import { generateMany, type Plan } from "@/engine/plan";
import { cryptoRng } from "@/engine/random";
import { t } from "@/i18n";
import { copySecret } from "@/bench/clipboard";
import { NumberField } from "@/bench/controls";
import { saveSecret, stamp } from "./save";

/** A list of keys with the settings of the bench. It lives in memory only. */
export function Bulk({ plan, reason, count, onCount, reveal, clearAfter }: { plan: Plan | null; reason?: string; count: number; onCount: (count: number) => void; reveal: boolean; clearAfter: number }) {
  const [list, setList] = useState<readonly string[]>([]);
  const { min, max } = LIMITS.bulk;
  const blocked = reason ?? (plan && !plan.ok ? plan.error : undefined);
  const make = (wanted = count) => {
    if (plan?.ok && !reason) setList(generateMany(plan, wanted, cryptoRng));
  };

  return (
    <div className="bulk">
      <div className="bulk-ask">
        <p translate="no">{t("Up to {max} at once, using the settings above. Nothing is saved until you copy or download.", { max })}</p>
        <div className="row">
          <NumberField label={t("How many")} value={count} min={min} max={max} onChange={onCount} onEnter={() => make()} />
          <button type="button" className="btn" disabled={blocked !== undefined} aria-describedby={blocked ? "bulk-blocked" : undefined} onClick={() => make()}>
            <ListPlus size={18} aria-hidden="true" />
            <span translate="no">{t("Generate {count}", { count })}</span>
          </button>
        </div>
        {blocked ? (
          <p id="bulk-blocked" className="note">
            {blocked}
          </p>
        ) : null}
        {list.length > 0 ? (
          <>
            <p translate="no" role="status" data-testid="bulk-count">
              <strong>{t("{count} generated", { count: list.length })}</strong>
            </p>
            <div className="row">
              <button type="button" className="btn small" onClick={() => void copySecret(list.join("\n"), clearAfter, t("Copied {count} to the clipboard", { count: list.length }))}>
                <Copy size={16} aria-hidden="true" />
                <span>Copy all</span>
              </button>
              <button type="button" className="btn small" translate="no" aria-label={`${t("Save")} .txt`} onClick={() => saveSecret(toTxt(list), `keysmith-${stamp()}.txt`)}>
                <Download size={16} aria-hidden="true" />
                .txt
              </button>
              <button type="button" className="btn small" translate="no" aria-label={`${t("Save")} .csv`} onClick={() => saveSecret(toCsv(list), `keysmith-${stamp()}.csv`, "text/csv")}>
                <Download size={16} aria-hidden="true" />
                .csv
              </button>
              <button type="button" className="btn small" onClick={() => setList([])}>
                <Trash2 size={16} aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </>
        ) : null}
      </div>
      {list.length > 0 && !reveal ? (
        <p className="note">The list is hidden. Show the password to see it. Copying and downloading work either way.</p>
      ) : (
        <textarea className="bulk-list mono" readOnly value={list.join("\n")} rows={9} wrap="off" spellCheck={false} translate="no" dir="ltr" aria-label={t("Generated list")} placeholder={t("The list appears here.")} />
      )}
    </div>
  );
}
