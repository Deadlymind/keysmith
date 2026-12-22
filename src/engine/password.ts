import { locale, t } from "../i18n";
import { isTangled, passwordCounter, type CountedRules } from "./count";
import { LIMITS } from "./limits";
import { comma, invalid, ready, twoDecimals, type Plan } from "./plan";

export const LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
export const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const DIGITS = "0123456789";
export const DEFAULT_SYMBOLS = "!@#$%^&*()-_=+[]{};:,.?";
export const ALL_SYMBOLS = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
export const SAFE_SYMBOLS = "!@#$%^&*";
/** Characters that are easy to confuse in many fonts. */
export const LOOKALIKES = "0Oo1lI|";

export type SetId = "lower" | "upper" | "digits" | "symbols";
export const SET_IDS: readonly SetId[] = ["lower", "upper", "digits", "symbols"];

/** What a site demands on top of the switches. */
export interface SiteRules {
  /** The accepted length. */
  min: number;
  max: number;
  /** At least this many characters of each set. */
  need: Record<SetId, number>;
  /** What the first character has to be. */
  start: "any" | "letter" | "upper";
  /** The same character at most this often in a row. 0 for no limit. */
  run: number;
  /** Characters that are not allowed. */
  avoid: string;
  /** The settings from before the rules, and what the rules made of them. This is the way back. */
  was?: { before: PasswordChoices; followed: PasswordChoices };
}

/** Everything that somebody can set by hand. */
export interface PasswordChoices extends Record<SetId, boolean> {
  length: number;
  /** The symbols to draw from when `symbols` is on. */
  symbolSet: string;
  excludeLookalikes: boolean;
  /** Every selected set appears at least once. */
  requireEach: boolean;
  noRepeats: boolean;
}

export interface PasswordOptions extends PasswordChoices {
  site: SiteRules | null;
}

export interface CharSet {
  id: SetId;
  label: string;
  chars: string[];
}

/** The distinct symbols in a user-typed set. Letters and digits of any script, combining marks, spaces and control characters are dropped. */
export function parseSymbolSet(input: string): string[] {
  const seen = new Set<string>();
  for (const ch of Array.from(input)) {
    if (/[\p{L}\p{N}\p{M}\s\p{C}]/u.test(ch)) continue;
    seen.add(ch);
  }
  return [...seen];
}

const LABELS: Record<SetId, string> = { lower: "lowercase letters", upper: "uppercase letters", digits: "digits", symbols: "symbols" };

/** The character sets a password is drawn from. Sets never overlap. */
export function passwordCharSets(options: PasswordOptions): CharSet[] {
  const left = (options.excludeLookalikes ? LOOKALIKES : "") + (options.site?.avoid ?? "");
  const all: Record<SetId, string[]> = { lower: [...LOWERCASE], upper: [...UPPERCASE], digits: [...DIGITS], symbols: parseSymbolSet(options.symbolSet) };
  return SET_IDS.filter((id) => options[id]).map((id) => ({ id, label: LABELS[id], chars: all[id].filter((one) => !left.includes(one)) }));
}

/** Dragging the length asks for many lengths under the same rules, so the last counter is kept. */
let kept: { key: string; counter: ReturnType<typeof passwordCounter> } | undefined;
function counterFor(rules: CountedRules): ReturnType<typeof passwordCounter> {
  const key = JSON.stringify(rules);
  if (kept?.key !== key) kept = { key, counter: passwordCounter(rules) };
  return kept.counter;
}

const isLetters = (id: SetId) => id === "lower" || id === "upper";

export function planPassword(options: PasswordOptions, lang = locale()): Plan {
  const { length, requireEach, noRepeats, site } = options;
  const sets = passwordCharSets(options);
  if (sets.length === 0) return invalid(t("Turn on at least one character set."));
  const empty = sets.find((set) => set.chars.length === 0);
  if (empty) {
    return invalid(empty.id === "symbols" ? t("The symbol set is empty. Add some symbols or turn symbols off.") : t("No {set} are left after exclusions.", { set: t(empty.label) }));
  }
  const pool = sets.reduce((sum, set) => sum + set.chars.length, 0);
  if (noRepeats && length > pool) {
    return invalid(
      t("Only {pool} different characters are available, so a {length}-character password has to repeat some. Shorten it, add character sets, or allow repeats.", { pool, length }),
    );
  }
  if (requireEach && length < sets.length) {
    return invalid(t("A password needs at least {count} characters to include one from each selected set.", { count: sets.length }));
  }
  const missing = site ? SET_IDS.find((id) => site.need[id] > 0 && !options[id]) : undefined;
  if (missing) return invalid(t("The site asks for {set}, but they are switched off.", { set: t(LABELS[missing]) }));
  if (site && site.min > LIMITS.password.max) return invalid(t("The site wants at least {count} characters. Keysmith makes up to {max}.", { count: site.min, max: LIMITS.password.max }));
  if (site && site.max < LIMITS.password.min) return invalid(t("The site accepts at most {count} characters. A password here has at least {min}.", { count: site.max, min: LIMITS.password.min }));
  const start = site?.start ?? "any";
  if (start !== "any" && !sets.some((set) => set.id === "upper" || (start === "letter" && set.id === "lower"))) {
    return invalid(t("The site wants a letter at the start, but those letters are switched off."));
  }

  const rules: CountedRules = {
    sets: sets.map((set) => ({
      size: set.chars.length,
      min: Math.max(requireEach ? 1 : 0, site?.need[set.id] ?? 0),
      first: start === "any" || (start === "letter" ? isLetters(set.id) : set.id === "upper"),
    })),
    distinct: noRepeats,
    run: site?.run ?? 0,
  };
  if (isTangled(rules, length)) return invalid(t("So many rules at once cannot be worked out for {length} characters. Make the password shorter or loosen a rule.", { length }));
  const counted = counterFor(rules)(length);
  if (counted.total === 0n) return invalid(t("No password of {length} characters can follow all of these rules. Make it longer or loosen a rule.", { length }));

  const separator = comma(lang);
  const groups = sets.map((set) => {
    if (lang === "en") return `${set.chars.length} ${set.chars.length === 1 ? set.label.slice(0, -1) : set.label}`;
    // In this list "Digits" names a category, not the unit after a length input.
    return `${set.id === "digits" ? t("Digits") : t(set.label)} (${set.chars.length})`;
  });
  const explain = [t("{length} characters from a pool of {pool} ({sets})", { length, pool, sets: groups.join(separator) })];
  const named = [noRepeats && t("no repeated characters"), requireEach && sets.length > 1 && t("at least one from each set"), site && t("the site's rules")].filter(Boolean);
  const plan = ready(counted.total, explain, (rng) => [
    {
      kind: "free",
      text: counted
        .draw(rng)
        .map(([set, member]) => sets[set].chars[member])
        .join(""),
    },
  ]);
  if (named.length > 0) {
    const lost = length * Math.log2(pool) - plan.bits;
    explain.push(t("Rules ({rules}) remove some combinations: {bits} bits less than free choice", { rules: named.join(separator), bits: twoDecimals(lost, lang) }));
  }
  return plan;
}
