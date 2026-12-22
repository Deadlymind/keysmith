import { Workspace } from "@/workspace/Workspace";
import { metaOf } from "../meta";

export const metadata = metaOf(
  "/generator/",
  "Password, passphrase and PIN generator · Keysmith",
  "Generate random passwords, EFF word-list passphrases, PINs and pronounceable passwords in your browser. See entropy and time to crack, check a password locally, and generate up to 500 at once.",
);

export default function GeneratorPage() {
  return <Workspace />;
}
