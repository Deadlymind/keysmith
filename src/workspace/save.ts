"use client";

import { save, toast } from "@/kit";
import { t } from "@/i18n";

const two = (value: number) => String(value).padStart(2, "0");

/** Date and time for a file name: 20261222-0915. */
export function stamp(now = new Date()): string {
  return `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
}

const TYPES: Record<string, string> = { txt: "text/plain;charset=utf-8", csv: "text/csv;charset=utf-8" };
/** Browsers add ".txt" to a text file without an ending they know, and OpenSSH would not find "id_ed25519.txt". */
export const typeOf = (name: string): string => TYPES[name.split(".").at(-1) ?? ""] ?? "application/octet-stream";

/** Saves a secret as a plain file and says what that means. */
export function saveSecret(text: string, name: string): void {
  save(new Blob([text], { type: typeOf(name) }), name, { quiet: true });
  toast.success(t("Saved {name}", { name }), { id: "saved", description: t("The file is not encrypted. Delete it when you no longer need it."), duration: 6000 });
}
