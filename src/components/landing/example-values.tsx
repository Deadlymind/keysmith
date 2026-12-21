"use client";

import { formatBits, formatDuration } from "@/lib/keysmith/strength";
import { useLocale } from "@/use-locale";

export function ExampleBits({ bits }: { bits: number }) {
  const lang = useLocale();
  return <span translate="no">{formatBits(bits, lang)}</span>;
}

export function ExampleDuration({ secondsLog }: { secondsLog: number }) {
  const lang = useLocale();
  return <span translate="no">{formatDuration(secondsLog, lang)}</span>;
}
