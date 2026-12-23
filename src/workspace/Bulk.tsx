"use client";

import { Copy, Download, ListPlus, Trash2 } from "lucide-react";
import { spreadsheetChanges, toCsv, toTxt } from "@/engine/export";
import { LIMITS } from "@/engine/limits";
import { generateMany, type Plan } from "@/engine/plan";
import { cryptoRng } from "@/engine/random";
import { t } from "@/i18n";
import { copySecret } from "@/bench/clipboard";
import { NumberField } from "@/bench/controls";
import { BATCH, type Batch, useKept } from "@/bench/visit";
import { saveSecret, stamp } from "./save";

const NONE: Batch = { list: [], bits: 0, recipe: "" };

/** A list of keys with the settings of the bench. It lives in memory only. `recipe` stands for those settings. */
export function Bulk({ plan, recipe, reason, count, onCount, reveal, clearAfter }: { plan: Plan | null; recipe: string; reason?: string; count: number; onCount: (count: number) => void; reveal: boolean; clearAfter: number }) {
  const [batch, setBatch] = useKept<Batch>(BATCH, NONE);
  const { list } = batch;
  const { min, max } = LIMITS.bulk;
  const blocked = reason ?? (plan && !plan.ok ? plan.error : undefined);
  const make = (wanted: number) => {
    if (plan?.ok && !reason) setBatch({ list: generateMany(plan, wanted, cryptoRng), bits: plan.bits, recipe });
  };

  return (
    <div className="bulk">
      <div className="bulk-ask">
        <p translate="no">{t("Up to {max} at once, using the settings above. Nothing is saved until you copy or download.", { max })}</p>
        <div className="row">
          <NumberField label={t("How many")} value={count} min={min} max={max} onChange={onCount} onEnter={make} />
          <button type="button" className="btn" disabled={blocked !== undefined} aria-describedby={blocked ? "bulk-blocked" : undefined} onClick={() => make(count)}>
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
            {batch.recipe === recipe ? null : <p className="note">You have changed the settings since. Generate again for a list with the new ones.</p>}
            <div className="row">
              <button type="button" className="btn small" onClick={() => void copySecret(list.join("\n"), clearAfter, t("Copied {count} to the clipboard", { count: list.length }))}>
                <Copy size={16} aria-hidden="true" />
                <span>Copy all</span>
              </button>
              <button type="button" className="btn small" translate="no" aria-label={`${t("Save")} .txt`} onClick={() => saveSecret(toTxt(list), `keysmith-${stamp()}.txt`)}>
                <Download size={16} aria-hidden="true" />
                .txt
              </button>
              <button type="button" className="btn small" translate="no" aria-label={`${t("Save")} .csv`} onClick={() => saveSecret(toCsv(list), `keysmith-${stamp()}.csv`)}>
                <Download size={16} aria-hidden="true" />
                .csv
              </button>
              <button type="button" className="btn small" onClick={() => setBatch(NONE)}>
                <Trash2 size={16} aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
            {list.some(spreadsheetChanges) ? <p className="hint">Some of these look like a number, a date or a formula. A spreadsheet changes them when it opens the .csv file, for example 007 to 7. Import the column as text, or take the .txt file.</p> : null}
          </>
        ) : null}
      </div>
      {list.length > 0 && !reveal ? (
        <p className="note">The list is hidden. Show the password to see it. Copying and downloading work either way.</p>
      ) : (
        <textarea className="bulk-list mono" data-secret="" readOnly value={list.join("\n")} rows={9} wrap="off" autoComplete="off" spellCheck={false} translate="no" dir="ltr" aria-label={t("Generated list")} placeholder={t("The list appears here.")} />
      )}
    </div>
  );
}
