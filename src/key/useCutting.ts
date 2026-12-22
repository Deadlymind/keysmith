"use client";

import { type RefObject, useLayoutEffect, useRef } from "react";
import type { Layout } from "./layout";
import { outline, pinsOf, stepsOf } from "./outline";
import type { Shape } from "./shape";

/** Milliseconds to change one key into the next, and for the very first one from shoulder to tip. */
const RECUT = 240;
const FIRST = { start: 120, run: 620, each: 170 };
const ease = (share: number) => 1 - (1 - Math.min(1, Math.max(0, share))) ** 3;

/**
 * Cuts the key. New teeth grow out of the old ones, and while they do, the characters are pushed
 * out of line by their pins: they stand straight again when every cut has the right depth. The
 * very first key is cut from the shoulder to the tip.
 *
 * React always renders the finished key. This only plays the way there, so an interrupted or
 * switched-off movement leaves the right picture.
 */
export function useCutting(hostRef: RefObject<HTMLDivElement | null>, layout: Layout, shape: Shape, cuts: readonly number[]): void {
  const shown = useRef<readonly number[]>([]);
  useLayoutEffect(() => {
    const element = hostRef.current;
    if (!element) return;
    const before = shown.current;
    const face = element.querySelector<SVGPathElement>("[data-face]");
    const pins = element.querySelector<SVGPathElement>("[data-pins]");
    const cutter = element.querySelector<SVGGElement>("[data-cutter]");
    const letters = [...element.querySelectorAll<HTMLElement>("[data-unit]")];
    const steps = stepsOf(shape);
    const standing = layout.text === "standing" && steps === 1;

    const paint = (now: readonly number[]) => {
      const lift = (index: number) => (now[index] - cuts[index]) * layout.deepest * (layout.sides === 2 && index >= layout.perSide ? -1 : 1);
      face?.setAttribute("d", outline(layout, shape, now));
      if (!standing) return;
      pins?.setAttribute("d", pinsOf(layout, now, lift));
      const unit = element.clientWidth / layout.width;
      letters.forEach((letter, index) => {
        letter.style.translate = `0 ${(lift(index) * unit).toFixed(2)}px`;
      });
    };
    // Also what a movement that was interrupted, perhaps on a key of another shape, has left behind.
    const tidy = () => {
      cutter?.setAttribute("visibility", "hidden");
      for (const letter of letters) {
        letter.removeAttribute("data-late");
        letter.style.translate = "";
      }
    };
    const settle = () => {
      shown.current = cuts;
      paint(cuts);
      tidy();
    };
    tidy();

    // Hidden by the other size, nothing to cut, or somebody who asked for less movement.
    if (element.offsetParent === null || cuts.length === 0 || shape === "dimple" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      settle();
      return;
    }
    const first = before.length === 0;
    const from = cuts.map((_, index) => before[index] ?? 0);
    const columns = Math.max(1, layout.perSide * steps);
    const delay = (index: number) => (first ? FIRST.start + ((index % columns) * FIRST.run) / columns : 0);
    const each = first ? FIRST.each : RECUT;
    const total = first ? FIRST.start + FIRST.run + FIRST.each : RECUT;
    const started = performance.now();
    let frame = 0;
    const step = (time: number) => {
      const passed = Math.max(0, time - started);
      if (passed >= total) {
        settle();
        return;
      }
      const now = cuts.map((cut, index) => from[index] + (cut - from[index]) * ease((passed - delay(index)) / each));
      shown.current = now;
      paint(now);
      if (first) {
        letters.forEach((letter, index) => {
          letter.toggleAttribute("data-late", passed < delay(index * steps));
        });
        const share = Math.min(1, Math.max(0, (passed - FIRST.start) / FIRST.run));
        const scale = layout.size === "wide" ? 1 : 0.5;
        const place = `translate(${(share * layout.length).toFixed(1)} ${(-layout.half - 6 * scale).toFixed(1)}) rotate(${(passed * 0.9).toFixed(0)}) scale(${scale})`;
        cutter?.setAttribute("visibility", share > 0 && share < 1 ? "visible" : "hidden");
        cutter?.setAttribute("transform", place);
      }
      frame = requestAnimationFrame(step);
    };
    step(started);
    return () => cancelAnimationFrame(frame);
  }, [hostRef, layout, shape, cuts]);
}
