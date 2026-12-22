/**
 * Rules in ordinary sentences. The text is cut into clauses, every phrase with a meaning becomes one
 * letter (see `Meaning`), and the row of letters is read with patterns: "between 8 and 16 characters,
 * at least one digit and no spaces" is `bN&NC,>ND&!_`.
 */
import { ALL_SYMBOLS, SET_IDS, type SetId } from "./password";
import { emptyFound, note, type FactId, type Found, type Span } from "./rules";
import { FILLERS, lexicons, type Lexicon, type Meaning } from "./site-words";

/** Besides the meanings: a number, symbols, an item that nobody knows, a comma, the end of a sentence. */
type Kind = Meaning | "N" | "G" | "?" | "," | "|";

interface Token extends Span {
  kind: Kind;
  /** The number of an `N`. */
  value: number;
  /** The symbols of a `G`. */
  signs: string;
  /** "a", "une", "ein": a number only in front of something that can be counted. */
  article?: boolean;
  /** Written as a range, like A-Z. */
  range?: boolean;
  /** Could be a symbol or ordinary punctuation. */
  weak?: boolean;
  /** Symbols that only illustrate the word before them. */
  example?: boolean;
}

/* ------------------------------------------------------------------ letters */

const SIMPLE: Record<string, string> = { "’": "'", "‘": "'", "ʼ": "'", "´": "'", "“": '"', "”": '"', "„": '"', "«": '"', "»": '"', "–": "-", "—": "-", "‑": "-", "−": "-", "…": "..", ß: "ss", œ: "oe", æ: "ae", "\u00a0": " ", "\u202f": " ", "\t": " ", "\r": "\n" };

/** Lower case without accents. `at` gives the place in the original for every letter. */
function simplified(text: string): { plain: string; at: number[] } {
  let plain = "";
  const at: number[] = [];
  let index = 0;
  for (const sign of text) {
    const simple = SIMPLE[sign] ?? sign.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    for (let unit = 0; unit < simple.length; unit += 1) at.push(index);
    plain += simple;
    index += sign.length;
  }
  at.push(index);
  return { plain, at };
}

/* ------------------------------------------------------------------- tokens */

interface Entry {
  kind: Kind;
  value?: number;
  signs?: string;
  article?: boolean;
}
interface Dictionary {
  phrases: Map<string, Entry>;
  longest: number;
}

const dictionaries = new Map<string, Dictionary>();
function dictionaryOf(language: string, lexicon: Lexicon): Dictionary {
  const known = dictionaries.get(language);
  if (known) return known;
  const phrases = new Map<string, Entry>();
  const add = (list: string, entry: Entry) => {
    for (const phrase of list.split("|")) if (!phrases.has(phrase)) phrases.set(phrase, entry);
  };
  for (const [value, list] of Object.entries(lexicon.numbers)) add(list, { kind: "N", value: Number(value), article: value === "1" && language !== "en" });
  for (const [kind, list] of Object.entries(lexicon.phrases)) add(list, { kind: kind as Meaning });
  for (const [signs, list] of Object.entries(lexicon.signs)) add(list, { kind: "G", signs });
  add("abc|abcd|abcde|xyz|qwerty|qwertz|azerty|asdf", { kind: "q" });
  add("aaa|aaaa", { kind: "x" });
  const dictionary = { phrases, longest: Math.max(...[...phrases.keys()].map((phrase) => phrase.split(" ").length)) };
  dictionaries.set(language, dictionary);
  return dictionary;
}

const ABBREVIATIONS = new Set("e g i z b p ex ej bijv bv es etc min max mind inkl incl ca approx no nr vs".split(" "));
const STRONG = /[@#$%^&*_=~|\\<>{}[\]+?!`]/;
const isSign = (sign: string) => ALL_SYMBOLS.includes(sign);

/**
 * The symbols listed in the text between two words. Ordinary punctuation gives an empty string.
 * `listed` is true behind other symbols, "or", "no" and the like, `opens` when a word follows directly.
 */
function signsIn(gap: string, listed: boolean, opens: boolean): { signs: string; weak: boolean } {
  const none = { signs: "", weak: false };
  // French puts a blank before "!" and "?", and a quotation mark right before a word opens a quotation.
  if (!listed && /^\s[!?;:]\s*$/.test(gap)) return none;
  if (/^\s["'.,]$/.test(gap)) return listed && !opens ? { signs: gap[1], weak: true } : none;
  let text = gap.replace(/^(?:\s*:|[,.;]+)(?=\s)/, "").replace(/[.,;:]\s*$/, (end, at: number) => (at > 0 && !/\s/.test(gap[gap.length - end.length - 1] ?? " ") ? "" : end)).trim();
  text = text.replace(/^:(?=\S{2,})/, "");
  let wrapped = false;
  for (;;) {
    const first = text[0];
    const last = text.at(-1);
    const inner = text.slice(1, -1);
    if (text.length > 2 && ((first === "(" && last === ")" && !/^[^(]*\)/.test(inner)) || (first === "[" && last === "]" && !inner.startsWith("]")) || (first === last && /["'`]/.test(first)))) {
      text = inner.trim();
      wrapped = true;
    } else if (first === "(" && !text.includes(")")) text = text.slice(1).trim();
    else if (last === ")" && !text.includes("(")) text = text.slice(0, -1).trim();
    else break;
  }
  if (text === "") return none;
  const byComma = text.split(/\s*[,،、]\s*/).map((piece) => (/^(["'`]).\1$/.test(piece) ? piece[1] : piece));
  const pieces = byComma.length > 1 && byComma.every((piece) => piece.length <= 1) ? byComma.map((piece) => piece || ",") : text.split(/\s+/).map((piece) => (/^(["'`]).\1,?$/.test(piece) ? piece[1] : piece));
  const signs = [...new Set(pieces.join(""))].filter(isSign).join("");
  if (signs === "") return none;
  if (signs.length >= 3 || (signs.length === 2 && STRONG.test(signs))) return { signs, weak: false };
  if (signs.length === 2) return { signs, weak: true };
  if (signs === "&" || signs === "+") return none;
  if (STRONG.test(signs) && (wrapped || /\s/.test(gap[0] ?? " "))) return { signs, weak: false };
  return wrapped || /^\s.\s$/.test(gap) || /^\s*:\s+\S\s*$/.test(gap) ? { signs, weak: true } : none;
}

const TO = "(?:['’]? ?[-–] ?['‘]?| through | to | bis )";
const DOTS = ",? ?(?:\\.\\.+|…),? ?";
const RANGES = new RegExp(`(?<upper>(?<![A-Z])A(?:${TO}|, ?B, ?C${DOTS})Z(?![A-Z]))|(?<lower>(?<![a-z])a(?:${TO}|, ?b, ?c${DOTS})z(?![a-z]))|(?<digits>(?<!\\d)0(?:${TO}|, ?1, ?2${DOTS})9(?!\\d)|\\b[Bb]ase[- ]10 digits?\\b)`, "g");

const EXAMPLE = /^(?:e\. ?g\.|eg\.?|z\. ?b\.|p\. ?ej\.|p\. ?ex\.|ad es\.|bijv\.|bv\.)(?=[\s,:])/;

/** Where an item of a list ends: "1 upper, 1 special" */
const ITEM_END = /^\s*(?:$|[\n,.;:()/&+|]|(?:and|or)\b)/;

/** "No runs like 1234 or 111": such a number is an example and no amount. */
function exampleIn(number: string, previous: Kind | undefined): Kind | undefined {
  if (number.length < 3 || !previous || !/[,&!zqxG]/.test(previous)) return undefined;
  const [step, ...others] = new Set([...number].slice(1).map((digit, place) => Number(digit) - Number(number[place])));
  if (others.length > 0 || Math.abs(step) > 1) return undefined;
  return step === 0 ? "x" : "q";
}

function tokensOf(text: string, dictionary: Dictionary): { tokens: Token[]; known: number } {
  const tokens: Token[] = [];
  let known = 0;
  const { plain, at } = simplified(text);
  const push = (kind: Kind, from: number, to: number, more: Partial<Token> = {}) => tokens.push({ kind, from: at[from], to: at[to], value: 0, signs: "", ...more });

  /** Ranges are found in the original, where the case still shows. */
  const ranges = new Map<number, { end: number; kind: Kind }>();
  const place = new Map(at.map((original, index) => [original, index]));
  for (const match of text.matchAll(RANGES)) {
    const start = place.get(match.index);
    const end = place.get(match.index + match[0].length);
    if (start !== undefined && end !== undefined) ranges.set(start, { end, kind: match.groups?.upper ? "U" : match.groups?.lower ? "L" : "D" });
  }

  const wordAt = (index: number) => /^[a-z]+/.exec(plain.slice(index, index + 40))?.[0] ?? "";

  // Words that are in no dictionary. When they fill the place of an item, they are remembered as one.
  let strange: { from: number; to: number; words: string[] } | undefined;
  const settle = (ends: boolean) => {
    const run = strange;
    strange = undefined;
    if (!run || !ends || !/[,&!M]/.test(tokens.at(-1)?.kind ?? "")) return;
    const words = run.words.filter((word) => word.length > 2 && !FILLERS.has(word) && !ABBREVIATIONS.has(word));
    if (words.length > 0 && words.length <= 3) push("?", run.from, run.to);
  };

  let index = 0;
  let before = "";
  let lineStart = true;
  while (index < plain.length) {
    const range = ranges.get(index);
    if (range) {
      settle(false);
      push(range.kind, index, range.end, { range: true });
      index = range.end;
      before = "";
      continue;
    }
    const example = before === "" || lineStart ? EXAMPLE.exec(plain.slice(index, index + 8))?.[0] : undefined;
    if (example) {
      settle(false);
      push("z", index, index + example.length);
      index += example.length;
      continue;
    }
    const word = wordAt(index);
    if (word) {
      // The longest phrase that starts here. Between its words: blanks, hyphens and apostrophes.
      let end = index + word.length;
      let phrase = word;
      let best: { entry: Entry; end: number; words: number } | undefined;
      for (let words = 1; words <= dictionary.longest; words += 1) {
        const entry = dictionary.phrases.get(phrase) ?? (ITEM_END.test(plain.slice(end, end + 12)) ? dictionary.phrases.get(`${phrase}$`) : undefined);
        if (entry) best = { entry, end, words };
        const gap = /^[ '/-]+/.exec(plain.slice(end, end + 4))?.[0];
        const next = gap && !ranges.has(end + gap.length) ? wordAt(end + gap.length) : "";
        if (!gap || !next) break;
        phrase += ` ${next}`;
        end += gap.length + next.length;
      }
      if (best) {
        settle(best.entry.kind === "&");
        push(best.entry.kind, index, best.end, best.entry);
        known += best.words;
      } else if (strange) {
        strange.to = index + word.length;
        strange.words.push(word);
      } else if (!FILLERS.has(word)) strange = { from: index, to: index + word.length, words: [word] };
      before = best ? (plain.slice(index, best.end).split(/[ '/-]/).at(-1) ?? "") : word;
      index = best ? best.end : index + word.length;
      lineStart = false;
      continue;
    }
    const listNumber = lineStart ? /^\d+[.)](?=\s)/.exec(plain.slice(index, index + 6))?.[0] : undefined;
    if (listNumber) {
      push(",", index, index + listNumber.length);
      index += listNumber.length;
      lineStart = false;
      continue;
    }
    const number = /^\d+/.exec(plain.slice(index, index + 12))?.[0];
    if (number) {
      settle(false);
      push(exampleIn(number, tokens.at(-1)?.kind) ?? "N", index, index + number.length, { value: Number(number) });
      index += number.length;
      if (plain[index] === "+") {
        push("p", index, index + 1);
        index += 1;
      }
      before = "0";
      lineStart = false;
      continue;
    }

    // Everything up to the next word or number.
    let end = index;
    while (end < plain.length && !/[a-z\d]/.test(plain[end])) end += 1;
    const nextIsNumber = /\d/.test(plain[end] ?? "");
    const nextIsCapital = /\p{Lu}/u.test(text[at[end]] ?? "");
    for (const part of plain.slice(index, end).split(/(\n)/)) {
      const from = index;
      index += part.length;
      if (part === "") continue;
      if (part === "\n") {
        settle(true);
        push("|", from, index);
        lineStart = true;
        continue;
      }
      const bullet = lineStart ? (/^\s*(?:[-*+>.•·◦▪●○✓✔☑✗✘]|\(?\d+[.)])(?=\s)/.exec(part)?.[0] ?? "") : "";
      if (bullet) push(",", from, from + bullet.length);
      lineStart = lineStart && part.trim() === "";
      const rest = part.slice(bullet.length);
      const last = index === end;
      if (/^\s*(?:-|\.\.+)\s*$/.test(rest) && before === "0" && last && nextIsNumber) {
        push("-", from, index);
        continue;
      }
      const operator = last && nextIsNumber ? /^[\s:,;(]*(>=|=>|≥|<=|=<|≤|>|<|=)\s*$/.exec(rest)?.[1] : undefined;
      if (operator) {
        push(/[≥]|>=|=>/.test(operator) ? ">" : /[≤]|<=|=</.test(operator) ? "<" : operator === ">" ? "g" : operator === "<" ? "l" : "=", from, index);
        continue;
      }
      const previous = tokens.at(-1)?.kind ?? "";
      const { signs, weak } = signsIn(rest, /[&G!^voz]/.test(previous) || (previous === "," && tokens.at(-2)?.kind === "G") || tokens.at(-2)?.kind === "O", last && end < plain.length);
      if (/[&+/!?;:,()"]|\.(?=\s|$|\))| - |،/.test(rest)) settle(true);
      const lead = /^(?:\s*(?=:))?([:,;.])\s/.exec(rest);
      if (lead?.[1] === "." && signs) push(ABBREVIATIONS.has(before) ? "," : "|", from, from + lead[0].length);
      else if (lead) push(lead[1] === ";" ? "|" : ",", from, from + lead[0].length, { signs: lead[1] === ":" ? ":" : "" });
      if (signs) {
        const places = [...rest].flatMap((sign, place) => (signs.includes(sign) && (!lead || place > 0) ? [place] : []));
        push("G", from + bullet.length + places[0], from + bullet.length + places[places.length - 1] + 1, { signs, weak });
        if ((/[.;]\s+$/.test(rest) && nextIsCapital) || /[^\s;];\s+$/.test(rest)) push("|", index, index);
      } else if (/^\s*[&+/]\s*[.,;)]?\s*$/.test(rest)) push("&", from, index, { signs: /\s/.test(rest) || !last || end === plain.length ? rest.trim()[0] : "" });
      if (signs) continue;
      if (/[!?;]|\.(?=\s|$|\))/.test(rest) && !(ABBREVIATIONS.has(before) && !(nextIsCapital && last))) push("|", from, index);
      else if (/[:,()"]| - |،/.test(rest) && !lead) push(",", from, index, { signs: rest.includes(":") ? ":" : "" });
    }
    before = "";
  }
  settle(true);
  return { tokens, known };
}

/* ------------------------------------------------------------------ clauses */

/** Drops what carries no meaning in its place, joins lists of symbols and puts amounts before what they count. */
function tidied(tokens: readonly Token[], text: string): Token[] {
  const out: Token[] = [];
  const countable = new Set<Kind>(["U", "L", "E", "A", "D", "S", "Q", "G", "T"]);
  const covers: Partial<Record<Kind, string>> = { A: "UL", E: "UL", U: "U", L: "L", D: "D", Q: "ULD" };
  let explained: Kind | undefined;
  let example = false;
  let repeated = false;
  tokens.forEach((token, index) => {
    const next = tokens.slice(index + 1).find((one) => one.kind !== "x" && one.kind !== "u");
    if (token.kind === "x") return;
    if (token.kind === "z") {
      example = true;
      return;
    }
    if (token.kind === "|") example = false;
    if (token.kind === "G" && example) token = { ...token, example };
    // "No other symbols" says something, "another site" does not.
    if (token.kind === "O" && !(next && /[SGCULEADQ]/.test(next.kind))) return;
    // "Eight (8) characters"
    if (token.kind === "N" && text[token.from - 1] === "(" && text[token.to] === ")") {
      const said = out.findLastIndex((one) => one.kind !== ",");
      if (out[said]?.kind === "N" && out[said].value === token.value) {
        out.length = said + 1;
        repeated = true;
        return;
      }
    }
    if (token.kind === "," && repeated && !token.signs) return;
    repeated = false;
    if (token.kind === "&" && token.signs && (!/[ULEADSQC_PWHNi]/.test(out.at(-1)?.kind ?? "") || !next || /[&,|]/.test(next.kind))) token = { ...token, kind: "G" };
    if (token.article && !(next && countable.has(next.kind))) return;
    if (token.kind === "b" && next?.kind !== "N") return;
    if (token.kind === "-" && !(out.at(-1)?.kind === "N" && next?.kind === "N")) return;
    // "letters (a-z, A-Z)": the ranges explain the word before them.
    if (token.range) {
      if (explained && covers[explained]?.includes(token.kind)) return;
    } else if (token.kind !== "," && token.kind !== "&") explained = token.kind;
    if (token.kind === "," && out.at(-1)?.kind === ",") {
      if (token.signs) out[out.length - 1] = { ...out[out.length - 1], signs: token.signs };
      return;
    }
    if (token.kind === "G") {
      let last = out.length - 1;
      while (last >= 0 && (out[last].kind === "&" || out[last].kind === ",")) last -= 1;
      const other = out[last];
      if (other?.kind === "G" && !(token.weak && other.weak && last === out.length - 1)) {
        out.length = last;
        out.push({ ...other, to: token.to, signs: [...new Set(other.signs + token.signs)].join(""), weak: false });
        return;
      }
    }
    out.push(token);
  });
  // "Digits: 2" says the same as "2 digits".
  for (let index = 0; index < out.length - 2; index += 1) {
    if (!/[ULEADSQ]/.test(out[index].kind) || out[index + 1].signs !== ":") continue;
    const amount = index + (/[>=]/.test(out[index + 2].kind) ? 3 : 2);
    if (out[amount]?.kind === "N" && !/[CULEADSQGT-]/.test(out[amount + 1]?.kind ?? "|")) out.splice(index, amount - index + 1, ...out.slice(index + 2, amount + 1), out[index]);
  }
  // "8 characters (min)" says the same as "min 8 characters".
  out.forEach((token, index) => {
    if (!/[<>]/.test(token.kind) || text[token.from - 1] !== "(" || !/^\.?\)/.test(text.slice(token.to))) return;
    let number = index - 1;
    while (number >= 0 && /[C,]/.test(out[number].kind)) number -= 1;
    if (out[number]?.kind !== "N") return;
    out.splice(index, 1);
    out.splice(number, 0, token);
  });
  // A single dot or dash is a symbol only next to a word that speaks of symbols.
  return out.map((token, index) => {
    if (token.kind !== "G" || !token.weak) return token;
    const around = [out[index - 1], out[index - 2], out[index + 1]].map((one) => one?.kind);
    return around.some((kind) => kind === "S" || kind === "!" || kind === "^" || kind === "v" || kind === "o") ? token : { ...token, kind: "," };
  });
}

/**
 * German and Dutch put the verb last: "darf Buchstaben und Ziffern enthalten" is "may contain letters
 * and digits". In a sentence that says more than this, "darf" says nothing of its own.
 */
function verbsInFront(tokens: readonly Token[]): Token[] {
  const out = [...tokens];
  for (let at = out.length - 1; at >= 0; at -= 1) {
    if (out[at].kind !== "k") continue;
    let verb = at + 1;
    while (verb < out.length && /[ULEADSQG_&,T]/.test(out[verb].kind)) verb += 1;
    if (verb > at + 1 && out[verb]?.kind === "M") {
      out.splice(verb, 1);
      out[at] = { ...out[at], kind: "v" };
    } else out.splice(at, 1);
  }
  return out;
}

/** A heading such as "Must not contain:" also speaks for the lines below it. */
function clausesOf(tokens: readonly Token[]): Token[][] {
  const clauses: Token[][] = [[]];
  for (const token of tokens) {
    if (token.kind !== "|") clauses[clauses.length - 1].push(token);
    // A line that ends in "at least" goes on in the next one.
    else if (!/[><=glb-]/.test(clauses[clauses.length - 1].at(-1)?.kind ?? "")) clauses.push([]);
  }
  let heading: Token[] = [];
  return clauses
    .filter((clause) => clause.length > 0)
    .map((clause) => {
      const row = rowOf(clause);
      const last = clause.at(-1);
      const isHeading = last?.kind === "," && last.signs === ":" && /^[!MvoTC^S,]*$/.test(row);
      if (isHeading) {
        heading = /[!^ov]/.test(row) ? clause : [];
        return [];
      }
      if (/[!^ovM><]/.test(row)) return clause;
      return [...heading, ...clause];
    });
}

const rowOf = (tokens: readonly Token[]) => tokens.map((token) => token.kind).join("");

/* ------------------------------------------------------------------ reading */

const LETTERS: Partial<Record<Kind, readonly SetId[]>> = { U: ["upper"], L: ["lower"], E: ["upper", "lower"], A: ["lower"], D: ["digits"], S: ["symbols"], G: ["symbols"], Q: ["lower", "digits"] };
const ALL_OF: Partial<Record<Kind, readonly SetId[]>> = { ...LETTERS, A: ["upper", "lower"], Q: ["upper", "lower", "digits"] };

/** What the whole text says. Some of it only makes sense when every clause has been read. */
interface State {
  text: string;
  alphanumeric: boolean;
  /** The kinds of characters that were asked for. */
  named: Set<SetId>;
  /** "No other symbols", "no other characters". */
  others: { kinds: string; where: Span }[];
}

const NAMED = "[SGCULEADQ](?:[,&]*[SGCULEADQ_])*";
const OTHERS = new RegExp(`(?:[!^][M,TCv]*O+(${NAMED})[,CM]*[v^]*|O+(${NAMED})[,CM]*\\^)(?![,CMv^]*!)`);

/** Takes "no other symbols are allowed" out of a clause and puts it aside for the end. */
function withoutOthers(clause: Token[], state: State): Token[] {
  // "No other symbols than - and _" is "no symbols except - and _".
  const except = /^(.*![M,TCv]*)O+S(?=G)/.exec(rowOf(clause));
  const listed = clause[except?.[0].length ?? -1];
  if (listed && !listed.example) return [...clause.slice(0, clause.indexOf(listed)).filter((token) => token.kind !== "O"), { ...listed, kind: "!", signs: "", to: listed.from }, ...clause.slice(clause.indexOf(listed))];
  const match = OTHERS.exec(rowOf(clause));
  const inside = match ? clause.slice(match.index, match.index + match[0].length) : [];
  if (match) state.others.push({ kinds: match[1] ?? match[2], where: { from: inside[0].from, to: inside[inside.length - 1].to } });
  return clause.filter((token) => token.kind !== "O" && !inside.includes(token));
}

/** Nothing but what the text names. */
function closeOff(found: Found, { named, others }: State): void {
  for (const { kinds, where } of others) {
    if (/_/.test(kinds)) note(found, "spaces", where);
    const listed = found.symbols !== "";
    if (/C/.test(kinds)) {
      for (const id of SET_IDS) {
        if (named.has(id) || found.sets[id] || (id === "symbols" && listed)) continue;
        found.sets[id] = false;
        note(found, id, where);
      }
    } else if (/[SG]/.test(kinds) && (listed || !named.has("symbols"))) {
      if (!listed) found.sets.symbols = false;
      note(found, "symbols", where);
    } else found.unread.push(where);
  }
}

/** "The PIN has 4 digits", "consists of 6 digits": digits and nothing else. */
const PURE = /\bpins?\b|consist|compos|besteh|compuest|bestaa/i;

/** What random characters never contain, whatever the settings. */
const REASONS: Partial<Record<Kind, FactId>> = { P: "personal", W: "words", H: "earlier", a: "foreign", i: "other" };

const THING = "[ULEADSQG_PWHa?]";
const THINGS = `${THING}(?:[,&!CT]*${THING})*`;
const LISTS = new RegExp(`(![M,TCv]*)(${THINGS})|(${THINGS})(?=[,C]*\\^)|(${THINGS})`, "g");

/**
 * "No spaces, names or quotes" is one list. What random characters never contain is taken out of it,
 * and so is what nobody understands, so that the rest stays together and keeps its "no".
 */
function sifted(clause: Token[], found: Found): Token[] {
  const row = rowOf(clause);
  const out = new Set<number>();
  for (const match of row.matchAll(LISTS)) {
    const things = match[2] ?? match[3] ?? match[4];
    const first = match.index + (match[1]?.length ?? 0);
    const denied = match[4] === undefined;
    const end = first + things.length;
    const known = /[^?,&!CT]/.test(things);
    for (let index = first; index < end; index += 1) {
      const token = clause[index];
      if (token.kind === "?") {
        // "8 characters, please": a word on its own is no rule.
        if (known || denied) found.unread.push({ from: token.from, to: token.to });
        out.add(index);
      } else if (denied && token.kind in REASONS && /[ULEADSQG_]/.test(things)) {
        note(found, REASONS[token.kind] as FactId, { from: token.from, to: token.to });
        out.add(index);
      }
    }
    // No commas are left over at either end of the list.
    const loose = (index: number) => index >= first && index < end && (out.has(index) || /[,&]/.test(row[index]));
    for (let index = first; loose(index); index += 1) out.add(index);
    for (let index = end - 1; loose(index); index -= 1) out.add(index);
  }
  return clause.filter((token, index) => !out.has(index) && token.kind !== "?");
}

function readClause(whole: Token[], found: Found, state: State): void {
  const clause = sifted(withoutOthers(whole, state), found);
  const complete = rowOf(clause);
  let row = complete;
  const span = (from: number, to: number): Span => {
    const inside = clause.slice(from, to).filter((token) => token.kind !== ",");
    return { from: Math.min(...inside.map((token) => token.from)), to: Math.max(...inside.map((token) => token.to)) };
  };
  /** Reads every match of a pattern and removes it from the row, unless `read` returns false. */
  const take = (pattern: RegExp, read: (tokens: Token[], match: RegExpMatchArray, where: Span) => boolean | void) => {
    for (const match of [...row.matchAll(new RegExp(pattern, "g"))]) {
      const to = match.index + match[0].length;
      if (row.slice(match.index, to).includes(".")) continue;
      if (read(clause.slice(match.index, to), match, span(match.index, to)) !== false) row = row.slice(0, match.index) + ".".repeat(match[0].length) + row.slice(to);
    }
  };
  const numbers = (tokens: readonly Token[]) => tokens.filter((token) => token.kind === "N").map((token) => token.value);
  const signs = (tokens: readonly Token[]) => tokens.map((token) => (token.kind === "G" ? token.signs : "")).join("");
  const asked = (kind: Kind) => {
    for (const id of ALL_OF[kind] ?? []) state.named.add(id);
  };
  const atLeast = (count: number, where: Span) => {
    found.min = Math.max(found.min ?? 0, count);
    note(found, "length", where);
  };
  const atMost = (count: number, where: Span) => {
    found.max = Math.min(found.max ?? Number.POSITIVE_INFINITY, count);
    note(found, "length", where);
  };
  const need = (id: SetId, count: number, where: Span) => {
    found.need[id] = Math.max(found.need[id], count);
    note(found, id, where);
  };
  const allow = (id: SetId, allowed: boolean, where: Span) => {
    found.sets[id] = allowed;
    note(found, id, where);
  };
  const pin = (from: number, to: number, where: Span) => {
    atLeast(from, where);
    atMost(to, where);
    for (const id of SET_IDS) allow(id, id === "digits", where);
  };
  /** The symbols in question. Where they are only examples, they are still the ones that are sure to be accepted. */
  const alone = (tokens: readonly Token[]) => {
    const listed = signs(tokens);
    if (listed === "") return;
    found.examples = (found.symbols === "" || found.examples) && tokens.every((token) => token.kind !== "G" || token.example);
    found.symbols = [...new Set(found.symbols + listed)].join("");
  };

  // Rules that random characters keep by themselves.
  take(/[!M^v]*(?:[us][!M^vus]*(?![,&]))?(?:[,&T]*[<>gl=]?N?u?[PWHai])+(?:N(?![CULEADSQG]))?[PWHai]*(?:g?Nr?Cr?)?\^?/, (tokens, _, where) => {
    for (const kind of new Set(tokens.map((token) => token.kind))) {
      const id = REASONS[kind];
      if (id) note(found, id, where);
    }
  });
  take(/(?:[<>gl]?Np?)?[CAD]?q(?:[&,]*q)*[CADr]*(?:[,&]*N(?![CULEADSQG]))*/, (_, __, where) => {
    if (/[!^<]/.test(row)) note(found, "sequences", where);
  });

  // Length.
  const letters = (tokens: readonly Token[]) => {
    if (tokens.some((token) => token.kind === "Q")) state.alphanumeric = true;
  };
  // "Not longer than 16 or shorter than 8": the "not" speaks for both.
  take(/![M,]*([gl])[M,C]*N[CQ,]*(?:&,*([gl])|([pm]))[M,C]*N[CQ]*(?!r)/, (tokens, match, where) => {
    const [a, b] = numbers(tokens);
    const longer = match[1] === "g";
    if (Math.min(a, b) < 4 || longer === (match[2] === "g" || match[3] === "p")) return false;
    atMost(longer ? a : b, where);
    atLeast(longer ? b : a, where);
  });
  take(/C[C,=M]*N-N(?![ULEADSGTsru])[CQ]*|M*(?:bN[-&]N|N-N(?=[,=M]*[CQ])|N&N(?=[CQ])|(?<=^,?)N-N)(?![ULEADSGTsru])[CQ]*|C[C,=M]*bN[-&]N[CQ]*/, (tokens, _, where) => {
    const [a, b] = numbers(tokens);
    atLeast(Math.min(a, b), where);
    atMost(Math.max(a, b), where);
    letters(tokens);
  });
  take(/(?:bN[-&]N|N-N)D/, (tokens, _, where) => {
    // "4 to 6 digits" and nothing else: a PIN.
    const [a, b] = numbers(tokens);
    if (/[ULEASQ]/.test(row)) return need("digits", Math.min(a, b), where);
    pin(Math.min(a, b), Math.max(a, b), where);
  });
  take(/=ND|(?<=^[,M]*)ND(?=[,M]*$)/, (tokens, _, where) => {
    const [count] = numbers(tokens);
    if (count < 4 || /[ULEASQC]/.test(row) || (/M/.test(complete) && !PURE.test(state.text))) return false;
    pin(count, count, where);
  });
  take(/(![,M]*)?([><=gl])[C,M]*N([pm]?)(?=[^ULEADSGTsruNpmq-]|$)[CQ]*(?!r)/, (tokens, match, where) => {
    const [count] = numbers(tokens);
    if (count < 4 || count > 9999 || (/s/.test(row.slice(0, match.index ?? 0)) && !/C/.test(match[0]))) return false;
    const flipped: Record<string, string> = { g: "<", l: ">" };
    const sign = match[1] ? (flipped[match[2]] ?? match[2]) : match[2];
    if (sign === ">" || match[3] === "p") atLeast(count, where);
    else if (sign === "g") atLeast(count + 1, where);
    else if (sign === "<" || match[3] === "m") atMost(count, where);
    else if (sign === "l") atMost(count - 1, where);
    else {
      atLeast(count, where);
      atMost(count, where);
    }
    letters(tokens);
  });
  take(/(?<!s)[C,=M]*N([pm]?)[CQ]+(?:([pm])|([<>])(?![NC]))?(?!r)/, (tokens, match, where) => {
    const [count] = numbers(tokens);
    if (count < 4) return false;
    if (match[1] === "m" || match[2] === "m" || match[3] === "<") atMost(count, where);
    else atLeast(count, where);
    letters(tokens);
  });
  take(/(?<!s)C[,=M]*N([pm]?)(?=[,&]|$)/, (tokens, match, where) => (match[1] === "m" ? atMost : atLeast)(numbers(tokens)[0], where));

  // The same character again.
  take(/[!M^,&<>g]*(?:N[pm]?)?[usrCADULESgN<,]*[sr][usrCADULES]*(?:[,g<]*N(?![ULEADSQGC]))?r?\^?/, (tokens, match, where) => {
    const [count] = numbers(tokens);
    // "Avoid sequences (1234), repeats and names"
    const denied = /[!^]/.test(match[0]) || (count === undefined && /![^ov<>=]*$/.test(complete.slice(0, match.index)));
    const most = count === undefined ? 1 : /[<gm]/.test(match[0]) ? count : denied ? count - 1 : count;
    if (count === undefined && !denied && !/[<]/.test(match[0])) return false;
    if (!/r/.test(match[0])) {
      found.distinct = true;
      return note(found, "distinct", where);
    }
    found.run = found.run ? Math.min(found.run, Math.max(1, most)) : Math.max(1, most);
    note(found, "run", where);
  });
  take(/[>=]?Nu[CQ]/, (_, __, where) => {
    found.distinct = true;
    note(found, "distinct", where);
  });

  // First and last character.
  take(/(!?)[M,&]*([feB])[MCv,&]*N?((?:[AULEDSQG_](?:[,&]*N?(?=[AULEDSQG_]))?)+)/, (_, match, where) => {
    const [, denied, place, kinds] = match;
    const only = (allowed: string) => [...kinds].every((kind) => `,&N${allowed}`.includes(kind));
    if (only("_")) return denied ? note(found, "spaces", where) : false;
    if (place !== "f") note(found, "end", where);
    if (place === "e") return;
    if (denied ? !/[AULE]/.test(kinds) : /[AEQUL]/.test(kinds)) {
      found.start = !denied && only("U") ? "upper" : "letter";
      return note(found, "start", where);
    }
    found.unread.push(where);
  });

  // German and Dutch put the verb last: "muss mit einem Buchstaben beginnen".
  if (found.source === "de" || found.source === "nl") take(/(!?)[M,&]*N?((?:[AULEDSQG_][,&]*N?)+)M?f/, (_, match, where) => {
    const letter = /[AULEQ]/.test(match[2]);
    if (match[1] === "!" ? letter : !letter) return void found.unread.push(where);
    found.start = !match[1] && !/[ALEDSQG]/.test(match[2]) ? "upper" : "letter";
    note(found, "start", where);
  });

  // "3 of the following 4 kinds" is kept by using all of them.
  take(/(?:[>=]?NC+b?)?(?:[>=]?N[u,&]*N?[u,&]*T(?:[T,]*N?T)*(?:N(?=,))?|NN(?=[,&]*[ULEADSQ]))[,]*(?=(?:[^!^]*[ULEADSQ]){2}|$)/, (_, __, where) => note(found, "kinds", where));

  // "At least one character that is not a letter or number"
  take(/[>=M]*NC+![M,]*([ULEADSQ](?:[,&!]*[ULEADSQ])*)/, (tokens, match, where) => need(/S/.test(match[1]) ? (/D/.test(match[1]) ? "lower" : "digits") : "symbols", numbers(tokens)[0], where));

  // "Cannot be only numbers": a letter settles that.
  take(/![M,]*o[M,]*([ULEADSQ](?:[,&]*[ULEADSQ])*)|![M,]*([ULEADSQ](?:[,&]*[ULEADSQ])*)o(?![M,]*[ULEADSQG_])/, (_, match, where) => {
    const kinds = match[1] ?? match[2];
    need(!/[ULEAQ]/.test(kinds) ? "lower" : /[DQ]/.test(kinds) ? "symbols" : "digits", 1, where);
  });

  // "No special characters except - and _", "any symbol except < and >".
  take(/![M,]*S[,&]*![,CTM]*G/, (tokens, _, where) => {
    alone(tokens);
    allow("symbols", true, where);
  });
  take(/(?<=[SC][,v&]*)![,CTMS]*G/, (tokens, _, where) => {
    found.avoid += signs(tokens);
    note(found, "avoid", where);
  });

  // What is forbidden.
  const forbid = (tokens: readonly Token[], where: Span) => {
    for (const token of tokens) {
      if (token.kind === "_") note(found, "spaces", where);
      else if (token.kind === "G") {
        // "No special characters such as # or &": the word before has forbidden them all.
        if (token.example && tokens.some((one) => one.kind === "S")) continue;
        found.avoid += token.signs;
        note(found, "avoid", where);
      } else if (token.kind === "S" && tokens.some((one) => one.kind === "G" && !one.example)) continue;
      else for (const id of ALL_OF[token.kind] ?? []) allow(id, false, where);
    }
  };
  const ITEM = "(?:[ULEADSQ_G]|C(?=[,T]*G))";
  const LIST = `${ITEM}(?:[,&!CT]*${ITEM})*`;
  take(new RegExp(`[TC,S]*\\^[,TC:]*(?:${LIST})(?!v)`), (tokens, _, where) => forbid(tokens, where));
  take(new RegExp(`!(?:[M,TCv]*)(?:_[,]*(?=N|[ULEAD])|${LIST})\\^?`), (tokens, _, where) => forbid(tokens, where));
  take(new RegExp(`${LIST}[,C]*\\^`), (tokens, _, where) => forbid(tokens, where));

  // What is allowed, and nothing else.
  const permit = (tokens: readonly Token[], where: Span, strict: boolean) => {
    const kinds = rowOf(tokens);
    alone(tokens);
    if (/[ULEADQ]/.test(kinds)) {
      const sets = new Set(tokens.flatMap((token) => ALL_OF[token.kind] ?? []));
      for (const id of SET_IDS) if (strict || sets.has(id)) allow(id, sets.has(id), where);
    } else if (/[SG]/.test(kinds)) allow("symbols", true, where);
    else return false;
  };
  take(/S[,]*[ov]+[,TCM]*G/, (tokens, _, where) => permit(tokens, where, true));
  take(new RegExp(`[ov]+[M,TCvo:]*(${LIST})[,]*[ov]*`), (tokens, _, where) => permit(tokens, where, true));
  // In "1 digit, symbols allowed" the digit is demanded and only the rest is allowed.
  take(new RegExp(`(?<!N[pu]?[&,TC]*)(${LIST})[,C]*[ov]+`), (tokens, _, where) => permit(tokens, where, true));

  // What has to be in it.
  take(/S[,T&M]*G|G[,&]*S/, (tokens, _, where) => {
    alone(tokens);
    need("symbols", 1, where);
    return false;
  });
  // "Not more than 3 digits" is nothing the generator can promise.
  take(/(?:!?[M,]*[<l]|![M,]*g)[M,]*N[&,TC]*[ULEADSQG]/, (_, __, where) => void found.unread.push(where));
  take(/(?:[>=Mg]*N[pu]?[&,TC]*|[>=]*)([ULEADSQG])/, (tokens, match, where) => {
    const kind = match[1] as Kind;
    const count = (numbers(tokens)[0] ?? 1) + (/gN/.test(match[0]) ? 1 : 0);
    if (kind === "G" && !/S/.test(rowOf(clause))) alone(tokens);
    asked(kind);
    if (kind === "Q") state.alphanumeric = true;
    for (const id of LETTERS[kind] ?? []) need(id, Math.max(1, count), where);
  });
  take(/_/, (_, __, where) => (/v/.test(row) ? undefined : note(found, "spaces", where)));

  // Numbers left over mean that something was missed. The passage reaches up to what was understood.
  for (const match of row.matchAll(/[^.]*N[^.]*/g)) {
    const { from, to } = span(match.index, match.index + match[0].length);
    const back = state.text.slice(match.index > 0 ? clause[match.index - 1].to : 0, from);
    const next = clause[match.index + match[0].length]?.from ?? state.text.length;
    found.unread.push({ from: from - (/(?:(?![.!?;:,\n]).)*$/.exec(back)?.[0].trimStart().length ?? 0), to: to + (/^(?:(?![.!?;:,\n]).)*/.exec(state.text.slice(to, next))?.[0].trimEnd().length ?? 0) });
  }
}

export function readSentences(text: string): Found {
  let best = { language: "en", known: -1, tokens: [] as Token[] };
  for (const [language, lexicon] of Object.entries(lexicons)) {
    const { tokens, known } = tokensOf(text, dictionaryOf(language, lexicon));
    if (known > best.known) best = { language, known, tokens };
  }
  const found = emptyFound(best.language);
  const state: State = { text, alphanumeric: false, named: new Set(), others: [] };
  for (const clause of clausesOf(verbsInFront(tidied(best.tokens, text)))) if (clause.length > 0) readClause(clause, found, state);
  closeOff(found, state);
  // "Alphanumeric" leaves no room for symbols, unless the site asks for them elsewhere.
  if (state.alphanumeric && found.need.symbols === 0 && !found.symbols) {
    found.sets.symbols = false;
    if (!found.spans.has("symbols")) found.spans.set("symbols", []);
  }
  return found;
}
