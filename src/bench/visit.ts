"use client";

import { useState, useSyncExternalStore } from "react";
import type { Work } from "./cut";
import { type Habits, habitsOf } from "./habits";
import { loadSettings, saveSettings } from "./remembered";

/**
 * What this visit has made so far. It lives in the memory of the tab: it survives a walk through
 * the pages of the site and is gone after a reload. Nothing here is ever written to storage.
 */
export interface Made {
  id: number;
  /** The secret, or the private half of a key pair. */
  text: string;
  /** "Passphrase", "SSH key". */
  name: string;
  bits: number;
  time: number;
}

/** A key is gone when its page is. So the button for the other design opens it in a tab of its own from now on. */
const somethingToLose = (): void => {
  window.loadoutOpenWork = true;
};

const LIMIT = 50;
let list: readonly Made[] = [];
const listeners = new Set<() => void>();

function publish(next: readonly Made[]): void {
  list = next;
  for (const listener of listeners) listener();
}

/** Taken off the list by hand. The key may still lie on the bench, but it does not come back here. */
const dropped = new Set<number>();

export const remember = (made: Made): void => {
  somethingToLose();
  if (!dropped.has(made.id) && !list.some((one) => one.id === made.id)) publish([made, ...list].slice(0, LIMIT));
};
export const forget = (id: number): void => {
  dropped.add(id);
  publish(list.filter((one) => one.id !== id));
};
export const forgetAll = (): void => {
  for (const { id } of list) dropped.add(id);
  publish([]);
};

const nothing: readonly Made[] = [];
export const useVisit = (): readonly Made[] =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => list,
    () => nothing,
  );

/** What a part of the page made or was told, for when it comes back on the screen: a list of keys, the name of a network. */
const kept = new Map<string, unknown>();
export function useKept<T>(name: string, begin: T): readonly [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => (kept.has(name) ? (kept.get(name) as T) : begin));
  return [
    value,
    (next) => {
      somethingToLose();
      kept.set(name, next);
      setValue(next);
    },
  ];
}

/** Many keys that were made at once. */
export interface Batch {
  list: readonly string[];
  bits: number;
  /** The settings they were made with. */
  recipe: string;
}
export const BATCH = "batch";

/** The exact figure for a password of this visit, because the generator knows how it was made. Null for everything else. */
export function madeHere(text: string): number | null {
  const batch = kept.get(BATCH) as Batch | undefined;
  return list.find((one) => one.text === text)?.bits ?? (batch?.list.includes(text) ? batch.bits : null);
}

/** The key on the bench of one page, for the bench of the next one. What was covered there stays covered. */
let handed: Work | null = null;
export const handOver = (work: Work, habits?: Habits): void => {
  handed = work;
  saveSettings({ ...work.settings, ...(habits ?? habitsOf(loadSettings())) });
};
/** Can be asked twice, because React may start a component twice. `received` ends it. */
export const handedOver = (): Work | null => handed;
export const received = (): void => {
  handed = null;
};

/** The same for a password that somebody typed on the home page and wants to check in full. */
let typed = "";
export const handTyped = (text: string): void => {
  typed = text;
};
export const typedBefore = (): string => typed;
