"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False while the static HTML is being hydrated, true afterwards. Anything random or read from
 * `localStorage` is rendered only once this is true, so the server HTML and the first client
 * render always agree.
 */
export function useClientReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
