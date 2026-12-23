import { Workspace } from "@/workspace/Workspace";
import { metaOf, titles } from "../meta";

export const metadata = metaOf(
  "/generator/",
  titles.generator,
  "Generate random passwords, EFF word-list passphrases, PINs and pronounceable passwords in your browser. See entropy and time to crack, check a password locally, and generate up to 500 at once.",
);

export default function GeneratorPage() {
  return <Workspace />;
}
