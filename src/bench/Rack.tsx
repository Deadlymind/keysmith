"use client";

import type { ReactNode } from "react";
import type { Mode } from "@/engine/settings";
import { SHAPES } from "@/key/units";
import { Silhouette } from "./Silhouette";
import "./bench.css";

const NAMES: Record<Mode, string> = { password: "Password", passphrase: "Passphrase", pin: "PIN", pronounceable: "Pronounceable", pattern: "Pattern", secret: "Secrets for code" };

/** The rail where the keys hang. The one that lies on the bench has left its outline behind. */
export function Rack({ modes, mode, onChange, children }: { modes: readonly Mode[]; mode: Mode | null; onChange: (mode: Mode) => void; children?: ReactNode }) {
  return (
    <fieldset className="rack">
      <legend className="aloud">What to generate</legend>
      <div className="rail">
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
