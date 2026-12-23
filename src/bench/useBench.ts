"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Plan } from "@/engine/plan";
import { DEFAULT_SETTINGS, planFor, type Settings } from "@/engine/settings";
import { useHistory } from "@/kit";
import { useLocale } from "@/use-locale";
import { copySecret } from "./clipboard";
import { type Cut, cutFor, cutFromDice, cutPair, isFinished, nameOf, type Work } from "./cut";
import { turned } from "./dial";
import { type Habits, habitsOf } from "./habits";
import { loadSettings, saveSettings } from "./remembered";
import { handedOver, type Made, received, remember } from "./visit";

export interface Bench {
  settings: Settings;
  cut: Cut;
  work: Work;
  /** Null for key pairs. */
  plan: Plan | null;
  habits: Habits;
  finished: boolean;
  /** Cuts a new key to new settings. Changes with the same label in quick succession are one step for undo. */
  change: (next: Settings, label?: string) => void;
  turn: (count: number) => void;
  /** A new key, the same settings. */
  again: () => void;
  roll: (rolls: readonly number[]) => void;
  setHabits: (patch: Partial<Habits>) => void;
  /** Everything as it was delivered, except for the kind of key. */
  startOver: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  copy: () => void;
  /** For a moment after copying. */
  copied: boolean;
}

/** A key has to stay on screen this long, or be copied, to be worth a line in the list of this visit. */
const LOOKED_AT = 1200;
const madeOf = ({ settings, cut }: Work): Made => ({ id: cut.id, text: cut.text, name: nameOf(settings), bits: cut.bits, time: cut.at });

interface Options {
  alive: boolean;
  /** Writes the settings down for the next visit. */
  keep: boolean;
  /** Which settings to begin with, given the stored ones. */
  begin?: (stored: Settings) => Settings;
}

export function useBench({ alive, keep, begin }: Options): Bench {
  const lang = useLocale();
  const [habits, setHabitsState] = useState<Habits>(() => habitsOf(alive ? loadSettings() : DEFAULT_SETTINGS));
  const line = useHistory<Work>(() => {
    if (!alive) return { settings: DEFAULT_SETTINGS, cut: cutFromDice(DEFAULT_SETTINGS, []) };
    const handed = keep ? handedOver() : null;
    if (handed) return handed;
    const stored = loadSettings();
    const settings = begin ? begin(stored) : stored;
    return { settings, cut: cutFor(settings) };
  });
  const { value: work, set, reset, canUndo } = line;
  const { settings, cut } = work;
  const [copied, setCopied] = useState(0);
  const plan = useMemo(() => planFor(settings, lang), [settings, lang]);

  // The key from the page before is on this bench now.
  useEffect(() => {
    if (alive && keep) received();
  }, [alive, keep]);

  // Undo and redo change the settings as well, so what is kept follows the bench and not the buttons.
  const kept = useRef(settings);
  useEffect(() => {
    if (!keep || kept.current === settings) return;
    kept.current = settings;
    saveSettings({ ...settings, ...habits });
  }, [keep, settings, habits]);

  const { waiting } = cut;
  useEffect(() => {
    if (!waiting) return;
    let wanted = true;
    void cutPair(settings).then((made) => {
      if (!wanted) return;
      if (canUndo) set({ settings, cut: made }, PAIR);
      else reset({ settings, cut: made });
    });
    return () => {
      wanted = false;
    };
  }, [waiting, settings, canUndo, set, reset]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const put = useCallback(
    (next: Work, label?: string) => {
      if (isFinished(work) && Date.now() - work.cut.at >= LOOKED_AT) remember(madeOf(work));
      set(next, next.cut.waiting ? PAIR : label);
    },
    [work, set],
  );

  const change = (next: Settings, label?: string) => put({ settings: next, cut: cutFor(next, cut) }, label);
  const setHabits = (patch: Partial<Habits>) => {
    const next = { ...habits, ...patch };
    setHabitsState(next);
    if (keep) saveSettings({ ...settings, ...next });
  };

  return {
    settings,
    cut,
    work,
    plan,
    habits,
    finished: isFinished(work),
    change,
    turn: (count) => {
      const next = turned(settings, count);
      if (JSON.stringify(next) !== JSON.stringify(settings)) change(next, "length");
    },
    again: () => put({ settings, cut: cutFor(settings) }),
    roll: (rolls) => put({ settings, cut: cutFromDice(settings, rolls) }, "roll"),
    setHabits,
    startOver: () => {
      setHabits(habitsOf(DEFAULT_SETTINGS));
      change({ ...DEFAULT_SETTINGS, mode: settings.mode, secret: { ...DEFAULT_SETTINGS.secret, kind: settings.secret.kind } });
    },
    undo: line.undo,
    redo: line.redo,
    canUndo,
    canRedo: line.canRedo,
    copy: () => {
      if (!isFinished(work)) return;
      void copySecret(cut.text, habits.clipboardClearSeconds).then((done) => {
        if (!done) return;
        remember(madeOf(work));
        setCopied(cut.id);
      });
    },
    copied: copied === cut.id,
  };
}

/** Waiting for a key pair and having it are one step for undo. */
const PAIR = "pair";
