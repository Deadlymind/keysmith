import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Mono, Inclusive_Sans, Roboto_Slab, Rokkitt } from "next/font/google";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { LanguageRuntime } from "./language";
import { metaOf, site } from "./meta";
import { Shell } from "./shell";
import "./globals.css";

const rokkitt = Rokkitt({ subsets: ["latin"], display: "swap", variable: "--font-rokkitt" });
// Rokkitt has no Cyrillic letters. Browsers only fetch this one for a page that needs it.
const slab = Roboto_Slab({ subsets: ["cyrillic"], preload: false, display: "swap", variable: "--font-cyrillic" });
const inclusive = Inclusive_Sans({ subsets: ["latin"], display: "swap", variable: "--font-inclusive" });
// Drawn for people with low vision: 0 and O, 1, l and I cannot be mistaken for each other.
const atkinson = Atkinson_Hyperlegible_Mono({ subsets: ["latin"], display: "swap", variable: "--font-atkinson" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  ...metaOf("/", "Keysmith — Free password and passphrase generator"),
  keywords: [...site.keywords],
  applicationName: site.name,
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  robots: { index: true, follow: true },
  // Secrets are shown on screen: ask browsers not to offer translation, which would send page text away.
  other: { google: "notranslate" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e1e9e8" },
    { media: "(prefers-color-scheme: dark)", color: "#0e2930" },
  ],
};

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" translate="no" className={`${rokkitt.variable} ${slab.variable} ${inclusive.variable} ${atkinson.variable}`} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
