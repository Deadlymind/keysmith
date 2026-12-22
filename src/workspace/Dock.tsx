"use client";

import { Check, Copy, Download, Eye, EyeOff, Redo2, RotateCw, Undo2 } from "lucide-react";
import { type RefObject, useEffect, useRef } from "react";
import { bitUnit, crackEstimates, formatBits, rateBits } from "@/engine/strength";
import { t } from "@/i18n";
import { Keys } from "@/kit";
import { useLocale } from "@/use-locale";
import { ClipboardBar } from "@/bench/ClipboardBar";
import { Powers } from "@/bench/Powers";
import { Secret } from "@/bench/Secret";
import type { Bench } from "@/bench/useBench";

/** The end of the page and the messages keep clear of the dock, whatever it shows at the moment. */
function useHeight(target: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const { style } = document.documentElement;
    const watcher = new ResizeObserver(() => style.setProperty("--dock-height", `${element.offsetHeight}px`));
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      style.removeProperty("--dock-height");
    };
  }, [target]);
}

/**
 * The edge of the bench. It stays at the bottom of the window, so copying is always in the same
 * place. When the key has been scrolled out of view, the secret comes along.
 */
export function Dock({
  bench,
  bits,
  away,
  reason,
  noted,
  onSave,
}: {
  bench: Bench;
  bits: number;
  away: boolean;
  /** Why there is nothing to copy. */
  reason: string | null;
  /** The reason stands above the key and can be seen there. */
  noted: boolean;
  onSave: () => void;
}) {
  const lang = useLocale();
  const edge = useRef<HTMLDivElement>(null);
  useHeight(edge);
  const { cut, habits, finished, copied } = bench;
  const { reveal } = habits;
  const show = reveal ? t("Hide the password") : t("Show the password");
  // The first line of a private key says nothing.
  const line = cut.pair ? "" : cut.text.trim().split("\n")[0];
  const [, , fast] = crackEstimates(bits, lang);
  return (
    <div className="dock" ref={edge}>
      <ClipboardBar />
      <div className="dock-bar">
        <button type="button" className="dock-button dock-new" onClick={bench.again} title={t("New key")}>
          <RotateCw size={20} aria-hidden="true" />
          <span>New key</span>
          <Keys combination="r" />
        </button>
        <button type="button" className="dock-button" aria-label={show} title={show} onClick={() => bench.setHabits({ reveal: !reveal })}>
          {reveal ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
        </button>
        <button type="button" className="dock-button" aria-label={t("Undo")} title={t("Undo")} disabled={!bench.canUndo} onClick={bench.undo}>
          <Undo2 size={20} aria-hidden="true" />
        </button>
        <button type="button" className="dock-button" aria-label={t("Redo")} title={t("Redo")} disabled={!bench.canRedo} onClick={bench.redo}>
          <Redo2 size={20} aria-hidden="true" />
        </button>
        <div className="dock-middle" data-away={away || undefined}>
          {reason ? (
            <p id="dock-reason" className={noted ? "aloud" : "dock-reason"} translate="no">
              {reason}
            </p>
          ) : away && line ? (
            <a href="#bench" className="dock-secret">
              <span className="aloud">Back to the key</span>
              <Secret text={line} reveal={reveal} />
              <span className="dock-rating" translate="no">
                {t(rateBits(bits).label)}, {formatBits(bits, lang)} {bitUnit(bits, lang)}
              </span>
            </a>
          ) : bits > 0 ? (
            <a href="#strength" className="dock-strength" translate="no">
              <strong>{t(rateBits(bits).label)}</strong>
              {/* Nobody keeps the hash of a private key in a database. */}
              {cut.pair ? null : (
                <span>
                  <Powers text={t("With a stolen database and a fast hash it lasts: {time}", { time: fast.text })} />
                </span>
              )}
            </a>
          ) : null}
        </div>
        <button type="button" className="dock-button" disabled={!finished} aria-describedby={reason ? "dock-reason" : undefined} onClick={onSave} title={t("Save as a file")}>
          <Download size={20} aria-hidden="true" />
          <span className="dock-word">Save</span>
        </button>
        <button type="button" className="tag" disabled={!finished} aria-describedby={reason ? "dock-reason" : undefined} onClick={bench.copy}>
          {copied ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
          <span>{copied ? "Copied" : "Copy"}</span>
          <Keys combination="c" />
        </button>
      </div>
    </div>
  );
}
