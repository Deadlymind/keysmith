"use client";

import { Check, Copy, Eye, EyeOff, RotateCw } from "lucide-react";
import Link from "next/link";
import { type RefObject, useEffect, useRef } from "react";
import { DEFAULT_SETTINGS, type Mode, planFor, type Settings } from "@/engine/settings";
import { t } from "@/i18n";
import { useCommands } from "@/kit";
import { useLocale } from "@/use-locale";
import { BenchKey } from "@/bench/BenchKey";
import { ClipboardBar } from "@/bench/ClipboardBar";
import type { Work } from "@/bench/cut";
import { Rack } from "@/bench/Rack";
import { Attackers, Verdict } from "@/bench/Strength";
import { useAlive } from "@/bench/useAlive";
import { useBench } from "@/bench/useBench";
import { handOver } from "@/bench/visit";

const HERE: readonly Mode[] = ["password", "passphrase", "pin"];

/** What the visitor chose last time, as far as this smaller bench can do it. */
function begin(stored: Settings): Settings {
  const mode = HERE.includes(stored.mode) ? stored.mode : "password";
  const wanted = { ...stored, mode, dice: false };
  return planFor(wanted, "en")?.ok ? wanted : DEFAULT_SETTINGS;
}

function Desk({ alive, workRef }: { alive: boolean; workRef: RefObject<Work | null> }) {
  useLocale();
  const bench = useBench({ alive, keep: false, begin });
  const { settings, plan, habits, work, copied } = bench;
  const { reveal } = habits;
  const show = reveal ? t("Hide the password") : t("Show the password");
  useEffect(() => {
    workRef.current = alive ? work : null;
  }, [workRef, alive, work]);
  useCommands([
    { id: "new", title: "New key", group: "Key", keys: ["r", "mod+enter"], run: bench.again, also: "generate regenerate" },
    { id: "copy", title: "Copy", group: "Key", keys: "c", run: bench.copy },
    { id: "show", title: reveal ? "Hide the password" : "Show the password", group: "Key", keys: "h", run: () => bench.setHabits({ reveal: !reveal }) },
    { id: "undo", title: "Undo", group: "Key", keys: "mod+z", run: bench.undo, when: bench.canUndo, whileWriting: false },
    { id: "redo", title: "Redo", group: "Key", keys: ["mod+shift+z", "mod+y"], run: bench.redo, when: bench.canRedo, whileWriting: false },
  ]);

  return (
    <>
      <div className="desk">
        <div className="mat-rail">
          <Rack modes={HERE} mode={settings.mode} onChange={(mode) => bench.change({ ...settings, mode })} />
        </div>
        <section className="mat" aria-label={t("Generated secret")}>
          <noscript>
            <p className="mat-note">Keysmith cuts its keys with JavaScript, here in your browser. Turn it on to make one.</p>
          </noscript>
          <BenchKey bench={bench} alive={alive} />
        </section>
        <div className="desk-tools">
          <button type="button" className="btn" onClick={bench.again}>
            <RotateCw size={19} aria-hidden="true" />
            <span>New key</span>
          </button>
          <button type="button" className="btn" onClick={bench.copy}>
            {copied ? <Check size={19} aria-hidden="true" /> : <Copy size={19} aria-hidden="true" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button type="button" className="btn desk-eye" aria-label={show} title={show} onClick={() => bench.setHabits({ reveal: !reveal })}>
            {reveal ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
          </button>
        </div>
        <ClipboardBar />
      </div>
      {plan?.ok ? (
        <section className="wide desk-strength" aria-label={t("Strength")}>
          <Verdict bits={plan.bits} />
          <div>
            <h2 className="aloud">Average time to crack</h2>
            <Attackers bits={plan.bits} />
          </div>
        </section>
      ) : null}
    </>
  );
}

/** The first screen: a key on the bench that is cut anew with every change. */
export function Hero() {
  const alive = useAlive();
  const latest = useRef<Work | null>(null);
  return (
    <>
      <div className="wide hero">
        <h1>Passwords cut to order</h1>
        <div>
          <p>Keysmith makes passwords in your browser and cuts each one into a key. The stronger the password, the more there is to cut.</p>
          <Link
            href="/generator/"
            className="tag"
            onClick={() => {
              if (latest.current) handOver(latest.current);
            }}
          >
            Open this key in the generator
          </Link>
        </div>
      </div>
      <Desk key={alive ? "alive" : "delivered"} alive={alive} workRef={latest} />
    </>
  );
}
