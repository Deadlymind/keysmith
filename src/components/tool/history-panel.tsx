"use client";

import { Copy, History, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MODES, type Mode } from "@/lib/keysmith/generate";
import { formatBits } from "@/lib/keysmith/strength";
import { SecretText } from "./secret-text";

export interface HistoryItem {
  id: number;
  value: string;
  mode: Mode;
  bits: number;
  /** Clock time it was generated, already formatted. */
  time: string;
}

/** Earlier results from this visit. They are kept in memory and vanish when the page is closed or reloaded. */
export function HistoryPanel({
  items,
  reveal,
  onCopy,
  onRemove,
  onClear,
}: {
  items: HistoryItem[];
  reveal: boolean;
  onCopy: (value: string) => void;
  onRemove: (id: number) => void;
  onClear: () => void;
}) {
  return (
    <section className="rounded-2xl border bg-card p-5" aria-labelledby="history-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="history-title" className="flex items-center gap-2 text-base font-semibold">
            <History className="size-4 text-brand-ink" /> Session history
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Kept in this tab&apos;s memory only. Never saved, gone when you reload or leave.</p>
        </div>
        <Button variant="outline" size="sm" onClick={onClear} disabled={items.length === 0}>
          <Trash2 /> Clear history
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed p-4 text-sm text-muted-foreground" data-testid="history-empty">
          Nothing yet. Passwords you copied, or looked at for a moment before generating another, appear here.
        </p>
      ) : (
        <ul className="mt-4 max-h-80 divide-y overflow-y-auto rounded-xl border" data-testid="history-list">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <SecretText value={item.value} reveal={reveal} className="text-sm" />
                <div className="text-xs text-muted-foreground tabular">
                  {item.time} · {MODES.find((m) => m.id === item.mode)?.label} · {formatBits(item.bits)} bits
                </div>
              </div>
              <Button variant="ghost" size="icon-sm" aria-label="Copy this password" onClick={() => onCopy(item.value)}>
                <Copy />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Remove from history" onClick={() => onRemove(item.id)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
