"use client";

import { type ReactNode, useEffect, useRef } from "react";
import type { Mode } from "@/engine/settings";
import { SHAPES } from "@/key/units";
import { Silhouette } from "./Silhouette";
import "./bench.css";

const NAMES: Record<Mode, string> = { password: "Password", passphrase: "Passphrase", pin: "PIN", pronounceable: "Pronounceable", pattern: "Pattern", secret: "Secrets for code" };

/** The rail where the keys hang. The one that lies on the bench has left its outline behind. */
export function Rack({ modes, mode, onChange, children }: { modes: readonly Mode[]; mode: Mode | null; onChange: (mode: Mode) => void; children?: ReactNode }) {
  const rail = useRef<HTMLDivElement>(null);
  const seen = useRef(false);

  // On a phone the rail is longer than the screen: the chosen key comes into view.
  useEffect(() => {
    const hook = rail.current?.querySelector(".hook:has(input:checked), .hook[aria-current]");
    if (!rail.current || !hook) return;
    const [outer, inner] = [rail.current.getBoundingClientRect(), hook.getBoundingClientRect()];
    const smooth = seen.current && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    seen.current = true;
    if (inner.left >= outer.left + 20 && inner.right <= outer.right - 20) return;
    rail.current.scrollBy({ left: (inner.left + inner.right - outer.left - outer.right) / 2, behavior: smooth ? "smooth" : "instant" });
  }, [mode]);

  return (
    <fieldset className="rack">
      <legend className="aloud">What to generate</legend>
      <div ref={rail} className="rail">
        {modes.map((one) => (
          <label key={one} className="hook">
            <input type="radio" name="rack" value={one} checked={mode === one} onChange={() => onChange(one)} />
            <span className="hook-name">{NAMES[one]}</span>
            <Silhouette shape={SHAPES[one]} />
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  );
}
