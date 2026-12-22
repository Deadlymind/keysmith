import type { Metadata } from "next";

export const site = {
  name: "Keysmith",
  tagline: "Free password and passphrase generator",
  description:
    "Generate strong random passwords, passphrases, PINs and pronounceable passwords in your browser for free. See the entropy and time to crack, check a password's strength locally, and generate in bulk. Nothing leaves your device.",
  /** Both workflows set NEXT_PUBLIC_SITE_URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://keysmith.deadlymind.com").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/keysmith",
  wordlist: "https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases",
  keywords: [
    "password generator",
    "passphrase generator",
    "random password generator",
    "strong password generator",
    "diceware passphrase",
    "password strength checker",
    "password entropy calculator",
    "password rules",
    "pin generator",
    "pronounceable password generator",
    "bulk password generator",
    "api key generator",
    "env secret generator",
    "ssh key generator",
    "uuid generator",
    "wifi qr code",
  ],
} as const;

const card = { url: "/social/en.png", width: 1200, height: 630, alt: "Keysmith — free password and passphrase generator" };

/** Title, description and card of one page. */
export function metaOf(path: string, title?: string, description: string = site.description): Metadata {
  const full = title ? `${title} · ${site.name}` : `${site.name} — ${site.tagline}`;
  return {
    title: full,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: site.name, title: full, description, url: path, images: [card] },
    twitter: { card: "summary_large_image", title: full, description, images: [card] },
  };
}
