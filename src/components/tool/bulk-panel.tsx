"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Notice } from "./notice";
import { useId, useState } from "react";
import { Copy, Download, ListPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { downloadText, toCsv, toTxt } from "@/lib/keysmith/export";
import { LIMITS, generateMany, type Plan } from "@/lib/keysmith/generate";
import { cryptoRng } from "@/lib/keysmith/random";
import { copySecret } from "./clipboard";

function stamp(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
}

/** Generates a list of secrets with the current settings. The list lives in memory only. */
export function BulkPanel({
  plan,
  count,
  onCountChange,
  reveal,
  clearSeconds,
}: {
  plan: Plan;
  count: number;
  onCountChange: (count: number) => void;
  reveal: boolean;
  clearSeconds: number;
}) {
  useLocale();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [list, setList] = useState<string[]>([]);
  const { min, max } = LIMITS.bulk;

  /** What the field shows, brought into range; `count` when nothing usable is typed. */
  const typedCount = () => {
    const n = Math.round(Number(draft));
    return draft !== null && draft.trim() !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : count;
  };

  const generate = () => {
    if (!plan.ok) return;
    // Use the number on screen: typing 600 used to make 60 while the field still said 600.
    const n = typedCount();
    if (n !== count) onCountChange(n);
    setDraft(null);
    setList(generateMany(plan, n, cryptoRng));
  };

  return (
    <section className="rounded-2xl border bg-card p-5" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-base font-semibold">
        Bulk generate
      </h2>
      <p translate="no" className="mt-1 text-sm text-muted-foreground">
        {t("Up to {max} at once, using the settings above. Nothing is saved until you copy or download.", { max })}
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor={id} className="text-sm font-medium">
            How many
          </Label>
          <Input
            id={id}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            value={draft ?? String(count)}
            onChange={(e) => {
              setDraft(e.target.value);
              const n = Number(e.target.value);
              if (e.target.value.trim() !== "" && Number.isInteger(n) && n >= min && n <= max) onCountChange(n);
            }}
            onBlur={() => {
              const n = typedCount();
              if (n !== count) onCountChange(n);
              setDraft(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") generate();
            }}
            className="mt-1.5 h-9 w-24 font-mono tabular"
          />
        </div>
        <Button onClick={generate} disabled={!plan.ok} size="lg">
          <ListPlus /> <span translate="no">{t("Generate {count}", { count })}</span>
        </Button>
      </div>

      {list.length > 0 && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span translate="no" className="text-sm font-medium tabular" data-testid="bulk-count">
              {t("{count} generated", { count: list.length })}
            </span>
            <div className="flex flex-wrap gap-1.5">
              <Button variant="outline" size="sm" onClick={() => copySecret(list.join("\n"), clearSeconds, list.length)}>
                <Copy /> Copy all
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  downloadText(`keysmith-${stamp()}.txt`, toTxt(list), "text/plain");
                  toast.success(<Notice message="Saved as a text file" />);
                }}
              >
                <Download /> .txt
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  downloadText(`keysmith-${stamp()}.csv`, toCsv(list), "text/csv");
                  toast.success(<Notice message="Saved as a CSV file" />);
                }}
              >
                <Download /> .csv
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setList([])}>
                <Trash2 /> Clear
              </Button>
            </div>
          </div>
          {reveal ? (
            <textarea
              readOnly
              value={list.join("\n")}
              rows={Math.min(list.length, 10)}
              wrap="off"
              spellCheck={false}
              translate="no"
              dir="ltr"
              aria-label={t("Generated list")}
              className="secret mt-2 block w-full resize-y rounded-xl border bg-muted/40 p-3 text-sm leading-relaxed whitespace-pre outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              style={{ wordBreak: "normal", overflowWrap: "normal" }}
            />
          ) : (
            <p className="mt-2 rounded-xl border bg-muted/40 p-3 text-sm text-muted-foreground">
              The list is hidden. Use the eye button above to show it; copying and downloading work either way.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
