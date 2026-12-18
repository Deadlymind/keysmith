export const siteConfig = {
  name: "Keysmith",
  tagline: "Free password and passphrase generator",
  description:
    "Generate strong random passwords, passphrases, PINs and pronounceable passwords in your browser for free. See the entropy and time to crack, check a password's strength locally, and generate in bulk. Nothing leaves your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  keywords: [
    "password generator",
    "passphrase generator",
    "random password generator",
    "strong password generator",
    "diceware passphrase",
    "password strength checker",
    "password entropy calculator",
    "pin generator",
    "pronounceable password generator",
    "bulk password generator",
  ],
};

export const navLinks = [
  { href: "/generator/", label: "Generator" },
  { href: "/generator/?tab=check", label: "Check a password" },
  { href: "/#features", label: "Features" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];
