"use client";

import type { Segment, SegmentKind } from "@/engine/analyze";
import { bitUnit, formatBits } from "@/engine/strength";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Secret } from "./Secret";

const KINDS: Record<SegmentKind, string> = {
  dictionary: "Word",
  wordlike: "Like a word",
  sequence: "Sequence",
  keyboard: "Keyboard run",
  repeat: "Repeat",
  date: "Date",
  year: "Year",
  random: "No pattern",
};

/** What was recognised. The repeated text itself never becomes part of a translation key. */
function Note({ segment }: { segment: Segment }) {
  if (segment.kind !== "repeat") return t(segment.note);
  if (!segment.repeat) return null;
  const { single, unit, count } = segment.repeat;
  if (single) return t("one character repeated {count} times", { count });
  const [before, after] = t("“{unit}” repeated {count} times", { count }).split("{unit}");
  return (
    <>
      {before}
      <bdi dir="ltr">{unit}</bdi>
      {after}
    </>
  );
}

/** The password as a guessing program takes it apart. */
export function Parts({ segments, reveal }: { segments: readonly Segment[]; reveal: boolean }) {
  const lang = useLocale();
  return (
    <ul className="parts" translate="no" data-testid="checker-segments">
      {segments.map((segment) => (
        <li key={`${segment.start}-${segment.end}`} data-found={segment.kind !== "random" || undefined}>
          <Secret text={segment.text} reveal={reveal} />
          <span className="parts-kind">
            <strong>{t(KINDS[segment.kind])}</strong>
            {reveal || segment.kind !== "repeat" ? (
              <span>
                <Note segment={segment} />
              </span>
            ) : null}
          </span>
          <span className="parts-bits">
            {formatBits(segment.bits, lang)} {bitUnit(segment.bits, lang)}
          </span>
        </li>
      ))}
    </ul>
  );
}
