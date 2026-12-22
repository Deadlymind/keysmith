import type { Settings } from "@/engine/settings";

/** Choices that do not change the key. They have no place in undo. */
export type Habits = Pick<Settings, "reveal" | "clipboardClearSeconds" | "bulkCount">;
export const habitsOf = ({ reveal, clipboardClearSeconds, bulkCount }: Settings): Habits => ({ reveal, clipboardClearSeconds, bulkCount });
