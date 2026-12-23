"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type MouseEvent, Suspense, useEffect } from "react";
import { titles } from "@/app/meta";
import { MODES, type Mode } from "@/engine/settings";
import { useLocale } from "@/use-locale";
import { Rack } from "@/bench/Rack";
import { loadSettings, saveSettings } from "@/bench/remembered";
import { Loupe } from "@/bench/Silhouette";
import { useAlive } from "@/bench/useAlive";
import { useBench } from "@/bench/useBench";
import { madeHere } from "@/bench/visit";
import { asked } from "./asked";
import { Checker } from "./Checker";
import { Generator } from "./Generator";
import { Pledge } from "./Pledge";
import "./workspace.css";

function Room({ alive, checking, make }: { alive: boolean; checking: boolean; make: string | null }) {
  useLocale();
  const bench = useBench({ alive, keep: true, begin: (stored) => asked(stored, make) });
  const router = useRouter();
  const pathname = usePathname();

  // The wish in the address has been granted. Without it a reload keeps what was chosen since.
  useEffect(() => {
    if (!make) return;
    saveSettings(asked(loadSettings(), make));
    const address = new URL(window.location.href);
    address.searchParams.delete("make");
    window.history.replaceState(null, "", address);
  }, [make]);

  useEffect(() => {
    if (!checking) return;
    document.title = titles.check;
    return () => {
      // The next page brings a title of its own.
      if (window.location.pathname.startsWith("/generator")) document.title = titles.generator;
    };
  }, [checking]);

  const go = (tab: "check" | null) => {
    const query = new URLSearchParams();
    const lang = new URLSearchParams(window.location.search).get("lang");
    if (tab) query.set("tab", tab);
    if (lang) query.set("lang", lang);
    router.push(query.size > 0 ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const choose = (mode: Mode) => {
    if (checking) go(null);
    if (mode !== bench.settings.mode) bench.change({ ...bench.settings, mode });
  };

  return (
    <div className="room">
      <div className="wide room-head">
        <h1>{checking ? "Check a password" : "Password generator"}</h1>
        <Pledge checking={checking} />
      </div>
      <div className="mat-rail">
        <Rack modes={MODES} mode={checking ? null : bench.settings.mode} onChange={choose}>
          <Link
            href="/generator/?tab=check"
            className="hook"
            aria-current={checking ? "page" : undefined}
            onClick={(event: MouseEvent) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              if (!checking) go("check");
            }}
          >
            <span className="hook-name">Check a password</span>
            <Loupe />
          </Link>
        </Rack>
      </div>
      {/* Taken off the page when it is not showing, which drops whatever was typed. */}
      {checking ? <Checker made={(text) => (bench.finished && bench.cut.text === text ? bench.cut.bits : madeHere(text))} /> : null}
      {/* Stays, so that the key is still on the bench when the visitor comes back. */}
      <div hidden={checking}>
        <Generator bench={bench} alive={alive} active={!checking} wish={make} onCheck={() => go("check")} />
      </div>
    </div>
  );
}

function FromAddress() {
  const params = useSearchParams();
  const alive = useAlive();
  return <Room key={alive ? "alive" : "delivered"} alive={alive} checking={params.get("tab") === "check"} make={params.get("make")} />;
}

export function Workspace() {
  return (
    <Suspense fallback={<Room alive={false} checking={false} make={null} />}>
      <FromAddress />
    </Suspense>
  );
}
