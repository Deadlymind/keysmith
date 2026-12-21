import { plural } from "@/i18n";

export function characterCount(count: number) {
  return plural(count, "{count} character", "{count} characters");
}
