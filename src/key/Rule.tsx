"use client";

import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useRef } from "react";
import { along, countAt, type Layout, type Scale, WORD_ROW } from "./layout";

export interface Slider {
  scale: Scale;
  value: number;
  /** What is counted, for example "Length". */
  label: string;
  /** The number with its unit. */
  text: string;
  /** From this length on the key deserves another word: "Strong" from 11 characters. */
  marks: readonly { count: number; label: string }[];
  /** There is a key that has earned one of these words. */
  rated: boolean;
  /** What the site accepts, if it said so. */
  allowed: { min: number; max: number } | null;
  onChange: (count: number) => void;
  /** The same number as a field to type into. */
  field?: ReactNode;
}

const units = (value: number): string => `calc(var(--u) * ${Math.round(value * 100) / 100})`;

/** Numbers on the ruler: the round ones first, and only where there is room. */
function numbersOn({ min, max }: Scale, place: (count: number) => number, room: number): number[] {
  const chosen: number[] = [];
  const all = Array.from({ length: max - min + 1 }, (_, index) => min + index);
  for (const count of [max, 8, 16, 24, 32, 4, 12, 20, 64, 48, 40, 96, 80, 10, 6, min, ...all]) {
    if (count < min || count > max || chosen.includes(count)) continue;
    if (chosen.every((other) => Math.abs(place(other) - place(count)) >= room)) chosen.push(count);
  }
  return chosen;
}

/** The ruler at the edge of the bench, and the stop that sets how long the key is cut. */
export function Rule({ layout, slider, hostRef }: { layout: Layout; slider: Slider; hostRef: RefObject<HTMLDivElement | null> }) {
  const { scale, value, label, text, marks, rated, allowed, onChange, field } = slider;
  const { size, width, x, y, half, hanging, height, floor } = layout;
  const { min, max } = allowed ?? scale;
  const wide = size === "wide";
  const grip = useRef<HTMLDivElement>(null);
  /** Distance between the pointer and the end of the key, while it is held. */
  const held = useRef<number | null>(null);

  const placeOf = (count: number) => (hanging ? count * WORD_ROW : along(count, scale, size));
  const percent = (place: number) => `${(((x + place) / width) * 100).toFixed(3)}%`;
  const turn = (count: number) => {
    const next = Math.min(max, Math.max(min, count));
    if (next !== value) onChange(next);
  };
  const pointed = (event: PointerEvent) => {
    const box = hostRef.current?.querySelector(".board")?.getBoundingClientRect();
    if (!box) return 0;
    const unit = box.width / width;
    return hanging ? (event.clientY - box.top) / unit - y : (event.clientX - box.left) / unit - x;
  };
  const move = (place: number) => turn(hanging ? Math.round(place / WORD_ROW) : countAt(place, scale, size));
  const press = (event: PointerEvent, jump: boolean) => {
    if (event.button !== 0) return;
    const place = pointed(event);
    held.current = jump ? 0 : place - placeOf(value);
    grip.current?.setPointerCapture(event.pointerId);
    grip.current?.focus({ preventScroll: true });
    event.preventDefault();
    if (jump) move(place);
  };
  const release = () => {
    held.current = null;
  };
  const type = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const big = Math.max(1, Math.round((scale.knee - scale.min) / 5));
    const down = hanging ? 1 : -1;
    const next = ({ ArrowRight: value + 1, ArrowLeft: value - 1, ArrowDown: value + down, ArrowUp: value - down, PageUp: value + big, PageDown: value - big, Home: min, End: max } as Record<string, number | undefined>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    turn(next);
  };

  const stop = (
    <div
      ref={grip}
      className="stop"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={text}
      aria-orientation={hanging ? "vertical" : "horizontal"}
      data-hanging={hanging || undefined}
      style={hanging ? { insetBlockStart: units(y + placeOf(value)), insetInlineStart: units(x) } : ({ insetInlineStart: percent(placeOf(value)), "--rise": units(height - y + half), "--bar": units(height - floor) } as CSSProperties)}
      onKeyDown={type}
      onPointerDown={(event) => {
        event.stopPropagation();
        press(event, false);
      }}
      onPointerMove={(event) => {
        if (held.current !== null) move(pointed(event) - held.current);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className="stop-tag" aria-hidden="true">
        {value}
      </span>
    </div>
  );

  if (hanging) {
    return (
      <div className="hang-rule" style={{ height: units(height) }}>
        {Array.from({ length: value - scale.min + 1 }, (_, index) => scale.min + index).map((count) => {
          const mark = marks.find((one) => one.count === count);
          return (
            <span key={count} aria-hidden="true" className="hang-tick" data-now={count === value || undefined} style={{ insetBlockStart: units(y + placeOf(count)) }}>
              {mark ? mark.label : null}
            </span>
          );
        })}
        {stop}
        {field ? <div className="hang-field">{field}</div> : null}
      </div>
    );
  }

  // The rating of this key is always named, even where that takes the room of its neighbours.
  const starts = marks.map((mark) => placeOf(Math.max(scale.min, mark.count)));
  const now = rated ? marks.findLastIndex((mark) => value >= mark.count) : -1;
  const room = wide ? 130 : 76;
  const flipped = now >= 0 && x + starts[now] + room > width;
  const taken = now < 0 ? [0, 0] : flipped ? [starts[now] - 2 * room, starts[now]] : [starts[now], starts[now] + room];
  const zones = marks.flatMap(({ count, label }, index) => {
    const start = starts[index];
    if (index !== now && start > taken[0] && start < taken[1]) return [];
    const end = `calc(100% - ${percent(starts[index + 1] ?? placeOf(scale.max) + (wide ? 44 : 20))})`;
    const back = index === now && flipped;
    const style = back ? { insetInlineEnd: `calc(100% - ${percent(start)})` } : { insetInlineStart: percent(start), insetInlineEnd: end };
    return [{ count, label, style, state: index !== now ? undefined : back ? "back" : "on" }];
  });
  return (
    <div className="rule" onPointerDown={(event) => press(event, true)}>
      <svg viewBox={`0 0 ${width} 20`} preserveAspectRatio="none" aria-hidden="true">
        {/* It runs on to the edge of the bench, however much wider than the drawing that is. */}
        <path d={`M${x} 1H${width + 1200}`} />
        {Array.from({ length: scale.max - scale.min + 1 }, (_, index) => scale.min + index).map((count) => (
          <path key={count} d={`M${(x + placeOf(count)).toFixed(1)} 0V${count % 4 === 0 ? 14 : 8}`} />
        ))}
      </svg>
      {allowed ? <span className="rule-allowed" aria-hidden="true" style={{ insetInlineStart: percent(placeOf(min)), insetInlineEnd: `calc(100% - ${percent(placeOf(max))})` }} /> : null}
      {numbersOn(scale, placeOf, wide ? 58 : 34).map((count) => (
        <span key={count} className="rule-number" aria-hidden="true" data-near={Math.abs(placeOf(count) - placeOf(value)) < (wide ? 54 : 32) || undefined} style={{ insetInlineStart: percent(placeOf(count)) }}>
          {count}
        </span>
      ))}
      {zones.map(({ count, label: name, style, state }) => (
        <span key={count} className="rule-zone" aria-hidden="true" data-now={state} style={style}>
          <i />
          <span>{name}</span>
        </span>
      ))}
      {field ? (
        // Typing a number is not a click on the ruler.
        <div className="rule-field" onPointerDown={(event) => event.stopPropagation()}>
          {field}
        </div>
      ) : null}
      {stop}
    </div>
  );
}
