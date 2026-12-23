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
    const own = rail.current;
    if (!own) return;
    const bring = (behavior: ScrollBehavior) => {
      const hook = own.querySelector(".hook:has(input:checked), .hook[aria-current]");
      if (!hook) return;
      const [outer, inner] = [own.getBoundingClientRect(), hook.getBoundingClientRect()];
      if (inner.left >= outer.left + 20 && inner.right <= outer.right - 20) return;
      own.scrollBy({ left: (inner.left + inner.right - outer.left - outer.right) / 2, behavior });
    };
    bring(seen.current && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant");
    seen.current = true;
    // The names take another width in another language, and the typeface may come later than the page.
    const size = () => `${own.scrollWidth} ${own.clientWidth}`;
    let before = size();
    const watcher = new ResizeObserver(() => {
      if (before === size()) return;
      before = size();
      bring("instant");
    });
    for (const part of [own, ...own.children]) watcher.observe(part);
    return () => watcher.disconnect();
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
