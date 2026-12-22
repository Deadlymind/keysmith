"use client";

import { save, toast } from "@/kit";
import { t } from "@/i18n";

const two = (value: number) => String(value).padStart(2, "0");

/** Date and time for a file name: 20261222-0915. */
export function stamp(now = new Date()): string {
  return `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
}

/** Saves a secret as a plain file and says what that means. */
export function saveSecret(text: string, name: string, type = "text/plain"): void {
  save(new Blob([text], { type: `${type};charset=utf-8` }), name, { quiet: true });
  toast.success(t("Saved {name}", { name }), { id: "saved", description: t("The file is not encrypted. Delete it when you no longer need it."), duration: 6000 });
}
