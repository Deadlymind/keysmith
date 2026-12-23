"use client";

import { type KeyboardEvent, useId, useRef, useState } from "react";
import { pairKindOf } from "@/engine/settings";
import { t } from "@/i18n";
import { usesDice } from "@/bench/cut";
import type { Bench } from "@/bench/useBench";
import { Bulk } from "./Bulk";
import { NotForReading, ReadOut } from "./ReadOut";
import { Visit } from "./Visit";
import { WifiCard } from "./WifiCard";

const DRAWERS = [
  { id: "read", label: "Read it out" },
  { id: "bulk", label: "Bulk generate" },
  { id: "wifi", label: "Wi-Fi card" },
  { id: "visit", label: "Session history" },
] as const;
type DrawerId = (typeof DRAWERS)[number]["id"];

/** Four drawers under the bench. One of them is open, and an address can ask for it: `?make=wifi#drawers`. */
export function Drawers({ bench, wish, reason }: { bench: Bench; wish: string | null; /** Why there is no finished key. */ reason: string | null }) {
  const [open, setOpen] = useState<DrawerId>(DRAWERS.find((one) => one.id === wish)?.id ?? "read");
  const id = useId();
  const row = useRef<HTMLDivElement>(null);
  const { settings, cut, habits, plan } = bench;
  const { reveal, clipboardClearSeconds: clearAfter } = habits;
  const isFile = settings.mode === "secret" && (settings.secret.kind === "env" || pairKindOf(settings) !== null);

  const type = (event: KeyboardEvent) => {
    const at = DRAWERS.findIndex((one) => one.id === open);
    const next = ({ ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: DRAWERS.length - 1 } as Record<string, number | undefined>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const wanted = (next + DRAWERS.length) % DRAWERS.length;
    setOpen(DRAWERS[wanted].id);
    row.current?.querySelectorAll<HTMLElement>("[role=tab]")[wanted]?.focus();
  };

  const show = () => bench.setHabits({ reveal: true });
  const inside = {
    read: () => (isFile || cut.pieces.length === 0 ? <NotForReading empty={cut.text === ""} /> : <ReadOut pieces={cut.pieces} reveal={reveal} onReveal={show} />),
    bulk: () => (
      <Bulk
        plan={plan}
        recipe={JSON.stringify([settings.mode, settings[settings.mode]])}
        reason={usesDice(settings) ? t("With real dice you make one key at a time. Turn off “Roll real dice” first.") : plan === null ? t("Key pairs are made one at a time.") : undefined}
        count={habits.bulkCount}
        onCount={(bulkCount) => bench.setHabits({ bulkCount })}
        reveal={reveal}
        clearAfter={clearAfter}
      />
    ),
    wifi: () => <WifiCard password={cut.text} blocked={isFile ? t("Files and key pairs do not work as a Wi-Fi password. Choose another kind of key above.") : reason} reveal={reveal} onReveal={show} />,
    visit: () => <Visit reveal={reveal} clearAfter={clearAfter} />,
  }[open];

  return (
    <section className="drawers" id="drawers" aria-label={t("More to do with this key")}>
      <div className="drawer-fronts" role="tablist" aria-label={t("More to do with this key")} ref={row} onKeyDown={type}>
        {DRAWERS.map((drawer) => (
          <button key={drawer.id} type="button" role="tab" id={`${id}-${drawer.id}`} aria-selected={open === drawer.id} aria-controls={`${id}-inside`} tabIndex={open === drawer.id ? 0 : -1} onClick={() => setOpen(drawer.id)}>
            <span>{drawer.label}</span>
          </button>
        ))}
      </div>
      <div className="drawer-inside" role="tabpanel" id={`${id}-inside`} aria-labelledby={`${id}-${open}`}>
        {inside()}
      </div>
    </section>
  );
}
