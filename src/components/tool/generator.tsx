"use client";

import { useLocale } from "@/use-locale";
import { rtl, t } from "@/i18n";
import { characterCount } from "./character-count";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, Eye, EyeOff, RefreshCw, RotateCcw, Timer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MODES, type Mode } from "@/lib/keysmith/generate";
import { cryptoRng } from "@/lib/keysmith/random";
import { CLIPBOARD_CLEAR_CHOICES, DEFAULT_SETTINGS, clearSettings, loadSettings, planFor, saveSettings, type Settings } from "@/lib/keysmith/settings";
import { cn } from "@/lib/utils";
import { BulkPanel } from "./bulk-panel";
import { cancelClear, clearNow, copySecret, usePendingClear } from "./clipboard";
import { HistoryPanel, type HistoryItem } from "./history-panel";
import { SecretText } from "./secret-text";
import { SettingsPanel } from "./settings-panel";
import { StrengthPanel } from "./strength-panel";

/** The secret on screen. It lives in component state only and is never written to storage. */
interface Shown {
  id: number;
  value: string | null;
  mode: Mode;
  bits: number;
  shownAt: number;
  copied: boolean;
}

const HISTORY_LIMIT = 50;
/** A result has to stay on screen this long (or be copied) to be worth remembering. */
const MIN_SHOWN_MS = 1200;

function produce(settings: Settings, id: number, shownAt: number): Shown {
  const plan = planFor(settings);
  return { id, value: plan.ok ? plan.generate(cryptoRng) : null, mode: settings.mode, bits: plan.ok ? plan.bits : 0, shownAt, copied: false };
}

function clearLabel(seconds: number): string {
  if (seconds === 0) return "Never";
  return seconds < 60 ? `${seconds} seconds` : `${seconds / 60} minute${seconds === 60 ? "" : "s"}`;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='listbox'], [role='combobox'], [role='menu'], [role='dialog']") !== null;
}

export function Generator({ active }: { active: boolean }) {
  const lang = useLocale();
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [shown, setShown] = useState<Shown>(() => produce(settings, 0, Date.now()));
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [justCopied, setJustCopied] = useState(false);
  const serial = useRef(0);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingClear = usePendingClear();

  const plan = useMemo(() => planFor(settings, lang), [settings, lang]);
  const mode = MODES.find((m) => m.id === settings.mode) ?? MODES[0];
  const reveal = settings.reveal;

  /** Replaces the secret on screen, remembering the previous one if it was looked at or copied. */
  const regenerate = (using: Settings = settings) => {
    const now = Date.now();
    const previous = shown;
    if (previous.value !== null && (previous.copied || now - previous.shownAt >= MIN_SHOWN_MS)) {
      const item: HistoryItem = {
        id: previous.id,
        value: previous.value,
        mode: previous.mode,
        bits: previous.bits,
        time: previous.shownAt || now,
      };
      setHistory((list) => (list.some((h) => h.id === item.id) ? list : [item, ...list].slice(0, HISTORY_LIMIT)));
    }
    serial.current += 1;
    setShown(produce(using, serial.current, now));
    setJustCopied(false);
  };

  /** Settings that shape the secret: save the choices and make a new one. */
  const update = (next: Settings) => {
    saveSettings(next);
    setSettings(next);
    regenerate(next);
  };

  /** Settings that do not change what is generated. */
  const updateQuietly = (next: Settings) => {
    saveSettings(next);
    setSettings(next);
  };

  const copyCurrent = async () => {
    if (shown.value === null) return;
    const ok = await copySecret(shown.value, settings.clipboardClearSeconds);
    if (!ok) return;
    setShown((s) => ({ ...s, copied: true }));
    setJustCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setJustCopied(false), 1600);
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey) return;
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      regenerate();
      return;
    }
    if (event.ctrlKey || event.metaKey || isTyping(event.target)) return;
    if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      regenerate();
    } else if (event.key === "c" || event.key === "C") {
      event.preventDefault();
      void copyCurrent();
    }
  });

  useEffect(() => {
    if (!active) return;
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [active]);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const length = shown.value === null ? 0 : Array.from(shown.value).length;
  const size = length <= 24 ? "text-2xl sm:text-3xl" : length <= 44 ? "text-xl sm:text-2xl" : length <= 80 ? "text-lg" : "text-base";

  return (
    <div className="space-y-6">
      {/* Mode */}
      <div>
        <ToggleGroup
          type="single"
          dir={rtl() ? "rtl" : "ltr"}
          value={settings.mode}
          onValueChange={(value) => {
            if (value) update({ ...settings, mode: value as Mode });
          }}
          variant="outline"
          aria-label="What to generate"
          className="grid w-full grid-cols-2 sm:flex sm:w-fit sm:max-w-full"
        >
          {MODES.map((m) => (
            <ToggleGroupItem
              key={m.id}
              value={m.id}
              className="h-auto min-h-9 min-w-0 shrink px-3 py-2 whitespace-normal data-[state=on]:border-brand data-[state=on]:bg-brand data-[state=on]:text-brand-foreground data-[state=on]:hover:bg-brand/85 data-[state=on]:hover:text-brand-foreground"
            >
              <span translate="no">{t(m.label)}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p translate="no" className="mt-2 text-sm text-muted-foreground">{t(mode.hint)}</p>
      </div>

      {/* Output */}
      <section className="overflow-hidden rounded-2xl border-2 border-brand/50 bg-card shadow-sm" aria-label="Generated secret">
        <div className={cn("flex min-h-28 items-center px-5 py-6 sm:px-7", size)} data-testid="output">
          {shown.value !== null ? (
            <SecretText value={shown.value} reveal={reveal} className="leading-snug font-medium" />
          ) : (
            <p className="flex items-start gap-2 text-base text-destructive" role="alert">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" />
              <span translate="no">{plan.ok ? t("Nothing generated yet.") : plan.error}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-3 py-2.5 sm:px-5">
          <span translate="no" className="me-auto text-sm text-muted-foreground tabular" data-testid="output-length">
            {shown.value !== null ? characterCount(length) : t("No result")}
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label={reveal ? "Hide the password" : "Show the password"}
                aria-pressed={!reveal}
                onClick={() => updateQuietly({ ...settings, reveal: !reveal })}
              >
                {reveal ? <EyeOff /> : <Eye />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{reveal ? "Hide" : "Show"}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="lg" onClick={() => regenerate()} aria-keyshortcuts="R Control+Enter">
                <RefreshCw /> Regenerate
                <kbd className="ml-1 hidden rounded border bg-background px-1.5 font-mono text-[11px] text-muted-foreground sm:inline">R</kbd>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Press R, or Ctrl/⌘ + Enter from anywhere</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="lg"
                onClick={copyCurrent}
                disabled={shown.value === null}
                aria-keyshortcuts="C"
                // language.css takes the least width of buttons away in other languages. This one needs it.
                className="min-w-28! flex-1 bg-brand text-brand-foreground hover:bg-brand/85 sm:flex-none"
              >
                {justCopied ? <Check /> : <Copy />} {justCopied ? "Copied" : "Copy"}
                <kbd className="ml-1 hidden rounded border border-brand-foreground/25 px-1.5 font-mono text-[11px] sm:inline">C</kbd>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Press C to copy</TooltipContent>
          </Tooltip>
        </div>
        {pendingClear && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t bg-brand-soft px-3 py-2 text-sm sm:px-5" role="status" data-testid="clipboard-countdown" data-clipboard-bar="">
            <Timer className="size-4 text-brand-ink" />
            <span translate="no" className="me-auto tabular">
              {pendingClear.waiting === "focus"
                ? t("Time is up. The clipboard will be cleared as soon as this tab is active again.")
                : pendingClear.waiting === "gesture"
                  ? t("Time is up. Your browser only allows this after a click: the clipboard will be cleared on your next click or key press.")
                  : t("Clipboard will be cleared in {seconds} s", { seconds: pendingClear.remaining })}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void clearNow(true)}>
              Clear now
            </Button>
            <Button variant="ghost" size="sm" onClick={cancelClear}>
              <X /> Keep it
            </Button>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Settings */}
        <section className="rounded-2xl border bg-card p-5" aria-labelledby="settings-title">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 translate="no" id="settings-title" className="text-base font-semibold">
              {t(`${mode.label} settings`)}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                clearSettings();
                setSettings(DEFAULT_SETTINGS);
                regenerate(DEFAULT_SETTINGS);
              }}
            >
              <RotateCcw /> Reset all
            </Button>
          </div>
          <SettingsPanel settings={settings} update={update} />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-4">
            <div className="min-w-44 flex-1">
              <Label htmlFor="clipboard-clear" className="text-sm font-medium">
                Clear clipboard after copying
              </Label>
              <p className="mt-0.5 text-xs text-muted-foreground">So a copied password does not sit in the clipboard for hours.</p>
            </div>
            <Select dir={rtl() ? "rtl" : "ltr"} value={String(settings.clipboardClearSeconds)} onValueChange={(v) => updateQuietly({ ...settings, clipboardClearSeconds: Number(v) })}>
              <SelectTrigger id="clipboard-clear" className="w-auto min-w-36 max-w-full whitespace-normal data-[size=default]:h-auto">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLIPBOARD_CLEAR_CHOICES.map((seconds) => (
                  <SelectItem key={seconds} value={String(seconds)}>
                    <span translate="no">{t(clearLabel(seconds))}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </section>

        {/* Strength */}
        <div className="space-y-6">
          {plan.ok ? (
            <StrengthPanel bits={plan.bits} kind="exact" explain={plan.explain} />
          ) : (
            <section className="rounded-2xl border border-destructive/40 bg-destructive/5 p-5 text-sm" aria-label="Strength">
              <p className="font-medium text-destructive">These settings cannot produce a password.</p>
              <p translate="no" className="mt-1 text-muted-foreground">{plan.error}</p>
            </section>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <BulkPanel
          plan={plan}
          count={settings.bulkCount}
          onCountChange={(bulkCount) => updateQuietly({ ...settings, bulkCount })}
          reveal={reveal}
          clearSeconds={settings.clipboardClearSeconds}
        />
        <HistoryPanel
          items={history}
          reveal={reveal}
          onCopy={(value) => void copySecret(value, settings.clipboardClearSeconds)}
          onRemove={(id) => setHistory((list) => list.filter((h) => h.id !== id))}
          onClear={() => setHistory([])}
        />
      </div>
    </div>
  );
}
