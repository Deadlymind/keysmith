"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";

/**
 * Copying, plus the optional "clear the clipboard after N seconds" timer.
 *
 * The timer lives outside React so it keeps running when the user moves to another page of the
 * site. The copied value is held in memory only, for the comparison below, and dropped as soon as
 * the timer ends.
 */

export interface PendingClear {
  /** When the clipboard will be cleared (ms since epoch). */
  at: number;
  /** Seconds left, rounded up. */
  remaining: number;
  /**
   * Set when the time is up but the browser would not allow the write yet:
   * "focus" when this tab is in the background, "gesture" when the browser only lets a page
   * touch the clipboard in response to a click or key press (Firefox and Safari).
   */
  waiting: null | "focus" | "gesture";
}

let pending: PendingClear | null = null;
let copiedValue: string | null = null;
/** Counts what was copied, so that clearing one secret never takes the next one along. */
let copies = 0;
let timeout: ReturnType<typeof setTimeout> | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function emit(next: PendingClear | null) {
  pending = next;
  for (const listener of listeners) listener();
}

const onFocus = () => void clearNow(false);

/** Any click or key press in the page carries the permission the browser asked for. */
const onGesture = (event: Event) => {
  // The countdown bar has its own buttons; "Keep it" must not trigger the clear it cancels.
  if (event.target instanceof Element && event.target.closest("[data-clipboard-bar]")) return;
  void clearNow(true);
};

function stopTimers() {
  if (timeout) clearTimeout(timeout);
  if (ticker) clearInterval(ticker);
  timeout = null;
  ticker = null;
  window.removeEventListener("focus", onFocus);
  window.removeEventListener("pointerdown", onGesture, true);
  window.removeEventListener("keydown", onGesture, true);
}

function finish() {
  stopTimers();
  copiedValue = null;
  emit(null);
}

async function writeToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (text === "") return false;
    // The async API can be unavailable (insecure context, denied permission): fall back to a hidden field.
    const focused = document.activeElement;
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
    return ok;
  }
}

/** True when the clipboard is known to hold something other than what Keysmith copied. */
async function clipboardWasReplaced(expected: string): Promise<boolean> {
  try {
    // Only look when the browser already allows it. Asking would show a permission prompt.
    const status = await navigator.permissions.query({ name: "clipboard-read" as PermissionName });
    if (status.state !== "granted") return false;
    return (await navigator.clipboard.readText()) !== expected;
  } catch {
    return false;
  }
}

/**
 * Clears the clipboard and ends the countdown. `fromGesture` says the call comes straight from a
 * click or key press, which is the moment every browser allows a clipboard write.
 */
export async function clearNow(fromGesture = true): Promise<void> {
  const expected = copiedValue;
  if (expected === null) return;
  const mine = copies;
  stopTimers();
  if (!document.hasFocus()) {
    // Browsers only let the focused tab write to the clipboard. Finish the job when the user returns.
    window.addEventListener("focus", onFocus);
    if (pending) emit({ ...pending, remaining: 0, waiting: "focus" });
    return;
  }
  const replaced = await clipboardWasReplaced(expected);
  if (mine !== copies) return;
  if (replaced) {
    finish(); // the user copied something else since: leave it alone
    return;
  }
  const cleared = (await writeToClipboard("")) || (await writeToClipboard(" "));
  if (mine !== copies) return;
  if (cleared) {
    finish();
    toast.info(t("Clipboard cleared"), { id: "copied" });
    return;
  }
  if (!fromGesture) {
    // Refused because nothing was clicked. The next click or key press in this tab will do it.
    window.addEventListener("pointerdown", onGesture, true);
    window.addEventListener("keydown", onGesture, true);
    if (pending) emit({ ...pending, remaining: 0, waiting: "gesture" });
    return;
  }
  finish();
  toast.warning(t("Could not clear the clipboard. Copy something else to replace the password."), { id: "copied" });
}

/** Stops the countdown and leaves the clipboard as it is. */
export function cancelClear(): void {
  finish();
}

/**
 * Copies a secret. With `clearAfterSeconds` above zero the clipboard is emptied after that time,
 * unless the user has copied something else in the meantime (where the browser lets us tell).
 */
export async function copySecret(text: string, clearAfterSeconds: number, message = t("Copied to clipboard")): Promise<boolean> {
  const ok = await writeToClipboard(text);
  if (!ok) {
    toast.error(t("Could not copy. Select the text and copy it manually."), { id: "copied" });
    return false;
  }
  copies += 1;
  stopTimers();
  if (clearAfterSeconds > 0) {
    copiedValue = text;
    const at = Date.now() + clearAfterSeconds * 1000;
    timeout = setTimeout(() => void clearNow(false), clearAfterSeconds * 1000);
    ticker = setInterval(() => {
      if (pending) emit({ ...pending, remaining: Math.max(0, Math.ceil((pending.at - Date.now()) / 1000)) });
    }, 500);
    emit({ at, remaining: clearAfterSeconds, waiting: null });
    toast.success(message, { id: "copied", duration: 3500 });
  } else {
    copiedValue = null;
    emit(null);
    toast.success(message, { id: "copied", duration: 2500 });
  }
  return true;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The running clipboard countdown, or null. */
export function usePendingClear(): PendingClear | null {
  return useSyncExternalStore(
    subscribe,
    () => pending,
    () => null,
  );
}
