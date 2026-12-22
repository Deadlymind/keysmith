"use client";

import { Timer } from "lucide-react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { cancelClear, clearNow, usePendingClear } from "./clipboard";

/** Counts down to the moment when the copied secret leaves the clipboard. */
export function ClipboardBar() {
  useLocale();
  const pending = usePendingClear();
  if (!pending) return null;
  const text = {
    focus: t("Time is up. The clipboard will be cleared as soon as this tab is active again."),
    gesture: t("Time is up. Your browser only allows this after a click: the clipboard will be cleared on your next click or key press."),
    none: t("Clipboard will be cleared in {seconds} s", { seconds: pending.remaining }),
  }[pending.waiting ?? "none"];
  return (
    <div className="clipboard-bar" data-clipboard-bar="">
      <Timer size={18} aria-hidden="true" />
      <span role={pending.waiting ? "status" : undefined}>{text}</span>
      <button type="button" className="plain" onClick={() => void clearNow(true)}>
        Clear now
      </button>
      <button type="button" className="plain" onClick={cancelClear}>
        Keep it
      </button>
    </div>
  );
}
