"use client";

import { type ClipboardEvent, type CSSProperties, useId, useMemo, useRef } from "react";
import { type Layout, layoutOf, type Scale, type Size } from "./layout";
import { CUTTER, dotsOf, outline, pinsOf } from "./outline";
import { Rule, type Slider } from "./Rule";
import { dimplesOf, holesOf, type Shape, stampOf } from "./shape";
import type { Unit } from "./units";
import { useCutting } from "./useCutting";
import "./key.css";

export interface StageProps {
  shape: Shape;
  /** What stands on the key. Empty: a blank that has not been cut yet. */
  units: readonly Unit[];
  /** Cuts that belong to no character: the dimples of a key for machines. */
  dimples?: readonly number[];
  /** How many units there will be, for the blank. */
  count: number;
  scale: Scale;
  reveal: boolean;
  /** Stamped into the bow. */
  stamp: { value: string; unit: string } | null;
  slider: Slider | null;
}

const units = (value: number): string => `calc(var(--u) * ${Math.round(value * 100) / 100})`;

/** Top of a letter's box to its baseline, and the height of the box, in the typeface for secrets. */
const ASCENT = 0.95;
const BODY = 1.24;

/**
 * The characters on their pins. Both sides of a key are one text in two rows, with the key in the gap
 * between them. The rows are no higher than their letters: tall lines would lie over the rail above,
 * unseen, and catch every click that is meant for it.
 */
function Standing({ layout, list, reveal, words }: { layout: Layout; list: readonly Unit[]; reveal: boolean; words: boolean }) {
  const { x, y, half, deepest, gap, font, slot, perSide, hanging } = layout;
  const out = half + gap + (words ? deepest : 0);
  const upper = y - out - font * 0.22;
  const lower = y + out + font * 0.72;
  const style: CSSProperties = hanging
    ? { insetInlineStart: units(x + out), insetBlockStart: units(y), width: units(layout.width - x - out), fontSize: units(font), lineHeight: units(slot) }
    : { insetInlineStart: units(x), insetBlockStart: units(upper - ASCENT * font), width: units(perSide * slot + 0.4), fontSize: units(font), lineHeight: BODY, rowGap: units(lower - upper - BODY * font) };
  return (
    <p className="standing" style={style} aria-hidden="true" translate="no" data-user-content="" data-words={words || undefined}>
      {list.map((unit, index) => (
        <span key={index} data-unit="" data-kind={unit.kind} style={hanging ? undefined : { width: units(slot) }}>
          {reveal ? unit.text : "•".repeat(Array.from(unit.text).length)}
          {unit.after ? <i>{reveal ? unit.after : "•".repeat(unit.after.length)}</i> : null}
        </span>
      ))}
    </p>
  );
}

function Drawing({ size, shape, units: list, dimples, count, reveal, stamp, slider, scale }: StageProps & { size: Size }) {
  const id = useId();
  const host = useRef<HTMLDivElement>(null);
  const words = shape === "lever";
  const longest = words ? Math.max(0, ...list.map((unit) => unit.text.length + unit.after.length)) : 0;
  const layout = useMemo(() => layoutOf(size, { shape, count, scale, longest }), [size, shape, count, scale, longest]);
  const cuts = useMemo(() => dimples ?? list.flatMap((unit) => unit.cuts), [dimples, list]);
  useCutting(host, layout, shape, cuts);

  const { width, height, x, y, half, length, hanging, bow, sides, text } = layout;
  const turn = hanging ? " rotate(90)" : "";
  const k = size === "wide" ? 1 : 0.5;
  // On a phone the bow reaches beyond the edge of the screen. Its hole and its number stay inside.
  const inwards = size === "slim" && !hanging ? 0.28 : 0;
  const plate = stampOf(shape, bow).x + inwards * 0.2 * bow;
  const number = bow * (words ? 0.23 : 0.29) * (stamp && stamp.value.length > 3 ? 0.8 : 1);
  const grooveY = sides === 2 ? 0 : half * 0.52;
  const face = `translate(${x} ${y})${turn}`;
  const standing = list.length > 0 && text === "standing";
  const block = list.length > 0 && text === "block";

  return (
    <div className="drawing" data-size={size} ref={host} style={{ "--units": width } as CSSProperties}>
      {block ? (
        <p className="block-text" aria-hidden="true" translate="no" data-user-content="">
          {reveal
            ? list.map((unit, index) => (
                <span key={index} data-kind={unit.kind}>
                  {unit.text}
                </span>
              ))
            : "•".repeat(list.length)}
        </p>
      ) : null}
      <div className="board" style={{ height: units(height) }}>
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="key-svg" style={{ strokeWidth: 4 * k }}>
          <defs>
            <path id={id} data-face="" d={outline(layout, shape, cuts)} />
          </defs>
          <use href={`#${id}`} className="key-shadow" transform={`translate(${x + 9 * k} ${y + 13 * k})${turn}`} />
          <use href={`#${id}`} className="key-edge" transform={`translate(${x + 3 * k} ${y - 7 * k})${turn}`} />
          <use href={`#${id}`} className="key-face" transform={face} />
          <g transform={face}>
            <path d={holesOf(shape, bow, inwards)} className="key-hole" />
            {shape === "dimple"
              ? dimplesOf(cuts, length, half).map((dimple, index) => (
                  <g key={index}>
                    <circle cx={dimple.x} cy={dimple.y} r={dimple.r} className="key-groove-fill" />
                    <circle cx={dimple.x} cy={dimple.y + dimple.r * 0.2} r={dimple.r * 0.72} className="key-light-fill" />
                  </g>
                ))
              : null}
            {words || shape === "dimple" ? null : (
              <>
                <path d={`M${12 * k} ${grooveY}H${length - half * 0.2}`} className="key-groove" strokeWidth={half * 0.16} />
                <path d={`M${12 * k} ${grooveY + half * 0.1}H${length - half * 0.2}`} className="key-light" strokeWidth={half * 0.05} />
              </>
            )}
            {cuts.length === 0 ? <path d={dotsOf(layout, shape)} className="key-pins" /> : null}
            {standing && !words ? <path data-pins="" d={pinsOf(layout, cuts)} className="key-pins" /> : null}
            <g data-cutter="" visibility="hidden" className="key-cutter">
              <path d={CUTTER} />
              <circle r="9" />
            </g>
          </g>
          {stamp ? (
            <g transform={hanging ? `translate(${x} ${y + plate})` : `translate(${x + plate} ${y})`} className="key-stamp">
              <text y={number * 0.16} fontSize={number}>
                {stamp.value}
              </text>
              <text y={number * 0.62} fontSize={number * 0.42}>
                {stamp.unit}
              </text>
            </g>
          ) : null}
        </svg>
        {standing ? <Standing layout={layout} list={list} reveal={reveal} words={words} /> : null}
      </div>
      {slider ? <Rule layout={layout} slider={slider} hostRef={host} /> : null}
    </div>
  );
}

/** The characters stand in several lines on the bench, but the secret has none. */
function copyInOneLine(event: ClipboardEvent) {
  const text = window.getSelection()?.toString();
  if (!text) return;
  event.clipboardData.setData("text/plain", text.replace(/[\r\n]+/g, ""));
  event.preventDefault();
}

/** The key on the bench, drawn once for large screens and once for phones. CSS shows the right one. */
export function Stage(props: StageProps) {
  return (
    <div className="stage" dir="ltr" data-secret="" onCopy={copyInOneLine}>
      <Drawing size="wide" {...props} />
      <Drawing size="slim" {...props} />
    </div>
  );
}
