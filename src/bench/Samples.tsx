"use client";

import { useState } from "react";
import { useLocale } from "@/use-locale";

const SAMPLES = ["Summer2026!", "P@ssw0rd123", "qwertyuiop"];
/** What the home page begins with. */
export const FIRST_SAMPLE = SAMPLES[0];

/**
 * A password to look at. The samples are there to be read; what somebody types themselves is
 * covered until they ask to see it.
 */
export function useTyped(initial: () => string) {
  const [value, setValue] = useState(initial);
  const [reveal, setReveal] = useState(() => SAMPLES.includes(value));
  return {
    value,
    reveal,
    setReveal,
    type: (next: string) => {
      if (SAMPLES.includes(value)) setReveal(false);
      setValue(next);
    },
    pick: (sample: string) => {
      setValue(sample);
      setReveal(true);
    },
  };
}

/** Three passwords that look better than they are. */
export function Samples({ value, onPick }: { value: string; onPick: (sample: string) => void }) {
  useLocale();
  return (
    <div className="samples">
      <span id="samples">Or try one of these</span>
      <div role="group" aria-labelledby="samples">
        {SAMPLES.map((sample) => (
          <button key={sample} type="button" className="btn small mono" dir="ltr" translate="no" aria-pressed={value === sample} onClick={() => onPick(sample)}>
            {sample}
          </button>
        ))}
      </div>
    </div>
  );
}
