"use client";

import { rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { KeyRound, ShieldCheck, ShieldQuestion } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checker } from "./checker";
import { Generator } from "./generator";
import { useClientReady } from "./use-client-ready";

function Skeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="h-9 w-80 max-w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-44 animate-pulse rounded-2xl bg-muted" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-96 animate-pulse rounded-2xl bg-muted" />
        <div className="h-96 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  );
}

export function Workspace() {
  useLocale();
  const ready = useClientReady();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = params.get("tab") === "check" ? "check" : "generate";
  const [before, after] = t("Keysmith uses {api} in your browser. Your passwords are never sent or saved.").split("{api}");

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{tab === "check" ? "Check a password" : "Password generator"}</h1>
          <p translate="no" className="mt-1.5 text-sm text-muted-foreground">
            <ShieldCheck className="me-1.5 inline size-4 align-[-3px] text-brand-ink" />
            {before}<code dir="ltr" className="font-mono text-[13px]">crypto.getRandomValues</code>{after}
          </p>
        </div>
      </div>

      <Tabs
        dir={rtl() ? "rtl" : "ltr"}
        value={tab}
        onValueChange={(next) => {
          const query = new URLSearchParams();
          const lang = new URLSearchParams(window.location.search).get("lang");
          if (next === "check") query.set("tab", "check");
          if (lang) query.set("lang", lang);
          router.replace(query.size ? `${pathname}?${query}` : pathname, { scroll: false });
        }}
        className="mt-6 gap-6"
      >
        <TabsList className="min-h-10 max-w-full items-stretch group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="generate" className="h-auto min-w-0 flex-auto px-3 py-1.5 whitespace-normal sm:px-4">
            <KeyRound /> Generate
          </TabsTrigger>
          <TabsTrigger value="check" className="h-auto min-w-0 flex-auto px-3 py-1.5 whitespace-normal sm:px-4">
            <ShieldQuestion /> Check a password
          </TabsTrigger>
        </TabsList>

        {/* The generator stays mounted while the checker is open, so its session history survives. */}
        <TabsContent value="generate" forceMount hidden={tab !== "generate"}>
          {ready ? <Generator active={tab === "generate"} /> : <Skeleton />}
        </TabsContent>
        {/* The checker is unmounted when it is not showing, which discards whatever was typed. */}
        <TabsContent value="check">{ready ? <Checker /> : <Skeleton />}</TabsContent>
      </Tabs>
    </div>
  );
}
