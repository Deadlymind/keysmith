"use client";

import { ShieldCheck } from "lucide-react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** Beside the heading on large screens. On a phone the key comes first and this stands below it. */
export function Pledge({ checking }: { checking?: boolean }) {
  useLocale();
  if (checking) {
    return (
      <p className="pledge">
        <ShieldCheck size={20} aria-hidden="true" />
        <span>Checked on your device. Nothing is sent anywhere.</span>
      </p>
    );
  }
  const [before, after = ""] = t("Keysmith uses {api} in your browser. Your passwords are never sent or saved.").split("{api}");
  return (
    <p className="pledge" translate="no">
      <ShieldCheck size={20} aria-hidden="true" />
      <span>
        {before}
        <code dir="ltr">crypto.getRandomValues</code>
        {after}
      </span>
    </p>
  );
}
