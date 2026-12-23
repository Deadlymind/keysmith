"use client";

import type { ReactNode } from "react";
import { kindOf } from "@/engine/spelling";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";

export const lengthOf = (text: string): string => plural(Array.from(text).length, "{count} character", "{count} characters");

/** The characters of a secret with digits and symbols in their own colours, so that look-alikes are easier to tell apart. */
export function Characters({ text }: { text: string }) {
  const runs: { kind: string; text: string }[] = [];
  for (const character of text) {
    // A real space, so that selecting and copying by hand still gives the right text.
    const kind = character === " " ? "space" : kindOf(character);
    const last = runs.at(-1);
    if (last?.kind === kind) last.text += character;
    else runs.push({ kind, text: character });
  }
  return runs.map((run, index) => (
    <span key={index} data-kind={run.kind}>
      {run.text}
    </span>
  ));
}

/** One secret in a line of text. Hidden, a dot stands for each character. */
export function Secret({ text, reveal, children }: { text: string; reveal: boolean; children?: ReactNode }) {
  useLocale();
  if (!reveal) {
    return (
      <span className="secret" translate="no" dir="ltr">
        <span aria-hidden="true">{"•".repeat(Math.min(48, Array.from(text).length))}</span>
        <span className="aloud">{t("Hidden, {length}", { length: lengthOf(text) })}</span>
      </span>
    );
  }
  return (
    <span className="secret" translate="no" data-user-content="" data-secret="" dir="ltr">
      {children ?? <Characters text={text} />}
    </span>
  );
}
