"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { characterCount } from "./character-count";
import { cn } from "@/lib/utils";

function tone(ch: string): string {
  if (ch >= "0" && ch <= "9") return "text-char-digit";
  if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z")) return "";
  return "text-char-symbol";
}

/**
 * A secret in a monospaced face, with digits and symbols tinted so that look-alike characters
 * are easier to tell apart. When hidden, one bullet stands in for each character.
 */
export function SecretText({ value, reveal, className }: { value: string; reveal: boolean; className?: string }) {
  useLocale();
  const chars = Array.from(value);
  if (!reveal) {
    return (
      <span translate="no" className={cn("secret text-muted-foreground", className)} aria-label={t("Hidden, {length}", { length: characterCount(chars.length) })}>
        <span aria-hidden="true">{"•".repeat(chars.length)}</span>
      </span>
    );
  }
  return (
    <span translate="no" dir="ltr" className={cn("secret", className)}>
      {chars.map((ch, i) =>
        ch === " " ? (
          // A real space, so selecting and copying by hand still gives the right text; tinted to stay visible.
          <span key={i} className="rounded-xs bg-char-symbol/15 whitespace-pre-wrap">
            {" "}
          </span>
        ) : (
          <span key={i} className={tone(ch)}>
            {ch}
          </span>
        ),
      )}
    </span>
  );
}
