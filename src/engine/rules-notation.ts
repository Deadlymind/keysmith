/** Rules written for machines: Apple's `passwordrules` attribute and regular expressions. */
import { ALL_SYMBOLS, SET_IDS, parseSymbolSet, type SetId } from "./password";
import { emptyFound, note, type FactId, type Found, type Span } from "./rules";

export function readNotation(text: string): Found | null {
  if (/\b(?:minlength|maxlength|max-consecutive)\s*:\s*\d|\b(?:required|allowed)\s*:\s*(?:\[|(?:upper|lower|digit|special|ascii-printable|unicode)\b)/i.test(text)) return readPasswordRules(text);
  if (/\(\?[=!]|^\s*\/?\^|\]\s*\{\d+(?:,\d*)?\}/.test(text)) return readExpression(text);
  return null;
}

const everything = (text: string): Span => ({ from: 0, to: text.length });

/* ------------------------------------------------------------ passwordrules */

const NAMED: Record<string, { sets: SetId[]; symbols: string }> = {
  upper: { sets: ["upper"], symbols: "" },
  lower: { sets: ["lower"], symbols: "" },
  digit: { sets: ["digits"], symbols: "" },
  special: { sets: ["symbols"], symbols: ALL_SYMBOLS },
  "ascii-printable": { sets: [...SET_IDS], symbols: ALL_SYMBOLS },
  unicode: { sets: [...SET_IDS], symbols: ALL_SYMBOLS },
};

/** https://developer.apple.com/password-rules/ */
function readPasswordRules(text: string): Found {
  const found = emptyFound("passwordrules");
  const allowed = new Set<SetId>();
  const mark = (id: FactId, at: Span) => note(found, id, at);
  const rule = /\b(minlength|maxlength|required|allowed|max-consecutive)\s*:\s*((?:\[(?:[^\]]|\](?=\]))*\]|[^;[])*)/gi;
  for (const match of text.matchAll(rule)) {
    const name = match[1].toLowerCase();
    const value = match[2].trim();
    const at = { from: match.index, to: match.index + match[0].trimEnd().length };
    const number = /^\d+/.exec(value)?.[0];
    if (name === "minlength" || name === "maxlength" || name === "max-consecutive") {
      if (!number) found.unread.push(at);
      else if (name === "minlength") found.min = Math.max(found.min ?? 0, Number(number));
      else if (name === "maxlength") found.max = Math.min(found.max ?? Number.POSITIVE_INFINITY, Number(number));
      else found.run = Math.max(1, Number(number));
      if (number) mark(name === "max-consecutive" ? "run" : "length", at);
      continue;
    }
    // One rule can name several classes: one character out of any of them is enough.
    const own = [...value.matchAll(/\[((?:[^\]]|\](?=\]))*)\]/g)].map((one) => one[1]).join("");
    const names = value.replace(/\[(?:[^\]]|\](?=\]))*\]/g, "").toLowerCase().split(/[\s,]+/).filter(Boolean);
    const unknown = names.filter((one) => !NAMED[one]);
    if (unknown.length > 0) found.unread.push(at);
    const classes = names.flatMap((one) => (NAMED[one] ? [NAMED[one]] : []));
    const sets = new Set(classes.flatMap((one) => one.sets));
    const listed = parseSymbolSet(own).join("");
    if (listed) sets.add("symbols");
    if (/[a-z]/.test(own)) sets.add("lower");
    if (/[A-Z]/.test(own)) sets.add("upper");
    if (/[0-9]/.test(own)) sets.add("digits");
    for (const id of sets) {
      allowed.add(id);
      mark(id, at);
    }
    const symbols = listed + classes.map((one) => one.symbols).join("");
    found.symbols = [...new Set(found.symbols + symbols)].join("");
    if (name === "required" && names.every((one) => one !== "ascii-printable" && one !== "unicode")) for (const id of sets) found.need[id] = Math.max(1, found.need[id]);
  }
  if (allowed.size > 0) for (const id of SET_IDS) found.sets[id] = allowed.has(id);
  if (found.symbols.length >= ALL_SYMBOLS.length) found.symbols = "";
  return found;
}

/* ------------------------------------------------------- regular expressions */

interface CharClass {
  sets: Set<SetId>;
  symbols: string;
  /** Everything except these. */
  except: boolean;
  space: boolean;
}

const LETTER = /[a-z]/i;

function classOf(source: string): CharClass {
  const result: CharClass = { sets: new Set(), symbols: "", except: false, space: false };
  const add = (sign: string) => {
    if (/[a-z]/.test(sign)) result.sets.add("lower");
    else if (/[A-Z]/.test(sign)) result.sets.add("upper");
    else if (/[0-9]/.test(sign)) result.sets.add("digits");
    else if (/\s/.test(sign)) result.space = true;
    else {
      result.sets.add("symbols");
      result.symbols += sign;
    }
  };
  const word = () => {
    for (const id of ["lower", "upper", "digits"] as const) result.sets.add(id);
  };
  if (source === ".") {
    for (const id of SET_IDS) result.sets.add(id);
    result.symbols = ALL_SYMBOLS;
    result.space = true;
    return result;
  }
  let body = source;
  if (body.startsWith("[")) {
    body = body.slice(1, -1);
    if (body.startsWith("^")) {
      result.except = true;
      body = body.slice(1);
    }
  }
  for (let at = 0; at < body.length; at += 1) {
    if (body[at] === "\\") {
      at += 1;
      const escape = body[at];
      if (escape === "d") result.sets.add("digits");
      else if (escape === "w") {
        word();
        add("_");
      } else if (escape === "s") result.space = true;
      else if (escape === "W" || escape === "S" || escape === "D") {
        result.sets.add("symbols");
        result.symbols += escape === "W" ? ALL_SYMBOLS.replace("_", "") : ALL_SYMBOLS;
        if (escape !== "W") for (const id of ["lower", "upper"] as const) result.sets.add(id);
        if (escape === "S") result.sets.add("digits");
      } else add(escape);
    } else if (body[at + 1] === "-" && at + 2 < body.length) {
      const [from, to] = [body.charCodeAt(at), body.charCodeAt(at + 2)];
      for (let code = from; code <= to && code - from < 128; code += 1) add(String.fromCharCode(code));
      at += 2;
    } else add(body[at]);
  }
  if (result.except) {
    // "[^A-Za-z0-9]" asks for anything else.
    const symbols = [...ALL_SYMBOLS].filter((sign) => !result.symbols.includes(sign)).join("");
    result.sets = new Set(SET_IDS.filter((id) => (id === "symbols" ? symbols !== "" : !result.sets.has(id))));
    result.symbols = symbols;
  }
  result.symbols = [...new Set(result.symbols)].join("");
  return result;
}

interface Atom extends Span {
  source: string;
  min: number;
  max: number;
}

/** The parts of an expression at its top level: groups, classes and single characters with their counts. */
function atomsOf(source: string, offset: number): Atom[] {
  const atoms: Atom[] = [];
  let at = 0;
  while (at < source.length) {
    const start = at;
    if (source[at] === "\\") at += 2;
    else if (source[at] === "[") {
      at += 1;
      if (source[at] === "^") at += 1;
      if (source[at] === "]") at += 1;
      while (at < source.length && source[at] !== "]") at += source[at] === "\\" ? 2 : 1;
      at += 1;
    } else if (source[at] === "(") {
      let depth = 0;
      let inClass = false;
      do {
        const sign = source[at];
        if (sign === "\\") at += 1;
        else if (inClass) inClass = sign !== "]";
        else if (sign === "[") inClass = true;
        else if (sign === "(") depth += 1;
        else if (sign === ")") depth -= 1;
        at += 1;
      } while (at < source.length && depth > 0);
    } else at += 1;
    const body = source.slice(start, at);
    const count = /^(?:\{(\d+)(,?)(\d*)\}|([*+?]))\??/.exec(source.slice(at));
    let [min, max] = [1, 1];
    if (count) {
      at += count[0].length;
      if (count[4]) [min, max] = count[4] === "*" ? [0, Infinity] : count[4] === "+" ? [1, Infinity] : [0, 1];
      else [min, max] = [Number(count[1]), count[3] ? Number(count[3]) : count[2] ? Infinity : Number(count[1])];
    }
    atoms.push({ source: body, min, max, from: offset + start, to: offset + at });
  }
  return atoms;
}

const isClass = (atom: Atom) => /^(?:\[|\\[dwsDWS]|\.$)/.test(atom.source);

function readExpression(text: string): Found {
  const found = emptyFound("regex");
  const body = /^\s*\/([\s\S]*)\/[a-z]*\s*$/.exec(text)?.[1] ?? text.trim();
  const offset = text.indexOf(body);
  const length = (min: number, max: number, at: Span) => {
    if (min > 0) found.min = Math.max(found.min ?? 0, min);
    if (max !== Infinity) found.max = Math.min(found.max ?? Infinity, max);
    if (min > 0 || max !== Infinity) note(found, "length", at);
  };

  const atoms = atomsOf(body, offset).filter((atom) => !/^[\^$]$/.test(atom.source) && !/^\\[bBAzZ]$/.test(atom.source));
  const main: Atom[] = [];
  for (const atom of atoms) {
    const look = /^\(\?([=!])([\s\S]*)\)$/.exec(atom.source);
    if (!look) {
      main.push(atom);
      continue;
    }
    const inside = look[2];
    if (look[1] === "!") {
      const backwards = /\\1(?:\{(\d+)(,?)\d*\}|(\+))?/.exec(inside);
      if (backwards) {
        if (/\(\.\)\.\*\??\\1/.test(inside)) {
          found.distinct = true;
          note(found, "distinct", atom);
        } else {
          found.run = Number(backwards[1] ?? 1);
          note(found, "run", atom);
        }
        continue;
      }
      const banned = atomsOf(inside, 0).filter((one) => isClass(one) && one.source !== ".");
      if (banned.length !== 1 || banned[0].min > 1) {
        found.unread.push(atom);
        continue;
      }
      const kinds = classOf(banned[0].source);
      const first = !/^\^?\.[*+]/.test(inside);
      if (first && banned[0].max !== Infinity) {
        // "(?![0-9])" right at the start speaks of the first character only.
        if (!kinds.sets.has("lower") && !kinds.sets.has("upper")) {
          found.start = "letter";
          note(found, "start", atom);
        } else found.unread.push(atom);
        continue;
      }
      if (kinds.space) note(found, "spaces", atom);
      if (kinds.symbols.length >= 28) found.sets.symbols = false;
      else if (kinds.symbols) {
        found.avoid += kinds.symbols;
        note(found, "avoid", atom);
      }
      for (const id of kinds.sets) {
        if (id === "symbols") continue;
        found.sets[id] = false;
        note(found, id, atom);
      }
      continue;
    }
    // Look ahead: something has to be in it, or the length of the whole.
    const inner = atomsOf(inside, 0).filter((one) => one.source !== "$" && one.source !== "^");
    const [only] = inner;
    if (inner.length === 1 && isClass(only)) {
      const kinds = classOf(only.source);
      if (only.source === "\\S" || (kinds.except && kinds.symbols.length >= 28)) note(found, "spaces", atom);
      if (only.source === "." || inside.endsWith("$")) length(only.min, only.max, atom);
      continue;
    }
    const wanted = new Map<string, number>();
    const collect = (list: readonly Atom[], times: number) => {
      for (const one of list) {
        const group = /^\((?:\?:)?([\s\S]*)\)$/.exec(one.source);
        if (group) collect(atomsOf(group[1], 0), times * Math.max(1, one.min));
        else if (isClass(one) && one.source !== "." && one.min > 0) wanted.set(one.source, (wanted.get(one.source) ?? 0) + one.min * times);
      }
    };
    collect(inner, 1);
    // "[^0-9]*[0-9]" says the same as ".*[0-9]": what may be missing does not count.
    if (wanted.size !== 1) {
      found.unread.push(atom);
      continue;
    }
    const [[source, count]] = wanted;
    const kinds = classOf(source);
    // Letters of either case: one lowercase letter will do. The same goes for any wider class.
    const id = (["symbols", "digits", "lower", "upper"] as const).find((one) => kinds.sets.has(one) && (one !== "symbols" || kinds.sets.size === 1 || kinds.except)) ?? SET_IDS.find((one) => kinds.sets.has(one));
    if (!id) continue;
    found.need[id] = Math.max(found.need[id], count);
    note(found, id, atom);
    if (id === "symbols" && kinds.symbols && kinds.symbols.length < 28) found.symbols = found.symbols ? [...found.symbols].filter((sign) => kinds.symbols.includes(sign)).join("") : kinds.symbols;
  }

  if (main.length > 0) {
    const classes = main.map((atom) => ({ atom, kinds: isClass(atom) || atom.source.length <= 2 ? classOf(atom.source) : null }));
    const total = classes.reduce((sum, { atom }) => ({ min: sum.min + atom.min, max: sum.max + atom.max }), { min: 0, max: 0 });
    const known = classes.filter((one): one is { atom: Atom; kinds: CharClass } => one.kinds !== null);
    if (known.length === classes.length) {
      length(total.min, total.max, { from: main[0].from, to: main[main.length - 1].to });
      const [first] = known;
      if (known.length > 1 && first.atom.max === 1 && !first.kinds.sets.has("digits") && !first.kinds.sets.has("symbols")) {
        found.start = first.kinds.sets.has("lower") ? "letter" : "upper";
        note(found, "start", first.atom);
      }
      const widest = known.reduce((best, one) => (one.atom.max > best.atom.max ? one : best));
      if (widest.kinds.sets.size > 0 && !(widest.kinds.sets.size === 4 && widest.kinds.symbols.length >= 28)) {
        for (const id of SET_IDS) {
          found.sets[id] = widest.kinds.sets.has(id);
          note(found, id, widest.atom);
        }
        if (widest.kinds.symbols && widest.kinds.symbols.length < 28) found.symbols = found.symbols ? [...found.symbols].filter((sign) => widest.kinds.symbols.includes(sign)).join("") : widest.kinds.symbols;
      }
      if (!widest.kinds.space) note(found, "spaces", widest.atom);
    } else found.unread.push(everything(text));
  }
  if (!LETTER.test(body) && found.spans.size === 0) found.unread.push(everything(text));
  return found;
}
