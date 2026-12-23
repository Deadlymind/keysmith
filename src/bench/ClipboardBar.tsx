"use client";

import { Timer } from "lucide-react";
import { useEffect } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { cancelClear, clearNow, type PendingClear, usePendingClear, watchCopies } from "./clipboard";

/** What will happen, and when. A page can only clear the clipboard while somebody looks at it, and in some browsers only with a click. */
function promise({ remaining: seconds, byClick, waiting }: PendingClear): string {
  if (waiting === "focus" && !byClick) return t("Time is up. The clipboard will be cleared as soon as this tab is active again.");
  if (waiting) return t("Time is up. Your browser only allows this after a click: the clipboard will be cleared on your next click or key press.");
  if (byClick) return t("After {seconds} s, your next click on this page clears the clipboard", { seconds });
  return t("Clears the clipboard in {seconds} s, or later when you are back on this tab", { seconds });
}

/** Counts down to the moment when the copied secret leaves the clipboard. */
export function ClipboardBar() {
  useLocale();
  const pending = usePendingClear();
  useEffect(watchCopies, []);
  if (!pending) return null;
  return (
    <div className="clipboard-bar" data-clipboard-bar="">
      <Timer size={18} aria-hidden="true" />
      <span role={pending.waiting ? "status" : undefined}>{promise(pending)}</span>
      <button type="button" className="plain" onClick={() => void clearNow(true)}>
        Clear now
      </button>
      <button type="button" className="plain" onClick={cancelClear}>
        Keep it
      </button>
    </div>
  );
}
