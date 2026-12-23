"use client";

import { Trash2 } from "lucide-react";
import { useSyncExternalStore } from "react";
import { forgetSettings, settingsAreSaved } from "@/bench/remembered";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { useLocale } from "@/use-locale";

const listeners = new Set<() => void>();
const listen = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

/** Forgets the settings of the generator, those of the classic design included. */
export function ClearSaved() {
  useLocale();
  const saved = useSyncExternalStore(listen, settingsAreSaved, () => null);
  const clear = () => {
    forgetSettings();
    for (const listener of listeners) listener();
    toast.success(t("Your settings have been cleared"));
  };
  return (
    <div className="clear-saved">
      <p role="status">{saved ? "Generator settings are saved in this browser." : "No generator settings are saved in this browser."}</p>
      <button type="button" className="btn" disabled={!saved} onClick={clear}>
        <Trash2 size={18} aria-hidden="true" />
        <span>Clear saved settings</span>
      </button>
    </div>
  );
}
