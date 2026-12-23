/**
 * Reads what a website demands of a password and turns it into settings.
 *
 * It understands ordinary sentences in seven languages, Apple's `passwordrules` notation and the
 * usual regular expressions. Whatever it could not follow is reported, never dropped silently.
 */
import { t } from "../i18n";
import { LIMITS } from "./limits";
import { SET_IDS, type PasswordChoices, type PasswordOptions, type SetId, type SiteRules } from "./password";
import { readNotation } from "./rules-notation";
import { readSentences } from "./rules-sentences";

export interface Span {
  from: number;
  to: number;
}

export type FactId = SetId | "length" | "spaces" | "start" | "run" | "distinct" | "avoid" | "kinds" | "personal" | "words" | "earlier" | "foreign" | "other" | "sequences" | "end";

/** What was found, before it is put into words. */
export interface Found {
  /** A language code, or the notation. */
  source: string;
  min: number | null;
  max: number | null;
  need: Record<SetId, number>;
  /** Sets that are allowed or forbidden. Not mentioned: missing. */
  sets: Partial<Record<SetId, boolean>>;
  /** The only symbols that are accepted. */
  symbols: string;
  /** They were only given as examples. */
  examples: boolean;
  avoid: string;
  start: SiteRules["start"];
  run: number;
  distinct: boolean;
  /** Where in the text each fact stands. */
  spans: Map<FactId, Span[]>;
  /** Passages that sound like a rule but were not understood. */
  unread: Span[];
}

export const emptyFound = (source: string): Found => ({
  source,
  min: null,
  max: null,
  need: { lower: 0, upper: 0, digits: 0, symbols: 0 },
  sets: {},
  symbols: "",
  examples: false,
  avoid: "",
  start: "any",
  run: 0,
  distinct: false,
  spans: new Map(),
  unread: [],
});

export function note(found: Found, id: FactId, span: Span): void {
  const known = found.spans.get(id) ?? [];
  if (!known.some((one) => one.from === span.from && one.to === span.to)) found.spans.set(id, [...known, span]);
}

export interface Fact {
  id: FactId;
  label: string;
  value: string;
  spans: Span[];
}

export interface Reading {
  source: string;
  /** Turned into settings. */
  followed: Fact[];
  /** Rules that random characters keep anyway. */
  kept: Fact[];
  /** Rules that no setting can guarantee, with what to do. */
  open: Fact[];
  /** Rules that exclude each other. Nobody can keep both, so neither is followed. */
  clash: Fact[];
  /** Passages that were not understood. */
  unread: string[];
  /** Everything the generator needs. Null when nothing was understood. */
  found: Found | null;
}

const SET_NAMES: Record<SetId, string> = { lower: "Lowercase letters", upper: "Uppercase letters", digits: "Digits", symbols: "Symbols" };

function followedFacts(found: Found): Fact[] {
  const facts: Fact[] = [];
  const add = (id: FactId, label: string, value: string) => facts.push({ id, label, value, spans: found.spans.get(id) ?? [] });
  const { min, max } = found;
  if (min !== null && max !== null) add("length", t("Length"), min === max ? t("exactly {count}", { count: min }) : t("{min} to {max}", { min, max }));
  else if (min !== null) add("length", t("Length"), t("at least {count}", { count: min }));
  else if (max !== null) add("length", t("Length"), t("at most {count}", { count: max }));
  for (const id of SET_IDS) {
    const need = found.need[id];
    const only = id === "symbols" && found.symbols !== "" ? found.symbols : "";
    const value = [
      found.sets[id] === false && need === 0 && t("not allowed"),
      need > 0 && t("at least {count}", { count: need }),
      only && (found.examples ? t("for example {symbols}", { symbols: only }) : t("only {symbols}", { symbols: only })),
      id === "symbols" && found.sets[id] === true && need === 0 && !only && t("allowed"),
    ].filter(Boolean);
    if (value.length > 0) add(id, t(SET_NAMES[id]), value.join(", "));
  }
  if (found.avoid) add("avoid", t("Characters not allowed"), found.avoid);
  if (found.spans.has("spaces")) add("spaces", t("Spaces"), t("not allowed"));
  if (found.start !== "any") add("start", t("First character"), found.start === "upper" ? t("a capital letter") : t("a letter"));
  if (found.run > 0) add("run", t("Same character in a row"), found.run === 1 ? t("never") : t("at most {count}", { count: found.run }));
  if (found.distinct) add("distinct", t("Same character twice"), t("never"));
  return facts;
}

function otherFacts(found: Found, list: readonly (readonly [FactId, string, string])[]): Fact[] {
  return list.flatMap(([id, label, value]) => {
    const spans = found.spans.get(id);
    return spans ? [{ id, label: t(label), value: t(value), spans }] : [];
  });
}

/** Takes out of `found` what contradicts itself, and says what it was. */
function takeClashes(found: Found): Fact[] {
  const facts: Fact[] = [];
  const add = (id: FactId, label: string, value: string) => facts.push({ id, label, value, spans: found.spans.get(id) ?? [] });
  const { min, max } = found;
  if (min !== null && max !== null && min > max) {
    add("length", t("Length"), t("at least {min}, but at most {max}", { min, max }));
    found.min = null;
    found.max = null;
  }
  for (const id of SET_IDS) {
    if (found.need[id] === 0 || found.sets[id] !== false) continue;
    add(id, t(SET_NAMES[id]), t("asked for, but not allowed"));
    found.need[id] = 0;
    delete found.sets[id];
  }
  const asked = SET_IDS.reduce((sum, id) => sum + found.need[id], 0);
  if (found.max !== null && asked > found.max) {
    add("length", t("Length"), t("at most {max}, but {count} characters are asked for", { max: found.max, count: asked }));
    found.max = null;
    found.need = emptyFound("").need;
  }
  if (found.start !== "any" && found.sets.upper === false && (found.start === "upper" || found.sets.lower === false)) {
    add("start", t("First character"), t("a letter, but letters are not allowed"));
    found.start = "any";
  }
  return facts;
}

export const MAX_RULES = 4000;

export function readRules(input: string): Reading {
  const text = input.slice(0, MAX_RULES);
  const found = readNotation(text) ?? readSentences(text);
  const clash = takeClashes(found);
  const followed = followedFacts(found);
  const kept = otherFacts(found, [
    ["kinds", "Several kinds of characters", "one of each kind is used"],
    ["personal", "Names and personal details", "random characters contain none"],
    ["words", "Dictionary words and common passwords", "random characters hardly ever contain one"],
    ["earlier", "Earlier passwords", "a random password is always new"],
    ["foreign", "Accented letters and emojis", "never used here"],
    ["other", "Expiry, upper and lower case matter", "nothing to set"],
  ]);
  const open = otherFacts(found, [
    ["sequences", "Runs such as abc or 123", "rare in random passwords, but not ruled out. If the site refuses one, make a new password"],
    ["end", "Last character", "cannot be set here. Check it before you use the password"],
  ]);
  return {
    source: found.source,
    followed,
    kept,
    open,
    clash,
    unread: [...found.unread].sort((a, b) => a.from - b.from).map(({ from, to }) => text.slice(from, to).replace(/\s+/g, " ").trim()),
    found: followed.length + kept.length + open.length + clash.length > 0 ? found : null,
  };
}

export const NO_LIMIT = 9999;

export function siteRulesOf(found: Found): SiteRules {
  return {
    min: Math.max(1, found.min ?? 1),
    max: Math.min(NO_LIMIT, found.max ?? NO_LIMIT),
    need: { ...found.need },
    start: found.start,
    run: found.run,
    avoid: found.avoid,
  };
}

/** The rules that are in force, in words. For the next visit, when the text they came from is gone. */
export function describeSite({ min, max, need, start, run, avoid }: SiteRules): Fact[] {
  return followedFacts({ ...emptyFound(""), min: min > 1 ? min : null, max: max < NO_LIMIT ? max : null, need, start, run, avoid });
}

/** The shortest and longest password the generator may make under the rules of a site. */
export function lengthRange(site: SiteRules | null): { min: number; max: number } {
  const { min, max } = LIMITS.password;
  if (!site) return { min, max };
  const low = Math.min(max, Math.max(min, site.min));
  return { min: low, max: Math.max(low, Math.min(max, site.max)) };
}

/** 20 characters, or as close to it as the site lets us. */
const GOOD_LENGTH = 20;

const choicesOf = ({ length, lower, upper, digits, symbols, symbolSet, excludeLookalikes, requireEach, noRepeats }: PasswordChoices): PasswordChoices => ({ length, lower, upper, digits, symbols, symbolSet, excludeLookalikes, requireEach, noRepeats });

/** The settings that follow from a reading. What the site does not mention stays as it is, and a length is never cut without need. */
export function follow(found: Found, now: PasswordOptions): PasswordOptions {
  const site = siteRulesOf(found);
  const range = lengthRange(site);
  const wish = found.min === null && found.max === null ? now.length : Math.max(now.length, GOOD_LENGTH);
  const next: PasswordChoices = {
    ...choicesOf(now),
    length: Math.min(range.max, Math.max(range.min, wish)),
    // "Three of these four kinds" is kept by using one of each.
    requireEach: now.requireEach || found.spans.has("kinds"),
    noRepeats: now.noRepeats || found.distinct,
  };
  for (const id of SET_IDS) next[id] = found.sets[id] ?? (site.need[id] > 0 || now[id]);
  if (found.symbols) next.symbolSet = found.symbols;
  return { ...next, site: { ...site, was: { before: choicesOf(now), followed: next } } };
}

/** The same settings, but the way back from them leads to somebody's own. */
export function followedFrom(own: PasswordOptions, options: PasswordOptions): PasswordOptions {
  if (!options.site) return options;
  return { ...options, site: { ...options.site, was: { before: choicesOf(withoutRules(own)), followed: choicesOf(options) } } };
}

/** The way back from `follow`: the settings from before the rules, with everything that somebody has changed by hand since then. */
export function withoutRules(now: PasswordOptions): PasswordOptions {
  const was = now.site?.was;
  const next = choicesOf(was ? was.before : now);
  const take = <K extends keyof PasswordChoices>(key: K, followed: PasswordChoices) => {
    if (now[key] !== followed[key]) next[key] = now[key];
  };
  if (was) for (const key of Object.keys(next) as (keyof PasswordChoices)[]) take(key, was.followed);
  return { ...next, site: null };
}
