"use client";

import { useSyncExternalStore } from "react";
import { loadSettings, saveSettings } from "@/engine/settings";
import type { Work } from "./cut";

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

const LIMIT = 50;
let list: readonly Made[] = [];
const listeners = new Set<() => void>();

function publish(next: readonly Made[]): void {
  list = next;
  for (const listener of listeners) listener();
}

export const remember = (made: Made): void => {
  if (!list.some((one) => one.id === made.id)) publish([made, ...list].slice(0, LIMIT));
};
export const forget = (id: number): void => publish(list.filter((one) => one.id !== id));
export const forgetAll = (): void => publish([]);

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

/** The key on the bench of one page, for the bench of the next one. */
let handed: Work | null = null;
export const handOver = (work: Work): void => {
  handed = work;
  saveSettings({ ...loadSettings(), ...work.settings });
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
