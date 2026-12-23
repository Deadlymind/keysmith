import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "Keysmith generates and checks passwords entirely in your browser. No uploads, no accounts, no database, no analytics and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "Keysmith never receives your passwords. Everything is generated and checked by code running inside your own browser tab. There are no servers that process passwords, no database and no user accounts.",
    ],
  },
  {
    title: "Generated passwords",
    body: [
      "Passwords, passphrases and PINs are created on your device with your browser's cryptographically secure random number generator (crypto.getRandomValues). They are shown on screen and kept in the tab's memory only.",
      "The session history and bulk lists are also held in memory only. They are never written to local storage, cookies or any other storage, and they disappear when you reload or close the page. You can clear the history at any time.",
      "Files you download from bulk generation are created in your browser and saved directly to your device.",
    ],
  },
  {
    title: "The password checker",
    body: [
      "Anything you type into \"Check a password\" is analysed by code in the page. It is not sent over the network, not stored, not logged and not compared against any online service or breach database. Returning to the generator or closing the page clears your input.",
      "The field is set up so that browsers do not offer to save, autofill, spell-check or translate what you type.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "Keysmith does not collect, store or transmit your passwords, your settings or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain passwords, because passwords are never part of any request.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "Keysmith does not use tracking or advertising cookies. Your browser saves your language, theme and generator settings (mode, length, character sets, separator and similar choices) locally. These preferences contain no passwords. “Reset all” clears the generator settings. You can clear all preferences in your browser settings.",
    ],
  },
  {
    title: "Clipboard",
    body: [
      "Keysmith copies a password or list to the clipboard only when you ask it to. If clipboard auto-clear is on, it empties the clipboard after the time you chose. It reads the clipboard only to avoid erasing something else you copied in the meantime, and only if your browser already permits reading without asking. Keysmith never asks for that permission.",
      "Clipboard history features of your operating system or other apps may keep their own copy of what you copy. A web page cannot remove those.",
    ],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded. Fonts are bundled with the site rather than fetched from a font service. The passphrase word list (the EFF Large Wordlist) is bundled too, so choosing words makes no network request.",
    ],
  },
  {
    title: "Working offline",
    body: [
      "Once the generator and your chosen language have loaded, you can disconnect and keep generating and checking passwords. Switching to a new language may require a connection.",
    ],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-medium text-brand-ink">Privacy</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 22, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/40 bg-brand-soft/60 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-ink" />
        <p className="text-[15px]">
          <strong>Your passwords stay on your device.</strong> Keysmith has no backend: it cannot see, store or share anything you generate or check.
        </p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {s.title === "Cookies and local storage" ? <DesignNote /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
