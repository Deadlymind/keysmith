"use client";

import { Menu, Monitor, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import { type ReactNode, Suspense, useEffect, useRef } from "react";
import { useAlive } from "@/bench/useAlive";
import { DesignSwitch } from "@/design/DesignSwitch";
import { t } from "@/i18n";
import { Kit, LoadoutButton } from "@/kit";
import { LanguageMenu } from "./language";
import { site } from "./meta";

const pages = [
  { href: "/generator/", title: "Generator" },
  { href: "/generator/?tab=check", title: "Check a password" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;
const CHECK = pages[1].href;

function Links({ here }: { here: string }) {
  return pages.map(({ href, title }) => (
    <Link key={href} href={href} aria-current={here === href ? "page" : undefined}>
      {title}
    </Link>
  ));
}

/** Two of the pages share an address and differ in what follows the question mark. */
function LinksHere() {
  const path = usePathname().replace(/\/?$/, "/");
  const checking = useSearchParams().get("tab") === "check";
  return <Links here={path === "/generator/" && checking ? CHECK : path} />;
}

function PageLinks() {
  return (
    <Suspense fallback={<Links here="" />}>
      <LinksHere />
    </Suspense>
  );
}

const THEMES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  const alive = useAlive();
  return (
    <>
      <button type="button" className="icon-button" aria-label="Change theme" title="Change theme" popoverTarget="theme-menu">
        <Sun size={20} aria-hidden="true" className="only-light" />
        <Moon size={20} aria-hidden="true" className="only-dark" />
      </button>
      <div id="theme-menu" popover="auto" className="menu theme-menu" role="group" aria-label="Change theme">
        {THEMES.map(({ value, label, Icon }) => (
          <button key={value} type="button" aria-pressed={alive && theme === value} popoverTarget="theme-menu" popoverTargetAction="hide" onClick={() => setTheme(value)}>
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** The pages on a small screen. */
function PageMenu() {
  const menu = useRef<HTMLElement>(null);
  const here = usePathname();
  useEffect(() => {
    if (menu.current?.matches(":popover-open")) menu.current.hidePopover();
  }, [here]);
  return (
    <>
      <button type="button" className="icon-button page-menu-button" aria-label="Menu" popoverTarget="page-menu">
        <Menu size={22} aria-hidden="true" />
      </button>
      <nav ref={menu} id="page-menu" popover="auto" className="menu page-menu" aria-label={t("Menu")} onClick={() => menu.current?.hidePopover()}>
        <PageLinks />
        <DesignSwitch here="new" row />
      </nav>
    </>
  );
}

function Frame({ children }: { children: ReactNode }) {
  // On the bench itself the palette has its own command for the check, which keeps the key where it is.
  const atBench = usePathname().startsWith("/generator");
  return (
    <>
      <a href="#content" className="skip">
        Skip to the content
      </a>
      <header className="top">
        <Link href="/" className="brand" translate="no">
          {/* eslint-disable-next-line @next/next/no-img-element -- a drawing of 1 KB */}
          <img src="/kit/icons/keysmith.svg" alt="" width={36} height={36} />
          {site.name}
        </Link>
        <nav className="top-pages" aria-label="Main">
          <PageLinks />
        </nav>
        <div className="top-tools">
          <DesignSwitch here="new" />
          <LanguageMenu />
          <ThemeMenu />
          <PageMenu />
          <LoadoutButton />
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <footer className="bottom">
        <div className="wide">
          <p className="bottom-promise">Your passwords stay on your device.</p>
          <nav aria-label="Footer">
            <Link href="/privacy/">Privacy</Link>
            <Link href="/faq/">FAQ</Link>
            <a href={site.source} target="_blank" rel="noreferrer">
              Source on GitHub
            </a>
            <a href="https://deadlymind.com/loadout" translate="no">
              Loadout
            </a>
          </nav>
          <p className="bottom-credit">
            <a href={site.wordlist} target="_blank" rel="noreferrer">
              The passphrases use the EFF Large Wordlist, licensed under CC BY 3.0 US.
            </a>
          </p>
        </div>
      </footer>
      <Kit app="keysmith" pages={[{ href: "/", title: "Home" }, ...pages.filter((page) => !atBench || page.href !== CHECK)]} />
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <Frame>{children}</Frame>
    </ThemeProvider>
  );
}
