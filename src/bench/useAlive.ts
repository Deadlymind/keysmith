"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** False in the page as it is delivered, true once it is alive. Anything random waits for this. */
export const useAlive = (): boolean =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
