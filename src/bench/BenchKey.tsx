"use client";

import { useMemo } from "react";
import { bitUnit, formatBits } from "@/engine/strength";
import { t } from "@/i18n";
import { Stage } from "@/key/Stage";
import { dimplesFor, SHAPES, unitsOf } from "@/key/units";
import { useLocale } from "@/use-locale";
import { NumberField } from "./controls";
import { dialOf, marksOf, scaleFor } from "./dial";
import { lengthOf, Secret } from "./Secret";
import type { Bench } from "./useBench";

const NOTHING: readonly number[] = [];

/** The key of a bench with its ruler, and the same secret as text for screen readers. */
export function BenchKey({ bench, alive }: { bench: Bench; alive: boolean }) {
  const lang = useLocale();
  const { settings, cut, habits, plan } = bench;
  const { mode } = settings;
  const isFile = mode === "secret" && (settings.secret.kind === "env" || cut.pair !== null || cut.waiting);
  const units = useMemo(() => (isFile ? [] : unitsOf(mode, cut.pieces, cut.bits)), [isFile, mode, cut]);
  const dimples = useMemo(() => (mode === "secret" ? dimplesFor(cut.text, cut.pair ? 256 : cut.bits) : undefined), [mode, cut]);
  const marks = useMemo(() => marksOf(settings), [settings]);
  const dial = dialOf(settings);
  const hidden = plan !== null && !plan.ok;
  // A file is as long as a key of 32 bytes, a pattern as long as its text.
  const count = mode === "passphrase" ? settings.passphrase.words : mode === "secret" ? (dial?.value ?? 32) : (dial?.value ?? (units.length || 14));

  return (
    <>
      <Stage
        shape={SHAPES[mode]}
        units={units}
        dimples={dimples ?? (alive ? undefined : NOTHING)}
        count={count}
        scale={scaleFor(settings)}
        reveal={habits.reveal}
        stamp={cut.text && !hidden ? { value: formatBits(cut.bits, lang), unit: bitUnit(cut.bits, lang) } : null}
        slider={
          dial && {
            scale: dial.scale,
            value: dial.value,
            label: dial.label,
            text: dial.text,
            allowed: dial.allowed,
            marks: marks.map((mark) => ({ count: mark.count, label: t(mark.label) })),
            rated: !hidden,
            onChange: bench.turn,
            field: <NumberField label={dial.label} value={dial.value} min={dial.allowed?.min ?? dial.scale.min} max={dial.allowed?.max ?? dial.scale.max} onChange={bench.turn} />,
          }
        }
      />
      {/* Files stand below the key as they are. */}
      {cut.text && !isFile ? (
        <p className="aloud" data-testid="secret">
          <span>{t("Generated secret")}</span> <Secret text={cut.text} reveal={habits.reveal}>{cut.text}</Secret>
          <span data-testid="secret-length">{lengthOf(cut.text)}</span>
        </p>
      ) : null}
    </>
  );
}
