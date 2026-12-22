"use client";

import { useMemo } from "react";
import { type Analysis, MAX_ANALYSED_LENGTH } from "@/engine/analyze";
import { bitUnit, formatBits } from "@/engine/strength";
import type { Scale } from "@/key/layout";
import { Stage } from "@/key/Stage";
import { unitsOfSegments } from "@/key/units";
import { useLocale } from "@/use-locale";

const SCALE: Scale = { min: 4, max: MAX_ANALYSED_LENGTH, knee: 24, share: 0.78 };

/** The key that a typed password would be cut into. What is easy to guess hardly leaves a mark. */
export function CheckKey({ analysis, reveal }: { analysis: Analysis; reveal: boolean }) {
  const lang = useLocale();
  const units = useMemo(() => unitsOfSegments(analysis.segments), [analysis]);
  return (
    <Stage
      shape="cylinder"
      units={units}
      count={units.length || 14}
      scale={SCALE}
      reveal={reveal}
      stamp={units.length > 0 ? { value: formatBits(analysis.bits, lang), unit: bitUnit(analysis.bits, lang) } : null}
      slider={null}
    />
  );
}
