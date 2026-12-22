"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** Keep a visible notification in sync even if the language changes during a copy. */
export function Notice({ message, count }: { message: string; count?: number }) {
  useLocale();
  return <span translate="no">{t(message, count === undefined ? undefined : { count })}</span>;
}
