import type { Metadata } from "next";
import { Suspense } from "react";
import { Workspace } from "@/components/tool/workspace";

export const metadata: Metadata = {
  title: "Password, passphrase and PIN generator",
  description:
    "Generate random passwords, EFF word-list passphrases, PINs and pronounceable passwords in your browser. See entropy and time to crack, check a password locally, and generate up to 500 at once.",
  alternates: { canonical: "/generator/" },
};

export default function GeneratorPage() {
  return (
    <Suspense>
      <Workspace />
    </Suspense>
  );
}
