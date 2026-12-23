import type { ReactNode } from "react";
import { DesignNote } from "@/design/DesignSwitch";
import { metaOf } from "../meta";
import { ClearSaved } from "./ClearSaved";
import "../reading.css";

export const metadata = metaOf(
  "/privacy/",
  "Privacy policy · Keysmith",
  "Keysmith generates and checks passwords entirely in your browser. No uploads, no accounts, no database, no analytics and no tracking.",
);

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="subject">
      <h2>{title}</h2>
      <div className="prose">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="wide page">
      <div className="page-head">
        <h1>Privacy policy</h1>
        <p>Keysmith has no backend: it cannot see, store or share anything you generate or check.</p>
      </div>
      <Part title="What you generate">
        <p>
          Passwords, passphrases, PINs, tokens and key pairs are created on your device with your browser&apos;s cryptographically secure random number generator (crypto.getRandomValues) and its own cryptography. They are shown on screen and kept in the tab&apos;s memory only.
        </p>
        <p>
          The session history and bulk lists are also held in memory only. They are never written to local storage, cookies or any other storage, and they disappear when you reload or close the page. You can clear the history at any time.
        </p>
        <p>Files you save are created in your browser and go straight to your device. They are not encrypted, so delete them when you no longer need them.</p>
      </Part>
      <Part title="What you type in">
        <p>
          Anything you type into &quot;Check a password&quot; is analysed by code in the page. It is not sent over the network, not stored, not logged and not compared against any online service or breach database. Returning to the generator or closing the page clears your input.
        </p>
        <p>The field is set up so that browsers do not offer to save, autofill, spell-check or translate what you type.</p>
        <p>The rules of a website that you paste and the name of your Wi-Fi network stay in the tab&apos;s memory. They are gone when you reload or close the page.</p>
      </Part>
      <Part title="What this browser saves">
        <p>
          Your language, the theme and your generator settings, so that you find them as you left them: mode, length, character sets, the limits read from a website&apos;s rules, your pattern, the prefix of a token, the names in a .env file and the comment of an SSH key. No password is among them, unless you write one into a pattern or a comment yourself. They are not sent anywhere, but other people who use this browser profile can see them.
        </p>
        <p>A copy of this site is kept as well, so that it opens without a connection. Your browser removes both when you clear the data of this site.</p>
        <DesignNote />
        <ClearSaved />
      </Part>
      <Part title="Clipboard">
        <p>
          Keysmith copies a password or list to the clipboard only when you ask it to. If you want, it empties the clipboard after the time you chose. A web page can only do that while you look at it, so it happens then or as soon as you are back on the tab, and some browsers wait for a click. If you close the tab before, the password stays in the clipboard.
        </p>
        <p>
          Whatever is in the clipboard at that moment is erased, even if you copied it later. Only where your browser already lets this page read the clipboard does Keysmith look first and leave other things alone. It never asks for that permission.
        </p>
        <p>Clipboard history features of your operating system or other apps may keep their own copy of what you copy. A web page cannot remove those.</p>
      </Part>
      <Part title="What the server sees">
        <p>
          The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain passwords, because passwords are never part of any request.
        </p>
        <p>
          No third-party analytics, advertising or tracking scripts are loaded. Fonts are bundled with the site rather than fetched from a font service. The passphrase word list (the EFF Large Wordlist) is bundled too, so choosing words makes no network request.
        </p>
      </Part>
      <Part title="Changes to this policy">
        <p>If this policy changes, the updated version will be published on this page with a new revision date.</p>
        <p>Last updated: 23 December 2026</p>
      </Part>
    </div>
  );
}
