"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { CLIPBOARD_CLEAR_CHOICES, MODES, PAIR_BITS, type Settings } from "@/engine/settings";
import { plural, t } from "@/i18n";
import { type Command, useCommands } from "@/kit";
import { useLocale } from "@/use-locale";
import { BenchKey } from "@/bench/BenchKey";
import { type Option, Select } from "@/bench/controls";
import { nameOf, rollsNeeded, usesDice } from "@/bench/cut";
import { Assumptions, TimeScale, TimesNote, Verdict, Working } from "@/bench/Strength";
import type { Bench } from "@/bench/useBench";
import { Dice } from "./Dice";
import { Dock } from "./Dock";
import { Drawers } from "./Drawers";
import { EnvFile, PairFiles } from "./Files";
import { PasswordSettings } from "./PasswordSettings";
import { Pledge } from "./Pledge";
import { saveSecret, stamp } from "./save";
import { SecretSettings } from "./SecretSettings";
import { SiteRulesPanel } from "./SiteRulesPanel";
import { PassphraseSettings, PatternSettings, PinSettings, PronounceableSettings } from "./WordSettings";

/** True while the element is out of sight, above or below. */
function useAway(target: RefObject<HTMLElement | null>, present = true): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!present || !target.current) return;
    const watcher = new IntersectionObserver((entries) => setAway(!entries[entries.length - 1].isIntersecting), { rootMargin: "-40px 0px -110px" });
    watcher.observe(target.current);
    return () => watcher.disconnect();
  }, [target, present]);
  return away;
}

/** Why there is nothing to copy, and what to do about it. */
function reasonFor({ settings, cut, plan, finished }: Bench): string | null {
  if (finished || cut.waiting) return null;
  if (cut.refused) return t("This browser cannot make this kind of key. A current version of Chrome, Edge, Firefox or Safari can.");
  if (plan && !plan.ok) return plan.error;
  const left = rollsNeeded(settings) - cut.rolls.length;
  return usesDice(settings) ? plural(left, "{count} more roll and the key is finished", "{count} more rolls and the key is finished") : null;
}

const CLEAR_NAMES: Record<number, string> = { 0: "Never", 15: "15 seconds", 30: "30 seconds", 60: "1 minute", 120: "2 minutes" };
const clearChoices: Option<string>[] = CLIPBOARD_CLEAR_CHOICES.map((seconds) => ({ value: String(seconds), label: CLEAR_NAMES[seconds] }));

function Panels({ settings, onChange }: { settings: Settings; onChange: (next: Settings, label?: string) => void }) {
  switch (settings.mode) {
    case "passphrase":
      return <PassphraseSettings settings={settings} onChange={onChange} />;
    case "pin":
      return <PinSettings settings={settings} onChange={onChange} />;
    case "pronounceable":
      return <PronounceableSettings settings={settings} onChange={onChange} />;
    case "pattern":
      return <PatternSettings settings={settings} onChange={onChange} />;
    case "secret":
      return <SecretSettings settings={settings} onChange={onChange} />;
    default:
      return (
        <>
          <SiteRulesPanel options={settings.password} onChange={(password, label) => onChange({ ...settings, password }, label)} />
          <PasswordSettings options={settings.password} onChange={(password, label) => onChange({ ...settings, password }, label)} />
        </>
      );
  }
}

/** The bench with everything that can be set, measured and done with a key. */
export function Generator({ bench, alive, active, wish, onCheck }: { bench: Bench; alive: boolean; active: boolean; wish: string | null; onCheck: () => void }) {
  useLocale();
  const { settings, cut, habits, plan, finished } = bench;
  const mat = useRef<HTMLElement>(null);
  const note = useRef<HTMLParagraphElement>(null);
  const away = useAway(mat);
  const dice = usesDice(settings);
  const reason = reasonFor(bench);
  // The dice say themselves how many rolls are missing.
  const noted = reason !== null && !dice;
  const noteAway = useAway(note, noted);
  const isEnv = settings.mode === "secret" && settings.secret.kind === "env";
  const bits = dice ? cut.bits : plan === null ? PAIR_BITS : plan.ok ? plan.bits : 0;

  const save = () => {
    if (!finished) return;
    const secretPart = cut.pair?.parts.find((part) => part.id === "private");
    if (secretPart) saveSecret(secretPart.text, secretPart.file);
    else if (isEnv) saveSecret(`${cut.text}\n`, "secrets.env");
    else saveSecret(`${cut.text}\n`, `keysmith-${stamp()}.txt`);
  };

  const commands: Command[] = [
    { id: "new", title: "New key", group: "Key", keys: ["r", "mod+enter"], run: bench.again, also: "generate regenerate" },
    { id: "copy", title: "Copy", group: "Key", keys: "c", run: bench.copy, when: finished },
    { id: "show", title: habits.reveal ? "Hide the password" : "Show the password", group: "Key", keys: "h", run: () => bench.setHabits({ reveal: !habits.reveal }) },
    { id: "save", title: "Save as a file", group: "Key", keys: "mod+s", run: save, when: finished },
    { id: "undo", title: "Undo", group: "Key", keys: "mod+z", run: bench.undo, when: bench.canUndo, whileWriting: false },
    { id: "redo", title: "Redo", group: "Key", keys: ["mod+shift+z", "mod+y"], run: bench.redo, when: bench.canRedo, whileWriting: false },
    ...MODES.map((mode): Command => ({ id: `mode-${mode}`, title: mode === "secret" ? "Secrets for code" : nameOf({ ...settings, mode }), group: "What to generate", run: () => bench.change({ ...settings, mode }), when: mode !== settings.mode })),
    { id: "check", title: "Check a password", group: "What to generate", run: onCheck },
    { id: "reset", title: "Reset all", group: "Settings", run: bench.startOver },
  ];
  useCommands(active ? commands : []);

  return (
    <>
      <section className="mat" id="bench" ref={mat} aria-label={t("Generated secret")}>
        {noted ? (
          <p className="mat-note" role="alert" translate="no" ref={note}>
            {reason}
          </p>
        ) : null}
        <BenchKey bench={bench} alive={alive} />
        {dice || cut.pair || (isEnv && cut.text) ? (
          <div className="mat-inner" aria-busy={cut.waiting || undefined}>
            {dice ? <Dice rolls={cut.rolls} needed={rollsNeeded(settings)} onRoll={bench.roll} /> : null}
            {cut.pair ? <PairFiles pair={cut.pair} reveal={habits.reveal} clearAfter={habits.clipboardClearSeconds} /> : null}
            {isEnv ? <EnvFile pieces={cut.pieces} text={cut.text} reveal={habits.reveal} clearAfter={habits.clipboardClearSeconds} /> : null}
          </div>
        ) : null}
      </section>
      <div className="wide">
        <Pledge />
        <div className="panels" data-mode={settings.mode}>
          <Panels settings={settings} onChange={bench.change} />
        </div>
        <div className="habits">
          <Select
            label="Clear clipboard after copying"
            hint="Leave this tab open until then. A page can only clear the clipboard while you look at it, and some browsers wait for a click. Whatever is in the clipboard at that moment is erased."
            value={String(habits.clipboardClearSeconds)}
            options={clearChoices}
            onChange={(seconds) => bench.setHabits({ clipboardClearSeconds: Number(seconds) })}
          />
          <button type="button" className="btn small" onClick={bench.startOver}>
            Reset all
          </button>
        </div>
        <section className="band" id="strength" aria-label={t("Strength")}>
          {bits > 0 ? (
            <>
              <Verdict bits={bits} />
              <div>
                <TimeScale bits={bits} />
                <TimesNote />
                <Working bits={bits} explain={plan?.ok ? plan.explain : plan === null ? [t("Finding the private key takes about as many steps as guessing 128 random bits.")] : []} />
                <Assumptions />
              </div>
            </>
          ) : (
            <p className="note">The strength appears here as soon as there is a key.</p>
          )}
        </section>
        <Drawers bench={bench} wish={wish} reason={reason} />
      </div>
      <Dock bench={bench} bits={bits} away={away} reason={reason} noted={noted && !noteAway} onSave={save} />
    </>
  );
}
