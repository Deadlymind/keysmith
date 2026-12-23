"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { loadSettings } from "./remembered";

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
  /** This browser only lets a page touch the clipboard in response to a click or key press, as Firefox and Safari do. */
  byClick: boolean;
  /**
   * Set when the time is up but the browser would not allow the write yet:
   * "focus" when this tab is in the background, "gesture" when it waits for a click or key press.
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

/** What carries the permission a browser asks for. On a touch screen that is lifting the finger, not putting it down. */
const GESTURES = ["click", "touchend", "keydown"] as const;
const onGesture = (event: Event) => {
  // The countdown bar has its own buttons; "Keep it" must not trigger the clear it cancels.
  if (event.target instanceof Element && event.target.closest("[data-clipboard-bar]")) return;
  // Some keys count and some do not, and a finger may have moved the page. A click always counts.
  void clearNow(event.type === "click");
};

function stopTimers() {
  if (timeout) clearTimeout(timeout);
  if (ticker) clearInterval(ticker);
  timeout = null;
  ticker = null;
  window.removeEventListener("focus", onFocus);
}

function stopWaiting() {
  for (const name of GESTURES) window.removeEventListener(name, onGesture, true);
}

function finish() {
  stopTimers();
  stopWaiting();
  copiedValue = null;
  emit(null);
}

/** True while a page has to copy with the old command, which looks like somebody copying by hand. */
let writing = false;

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
    writing = true;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    writing = false;
    area.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
    return ok;
  }
}

/** Chrome and its relatives let the page in front write at any time, and say so. The others know no such permission. */
async function needsClick(): Promise<boolean> {
  try {
    const { state } = await navigator.permissions.query({ name: "clipboard-write" as PermissionName });
    return state !== "granted";
  } catch {
    return true;
  }
}

/** Line breaks come back in the way of the operating system. */
const bare = (text: string) => text.replace(/\s+/g, "");

/** True when the clipboard is known to hold something other than what Keysmith copied. */
async function clipboardWasReplaced(expected: string): Promise<boolean> {
  try {
    // Only look when the browser already allows it. Asking would show a permission prompt.
    const status = await navigator.permissions.query({ name: "clipboard-read" as PermissionName });
    if (status.state !== "granted") return false;
    return bare(await navigator.clipboard.readText()) !== bare(expected);
  } catch {
    return false;
  }
}

/**
 * Clears the clipboard and ends the countdown. `fromClick` says that the call comes straight from a
 * click, the moment when every browser lets a page write. If it is refused then, it always will be.
 */
export async function clearNow(fromClick = true): Promise<void> {
  const expected = copiedValue;
  if (expected === null) return;
  const mine = copies;
  const isOver = () => mine !== copies || copiedValue === null;
  stopTimers();
  if (!document.hasFocus()) {
    // Browsers only let the focused tab write to the clipboard. Finish the job when the user returns.
    window.addEventListener("focus", onFocus);
    if (pending) emit({ ...pending, remaining: 0, waiting: "focus" });
    return;
  }
  // A browser that wants a click wants the clipboard to be written within it, not after a look at something else.
  const replaced = pending?.byClick ? false : await clipboardWasReplaced(expected);
  if (isOver()) return;
  if (replaced) {
    finish(); // the user copied something else since: leave it alone
    return;
  }
  const cleared = (await writeToClipboard("")) || (await writeToClipboard(" "));
  if (isOver()) return;
  if (cleared) {
    finish();
    toast.info(t("Clipboard cleared"), { id: "copied" });
    return;
  }
  if (!fromClick) {
    // Refused because nothing was clicked. The next click or key press in this tab will do it.
    for (const name of GESTURES) window.addEventListener(name, onGesture, true);
    if (pending) emit({ ...pending, remaining: 0, waiting: "gesture" });
    return;
  }
  finish();
  toast.warning(t("Could not clear the clipboard. Copy something else to replace the password."), { id: "copied" });
}

/** Stops the countdown and leaves the clipboard as it is. */
export function cancelClear(): void {
  copies += 1;
  finish();
}

/** A secret has just been put into the clipboard. */
async function countDown(text: string, seconds: number): Promise<void> {
  copies += 1;
  stopTimers();
  stopWaiting();
  copiedValue = seconds > 0 ? text : null;
  if (copiedValue === null) return emit(null);
  const mine = copies;
  const at = Date.now() + seconds * 1000;
  timeout = setTimeout(() => void clearNow(false), seconds * 1000);
  ticker = setInterval(() => {
    if (pending) emit({ ...pending, remaining: Math.max(0, Math.ceil((pending.at - Date.now()) / 1000)) });
  }, 500);
  const byClick = await needsClick();
  if (mine === copies) emit({ at, remaining: seconds, byClick, waiting: null });
}

/**
 * Somebody copies by hand, with the keyboard or a menu. A secret starts the same countdown as the
 * button. Anything else has taken its place in the clipboard, so there is nothing left to clear.
 */
function onCopy(event: ClipboardEvent): void {
  if (writing) return;
  const field = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement ? event.target : null;
  const chosen = window.getSelection();
  const text = event.clipboardData?.getData("text/plain") || (field ? field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0) : String(chosen));
  if (text.trim() === "") return;
  const secret = field ? field.closest("[data-secret]") !== null : [...document.querySelectorAll("[data-secret]")].some((part) => chosen?.containsNode(part, true));
  if (secret) void countDown(text, loadSettings().clipboardClearSeconds);
  else cancelClear();
}

/** As long as the page has a place for the countdown. */
export function watchCopies(): () => void {
  document.addEventListener("copy", onCopy);
  return () => document.removeEventListener("copy", onCopy);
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
  void countDown(text, clearAfterSeconds);
  toast.success(message, { id: "copied", duration: 3000 });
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
