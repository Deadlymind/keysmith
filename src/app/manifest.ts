import { appManifest } from "@/kit/manifest";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest("keysmith", {
    description: "Create strong passwords, passphrases, PINs and keys for code in your browser. Nothing leaves your device.",
    themeColor: "#0e2930",
    backgroundColor: "#0e2930",
    shortcuts: [
      { name: "New password", url: "/generator/?make=password" },
      { name: "New passphrase", url: "/generator/?make=passphrase" },
      { name: "Check a password", url: "/generator/?tab=check" },
    ],
  });
}
