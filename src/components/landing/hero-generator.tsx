"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copySecret } from "@/components/tool/clipboard";
import { loadSettings } from "@/lib/keysmith/settings";
import { SecretText } from "@/components/tool/secret-text";
import { useClientReady } from "@/components/tool/use-client-ready";
import { planPassphrase, planPassword, DEFAULT_SYMBOLS, type Plan } from "@/lib/keysmith/generate";
import { cryptoRng } from "@/lib/keysmith/random";
import { bitUnit, formatBits, rateBits } from "@/lib/keysmith/strength";

const SAMPLES: { id: string; label: string; plan: Plan }[] = [
  {
    id: "password",
    label: "Random password · 20 characters",
    plan: planPassword({
      length: 20,
      lower: true,
      upper: true,
      digits: true,
      symbols: true,
      symbolSet: DEFAULT_SYMBOLS,
      excludeLookalikes: false,
      requireEach: true,
      noRepeats: false,
    }),
  },
  {
    id: "passphrase",
    label: "Passphrase · 6 words",
    plan: planPassphrase({ words: 6, separator: "-", capitalisation: "lower", addNumber: false, addSymbol: false }),
  },
];

function make(): string[] {
  return SAMPLES.map((s) => (s.plan.ok ? s.plan.generate(cryptoRng) : ""));
}

function Live() {
  const lang = useLocale();
  const [values, setValues] = useState(make);
  const [copied, setCopied] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      {SAMPLES.map((sample, i) => (
        <div key={sample.id} className="rounded-2xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <span translate="no">{t(sample.label)}</span>
            {sample.plan.ok && (
              <span translate="no" className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-800 tabular dark:text-emerald-200">
                {formatBits(sample.plan.bits, lang)} {bitUnit(sample.plan.bits, lang)} · {t(rateBits(sample.plan.bits).label)}
              </span>
            )}
          </div>
          <div className="mt-2 flex min-h-14 items-center gap-2">
            <SecretText value={values[i]} reveal className="flex-1 text-lg leading-snug font-medium sm:text-xl" />
            <Button
              variant="ghost"
              size="icon-lg"
              translate="no"
              aria-label={t(`Copy this ${sample.id}`)}
              onClick={async () => {
                if (await copySecret(values[i], loadSettings().clipboardClearSeconds)) setCopied(sample.id);
              }}
            >
              {copied === sample.id ? <Check /> : <Copy />}
            </Button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <Button
          variant="outline"
          onClick={() => {
            setValues(make());
            setCopied(null);
          }}
        >
          <RefreshCw /> New ones
        </Button>
        <Link href="/generator/" className="flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
          All options <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}

/** Two freshly generated secrets on the landing page. Rendered only in the browser: the static HTML holds a placeholder. */
export function HeroGenerator() {
  const ready = useClientReady();
  if (!ready) {
    return (
      <div className="space-y-3" aria-hidden="true">
        <div className="h-[106px] animate-pulse rounded-2xl bg-muted" />
        <div className="h-[106px] animate-pulse rounded-2xl bg-muted" />
        <div className="h-8" />
      </div>
    );
  }
  return <Live />;
}
