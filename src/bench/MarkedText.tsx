"use client";

import { type ReactNode, useId } from "react";
import type { Span } from "@/engine/rules";

/** A field to write in, with some passages highlighted. The highlighting lies behind the text and wraps exactly like it. */
export function MarkedText({ label, quiet, value, spans, placeholder, max, onChange, describedBy }: { label: string; quiet?: boolean; value: string; spans: readonly Span[]; placeholder?: string; max: number; onChange: (value: string) => void; describedBy?: string }) {
  const id = useId();
  const parts: ReactNode[] = [];
  let at = 0;
  for (const { from, to } of [...spans].sort((a, b) => a.from - b.from)) {
    if (to <= at) continue;
    const start = Math.max(at, from);
    parts.push(value.slice(at, start), <mark key={start}>{value.slice(start, to)}</mark>);
    at = to;
  }
  parts.push(value.slice(at));
  // The rules may be in another language than the page. An empty field shows its example the way the page reads.
  const dir = value ? "auto" : undefined;
  return (
    <div className="marked">
      <label htmlFor={id} className={quiet ? "aloud" : undefined}>
        {label}
      </label>
      <div className="marked-field" data-user-content="">
        <div aria-hidden="true" dir={dir}>
          {parts}
          {"\n"}
        </div>
        <textarea id={id} dir={dir} value={value} maxLength={max} placeholder={placeholder} spellCheck={false} aria-describedby={describedBy} onChange={(event) => onChange(event.target.value)} />
      </div>
    </div>
  );
}
