import { describe, expect, it } from "vitest";
import { DEFAULT_SYMBOLS, planPassword, type PasswordOptions, type SetId } from "./password";
import { ready, sample } from "./plan.testing";
import { describeSite, follow, lengthRange, NO_LIMIT, readRules, siteRulesOf, withoutRules } from "./rules";
import { sanitizeSettings } from "./settings";

/** What a text should be read as. Missing means: must not be reported. */
interface Expected {
  min?: number;
  max?: number;
  lower?: number;
  upper?: number;
  digits?: number;
  symbols?: number;
  off?: SetId[];
  only?: string;
  /** The symbols were only examples. */
  examples?: true;
  avoid?: string;
  spaces?: true;
  start?: "letter" | "upper";
  run?: number;
  distinct?: true;
  kept?: string[];
  open?: string[];
  /** Rules that exclude each other: "what: value". */
  clash?: string[];
}

const sorted = (text: string) => [...text].sort().join("");

function check(text: string, expected: Expected, source?: string) {
  const { found, kept, open, clash, unread } = readRules(text);
  if (!found) throw new Error(`nothing understood in: ${text}`);
  const read: Expected = {};
  if (found.min !== null) read.min = found.min;
  if (found.max !== null) read.max = found.max;
  for (const id of ["lower", "upper", "digits", "symbols"] as const) if (found.need[id] > 0) read[id] = found.need[id];
  const off = (["lower", "upper", "digits", "symbols"] as const).filter((id) => found.sets[id] === false);
  if (off.length > 0) read.off = off;
  if (found.symbols) read.only = sorted(found.symbols);
  if (found.examples) read.examples = true;
  if (found.avoid) read.avoid = sorted(found.avoid);
  if (found.spans.has("spaces")) read.spaces = true;
  if (found.start !== "any") read.start = found.start;
  if (found.run) read.run = found.run;
  if (found.distinct) read.distinct = true;
  if (kept.length > 0) read.kept = kept.map((fact) => fact.id);
  if (open.length > 0) read.open = open.map((fact) => fact.id);
  if (clash.length > 0) read.clash = clash.map((fact) => `${fact.id}: ${fact.value}`);
  const wanted = { ...expected };
  if (wanted.only) wanted.only = sorted(wanted.only);
  if (wanted.avoid) wanted.avoid = sorted(wanted.avoid);
  expect(read, text).toEqual(wanted);
  expect(unread, text).toEqual([]);
  if (source) expect(found.source, text).toBe(source);
}

describe("rules in English", () => {
  const cases: [string, Expected][] = [
    ["8 to 16 characters, at least one digit, no spaces", { min: 8, max: 16, digits: 1, spaces: true }],
    ["Passwords must be 8 to 16 characters long, contain at least one digit and no spaces.", { min: 8, max: 16, digits: 1, spaces: true }],
    ["At least 8 characters long, at least one uppercase letter, one lowercase letter, one number and one special character (!@#$%^&*).", { min: 8, upper: 1, lower: 1, digits: 1, symbols: 1, only: "!@#$%^&*" }],
    ["Use 8 or more characters with a mix of letters, numbers & symbols", { min: 8, lower: 1, digits: 1, symbols: 1 }],
    ["8+ characters, 1 uppercase, 1 symbol", { min: 8, upper: 1, symbols: 1 }],
    ["- 12+ chars\n- Mixed case\n- No whitespace\n- Max 64", { min: 12, max: 64, lower: 1, upper: 1, spaces: true }],
    ["1. At least 8 characters\n2. One digit\n3) One symbol", { min: 8, digits: 1, symbols: 1 }],
    ["≥ 12 characters, ≤ 128 characters", { min: 12, max: 128 }],
    ["Minimum length: 8. Maximum length: 64.", { min: 8, max: 64 }],
    ["Minimum 8 characters, maximum 16. At least 1 number. No spaces. Don't use & or <", { min: 8, max: 16, digits: 1, spaces: true, avoid: "&<" }],
    ["Must be 8 characters or longer", { min: 8 }],
    ["Must be more than 7 and less than 21 characters", { min: 8, max: 20 }],
    ["Cannot be longer than 20 characters", { max: 20 }],
    ["The password must be at least\n8 characters long", { min: 8 }],
    ["at least 2 digits, 2 capital letters and 2 special characters. Allowed special characters: ! @ # $ % - _", { digits: 2, upper: 2, symbols: 2, only: "!@#$%-_" }],
    ["must contain at least one numeric digit, one uppercase and one lowercase letter", { digits: 1, upper: 1, lower: 1 }],
    ["Must include at least one of these special characters: @ $ ! % * ? &", { symbols: 1, only: "@$!%*?&" }],
    ["include 3 of 4: uppercase, lowercase, number, symbol", { upper: 1, lower: 1, digits: 1, symbols: 1, kept: ["kinds"] }],
    ["Between 10 and 20 characters. Only letters and numbers are allowed. Must start with a letter.", { min: 10, max: 20, off: ["symbols"], start: "letter" }],
    ["Alphanumeric characters only, 6-12 characters", { min: 6, max: 12, off: ["symbols"] }],
    ["Allowed: letters, numbers, . - _", { only: ".-_" }],
    ["can only contain letters (a-z, A-Z), numbers (0-9) and the special characters !@#$%^&*", { only: "!@#$%^&*" }],
    ["No special characters except - and _", { only: "-_" }],
    ["Special characters are not allowed. Cannot begin with a number.", { off: ["symbols"], start: "letter" }],
    ["Your password can't contain spaces or these characters: \\ / : * ? \" < > |", { spaces: true, avoid: '\\/:*?"<>|' }],
    ["may not contain the characters <, >, or &.", { avoid: "<>&" }],
    ["It cannot contain:\n- spaces\n- your username\n- the symbols < > &", { spaces: true, avoid: "<>&", kept: ["personal"] }],
    ["Must not contain more than 2 consecutive identical characters", { run: 2 }],
    ["Must not contain three identical characters in a row", { run: 2 }],
    ["No more than 2 identical characters in a row (e.g., 111 not allowed)", { run: 2 }],
    ["Do not use the same character more than three times in a row", { run: 3 }],
    ["No repeated characters", { distinct: true }],
    ["should have at least 5 different characters", { distinct: true }],
    ["No sequences such as 1234 or abcd.", { open: ["sequences"] }],
    ["Must be exactly 4 digits", { min: 4, max: 4, off: ["lower", "upper", "symbols"] }],
    ["Must be 6 to 8 digits", { min: 6, max: 8, off: ["lower", "upper", "symbols"] }],
    ["Cannot start or end with a space", { spaces: true }],
    ["Passwords expire after 90 days. You may not reuse any of your last 5 passwords.", { kept: ["earlier", "other"] }],
    ["Do not use your name, date of birth or any dictionary word.", { kept: ["personal", "words"] }],
    ["at least 15 characters OR at least 8 characters including a number and a lowercase letter", { min: 15, digits: 1, lower: 1 }],
    [
      "Not contain the user's account name or parts of the user's full name that exceed two consecutive characters\nBe at least six characters in length\nContain characters from three of the following four categories:\nEnglish uppercase characters (A through Z)\nEnglish lowercase characters (a through z)\nBase 10 digits (0 through 9)\nNon-alphabetic characters (for example, !, $, #, %)",
      { min: 6, upper: 1, lower: 1, digits: 1, symbols: 1, only: "!$#%", examples: true, kept: ["kinds", "personal"] },
    ],
    ["Must not contain spaces, your name or symbols.", { spaces: true, off: ["symbols"], kept: ["personal"] }],
    ["Your password cannot contain spaces, dictionary words, or the characters < and >.", { spaces: true, avoid: "<>", kept: ["words"] }],
    ["Quotes, spaces and your name are not allowed.", { spaces: true, avoid: "'\"", kept: ["personal"] }],
    ["No spaces or accented letters", { spaces: true, kept: ["foreign"] }],
    ["contains at least 1 number and none of the following characters: < > \" ' &", { digits: 1, avoid: "<>\"'&" }],
    ["May not contain %, &, or \"", { avoid: '%&"' }],
    ["No parentheses, slashes or quotes", { avoid: "()/'\"" }],
    ["Do not use any special characters such as @, # or &.", { off: ["symbols"] }],
    ["Your password can't be entirely numeric.", { lower: 1 }],
    ["Cannot be only letters", { digits: 1 }],
    ["Must not consist only of letters and numbers", { symbols: 1 }],
    ["It must contain at least one character that is not a letter or number.", { symbols: 1 }],
    ["Use letters and/or numbers.", { lower: 1, digits: 1 }],
    ["Including UPPER/lowercase and numbers", { upper: 1, lower: 1, digits: 1 }],
    ["1 upper, 1 lower, 1 number and 1 special", { upper: 1, lower: 1, digits: 1, symbols: 1 }],
    ["Uppercase letters: at least 2. Digits: 1. Special: 1.", { upper: 2, digits: 1, symbols: 1 }],
    ["8 characters (min), 72 characters (max)", { min: 8, max: 72 }],
    ["Doesn't contain 3 or more consecutive identical characters", { run: 2 }],
    ["Avoid sequences (1234), repeats (aaaa) and your name.", { distinct: true, kept: ["personal"], open: ["sequences"] }],
    ["More than one digit, symbols are optional", { digits: 2 }],
    ["Your PIN has 6 digits", { min: 6, max: 6, off: ["lower", "upper", "symbols"] }],
    [
      "Passwords must have at least one non letter or digit character. Passwords must have at least one digit ('0'-'9'). Passwords must have at least one uppercase ('A'-'Z').",
      { symbols: 1, digits: 1, upper: 1 },
    ],
    [
      "Must be at least 10 characters in length and contain characters from at least three of the following four types: English upper case (A, B, C, ... Z), lower case (a, b, c, ... z), Arabic numerals (0, 1, 2, ... 9), and special characters (~ ! @ # $).",
      { min: 10, upper: 1, lower: 1, digits: 1, symbols: 1, only: "~!@#$", kept: ["kinds"] },
    ],
  ];
  it.each(cases)("%s", (text, expected) => check(text, expected, "en"));
});

describe("rules in other languages", () => {
  const cases: [string, string, Expected][] = [
    ["fr", "Le mot de passe doit contenir entre 8 et 16 caractères, au moins un chiffre, une majuscule et pas d’espaces.", { min: 8, max: 16, digits: 1, upper: 1, spaces: true }],
    ["fr", "Ne peut pas contenir plus de 2 caractères identiques consécutifs. Uniquement des lettres et des chiffres.", { run: 2, off: ["symbols"] }],
    ["fr", "Longueur : 8 à 20 caractères. Caractères spéciaux autorisés : - _ . !", { min: 8, max: 20, only: "-_.!" }],
    ["de", "Das Passwort muss mindestens 8 Zeichen lang sein und Groß- und Kleinbuchstaben sowie eine Zahl enthalten. Leerzeichen sind nicht erlaubt.", { min: 8, upper: 1, lower: 1, digits: 1, spaces: true }],
    ["de", "Mind. 8 Zeichen, max. 20 Zeichen, inkl. 1 Ziffer; nicht mehr als 2 gleiche Zeichen hintereinander", { min: 8, max: 20, digits: 1, run: 2 }],
    ["de", "Mindestens 10, höchstens 32 Zeichen, mindestens ein Sonderzeichen (z. B. !, ?, #). Muss mit einem Buchstaben beginnen.", { min: 10, max: 32, symbols: 1, only: "!?#", examples: true, start: "letter" }],
    ["es", "La contraseña debe tener entre 8 y 15 caracteres, al menos una letra mayúscula, una minúscula y un número. No se permiten espacios.", { min: 8, max: 15, upper: 1, lower: 1, digits: 1, spaces: true }],
    ["it", "La password deve essere lunga almeno 8 caratteri e contenere almeno una lettera maiuscola, un numero e un carattere speciale. Non sono ammessi spazi.", { min: 8, upper: 1, digits: 1, symbols: 1, spaces: true }],
    ["pt", "Tenha de 8 a 12 caracteres, sem espaços e sem caracteres especiais.", { min: 8, max: 12, spaces: true, off: ["symbols"] }],
    ["nl", "Tussen 8 en 20 tekens. Minimaal 1 cijfer, 1 hoofdletter en 1 speciaal teken. Mag niet beginnen met een cijfer.", { min: 8, max: 20, digits: 1, upper: 1, symbols: 1, start: "letter" }],
  ];
  it.each(cases)("%s: %s", (language, text, expected) => check(text, expected, language));

  const denials: [string, string, Expected][] = [
    ["fr", "Le mot de passe ne doit contenir que des lettres et des chiffres.", { off: ["symbols"] }],
    ["fr", "Le mot de passe ne doit pas contenir que des chiffres.", { lower: 1 }],
    ["fr", "Au moins un chiffre et un caractère spécial !", { digits: 1, symbols: 1 }],
    ["fr", "Les accents, les espaces et les symboles sont interdits.", { spaces: true, off: ["symbols"], kept: ["foreign"] }],
    ["de", "Darf nicht nur aus Ziffern bestehen, keine Umlaute, kein ß", { lower: 1, kept: ["foreign"] }],
    ["de", "Buchstaben und/oder Zahlen. Name, Leerzeichen und Anführungszeichen sind nicht erlaubt.", { lower: 1, digits: 1, spaces: true, avoid: "'\"", kept: ["personal"] }],
    ["es", "No puede contener su nombre, acentos ni símbolos.", { off: ["symbols"], kept: ["personal", "foreign"] }],
    [
      "it",
      "Lunghezza minima di 8 caratteri e massima di 16, uso di caratteri maiuscoli e minuscoli, non deve contenere più di due caratteri identici consecutivi, inclusione di almeno un carattere speciale ad es. #, $, %",
      { min: 8, max: 16, upper: 1, lower: 1, symbols: 1, only: "#$%", examples: true, run: 2 },
    ],
    ["pt", "Não pode conter seu nome, espaços ou símbolos.", { spaces: true, off: ["symbols"], kept: ["personal"] }],
    ["nl", "Mag niet je naam, spaties of leestekens bevatten.", { spaces: true, off: ["symbols"], kept: ["personal"] }],
  ];
  it.each(denials)("%s: %s", (language, text, expected) => check(text, expected, language));
});

describe("no others", () => {
  const cases: [string, string, Expected][] = [
    ["en", "Use at least one of these symbols: @ # $ %. No other symbols allowed. 8 to 12 characters.", { min: 8, max: 12, symbols: 1, only: "@#$%" }],
    ["en", "At least one special character (!@#$%). Other special characters are not allowed. 8-16 characters", { min: 8, max: 16, symbols: 1, only: "!@#$%" }],
    ["en", "One digit, one symbol. No other symbols than ! and ? are allowed.", { digits: 1, symbols: 1, only: "!?" }],
    ["en", "At least one letter and one digit. No other characters are allowed.", { lower: 1, digits: 1, off: ["symbols"] }],
    ["en", "No other special characters are allowed. 8 characters or more, one number.", { min: 8, digits: 1, off: ["symbols"] }],
    ["de", "Mindestens ein Sonderzeichen: ! ? #. Andere Sonderzeichen sind nicht erlaubt.", { symbols: 1, only: "!?#" }],
    ["de", "Keine anderen Sonderzeichen als - und _. 8 bis 20 Zeichen", { min: 8, max: 20, only: "-_" }],
    ["fr", "Au moins un caractère spécial : ! ? #. Aucun autre caractère spécial n’est autorisé.", { symbols: 1, only: "!?#" }],
    ["es", "Al menos un carácter especial (@#$). No se permiten otros caracteres especiales.", { symbols: 1, only: "@#$" }],
    ["it", "Almeno un carattere speciale (@#$). Non sono ammessi altri caratteri speciali.", { symbols: 1, only: "@#$" }],
    ["pt", "Pelo menos um caractere especial (@#$). Outros caracteres especiais não são permitidos.", { symbols: 1, only: "@#$" }],
    ["nl", "Minimaal één speciaal teken (@#$). Andere speciale tekens zijn niet toegestaan.", { symbols: 1, only: "@#$" }],
  ];
  it.each(cases)("%s: %s", (language, text, expected) => check(text, expected, language));

  it("says so when a symbol is wanted and nobody knows which", () => {
    expect(readRules("One symbol, 8 characters. No other symbols allowed.").unread).toEqual(["No other symbols allowed"]);
  });
});

describe("what may be in it is not what has to be in it", () => {
  const cases: [string, string, Expected][] = [
    ["en", "8 to 12 characters. May contain letters and digits.", { min: 8, max: 12, off: ["symbols"] }],
    ["de", "8 bis 12 Zeichen. Darf Buchstaben und Ziffern enthalten.", { min: 8, max: 12, off: ["symbols"] }],
    ["de", "Kann Buchstaben, Zahlen und Sonderzeichen enthalten. Mindestens 8 Zeichen.", { min: 8 }],
    ["de", "Das Passwort muss Buchstaben und Ziffern enthalten.", { lower: 1, digits: 1 }],
    ["de", "Das Passwort darf keine Leerzeichen enthalten und maximal 20 Zeichen haben.", { max: 20, spaces: true }],
    ["nl", "8 tot 12 tekens. Mag letters en cijfers bevatten.", { min: 8, max: 12, off: ["symbols"] }],
  ];
  it.each(cases)("%s: %s", (language, text, expected) => check(text, expected, language));
});

describe("ways to give a length and examples", () => {
  const cases: [string, string, Expected][] = [
    ["en", "A minimum of eight (8) characters, containing at least two (2) digits", { min: 8, digits: 2 }],
    ["en", "Can't be longer than 16 characters or shorter than 8", { min: 8, max: 16 }],
    ["en", "Cannot be shorter than 8 or longer than 16 characters", { min: 8, max: 16 }],
    ["en", "Include at least 1 number or symbol (like !@#$%^).", { digits: 1, symbols: 1, only: "!@#$%^", examples: true }],
    ["fr", "Au moins un caractère spécial (par exemple ! ou ?) et 12 caractères minimum", { min: 12, symbols: 1, only: "!?", examples: true }],
  ];
  it.each(cases)("%s: %s", (language, text, expected) => check(text, expected, language));

  it("calls examples examples, and draws from them because they are sure to be accepted", () => {
    const { found, followed } = readRules("At least one special character, for example ! or ?");
    if (!found) throw new Error("not understood");
    expect(followed.map((fact) => fact.value)).toEqual(["at least 1, for example !?"]);
    expect(follow(found, base).symbolSet).toBe("!?");
    expect(describeSite(siteRulesOf(found)).map((fact) => fact.value)).toEqual(["at least 1"]);
  });
});

describe("rules that contradict each other", () => {
  const cases: [string, Expected][] = [
    ["At least 14 characters, at most 10 characters", { clash: ["length: at least 14, but at most 10"] }],
    ["Password must be 6-8 characters. Must contain at least 9 characters. One digit.", { digits: 1, clash: ["length: at least 9, but at most 8"] }],
    ["minlength: 20; maxlength: 10; required: digit; required: lower;", { digits: 1, lower: 1, off: ["upper", "symbols"], clash: ["length: at least 20, but at most 10"] }],
    ["No special characters allowed. Must contain at least one symbol. 8 characters", { min: 8, clash: ["symbols: asked for, but not allowed"] }],
    ["Must contain no numbers. Must contain at least 2 numbers.", { clash: ["digits: asked for, but not allowed"] }],
    ["Only letters. At least one number.", { off: ["symbols"], clash: ["digits: asked for, but not allowed"] }],
    ["Only lowercase letters and numbers are allowed. Must include an uppercase letter.", { off: ["symbols"], clash: ["upper: asked for, but not allowed"] }],
    ["At least 4 uppercase letters, 4 lowercase letters. Maximum 6 characters.", { clash: ["length: at most 6, but 8 characters are asked for"] }],
    ["Must start with a letter. Only digits allowed. 8 characters", { min: 8, off: ["lower", "upper", "symbols"], clash: ["start: a letter, but letters are not allowed"] }],
  ];
  it.each(cases)("%s", (text, expected) => check(text, expected));

  it("leaves those settings alone and marks both places in the text", () => {
    const text = "At least 14 characters, one digit, at most 10 characters";
    const { found, clash } = readRules(text);
    if (!found) throw new Error("not understood");
    expect(clash.map((fact) => fact.spans.map((span) => text.slice(span.from, span.to)))).toEqual([["At least 14 characters", "at most 10 characters"]]);
    expect(follow(found, { ...base, length: 17 })).toMatchObject({ length: 17, site: { min: 1, max: NO_LIMIT, need: { digits: 1 } } });
  });

  it("reads a span of lengths in either order", () => {
    check("Between 15 and 8 characters", { min: 8, max: 15 });
  });
});

describe("rules for machines", () => {
  it("reads Apple's passwordrules", () => {
    check("minlength: 12; maxlength: 24; required: lower; required: upper; required: digit; allowed: [-_.!]; max-consecutive: 2;", { min: 12, max: 24, lower: 1, upper: 1, digits: 1, only: "-_.!", run: 2 }, "passwordrules");
    check("minlength: 20; required: lower; required: digit;", { min: 20, lower: 1, digits: 1, off: ["upper", "symbols"] }, "passwordrules");
  });

  it("reads common regular expressions", () => {
    check("^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]{8,}$", { min: 8, lower: 1, upper: 1, digits: 1, symbols: 1, only: "@$!%*?&", spaces: true }, "regex");
    check("/^(?=.{8,16}$)(?!.*\\s)(?=.*[0-9]).*$/", { min: 8, max: 16, digits: 1, spaces: true }, "regex");
    check("^[A-Za-z][A-Za-z0-9_]{7,14}$", { min: 8, max: 15, only: "_", spaces: true, start: "letter" }, "regex");
    check("^(?=(?:.*[A-Z]){2})(?=.*[^A-Za-z0-9])(?!.*(.)\\1{2}).{12,}$", { min: 12, upper: 2, symbols: 1, run: 2 }, "regex");
    check("^(?!.*[<>&]).{8,64}$", { min: 8, max: 64, avoid: "<>&" }, "regex");
  });

  it("makes passwords that the expression itself accepts", () => {
    for (const source of ["^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]{8,24}$", "^[A-Za-z][A-Za-z0-9_]{7,14}$", "^(?!.*(.)\\1)(?=(?:.*\\d){3}).{10,16}$"]) {
      const { found } = readRules(source);
      if (!found) throw new Error(source);
      for (const password of sample(planPassword(follow(found, base)), 300)) expect(password).toMatch(new RegExp(source));
    }
  });
});

const base: PasswordOptions = {
  length: 20,
  lower: true,
  upper: true,
  digits: true,
  symbols: true,
  symbolSet: DEFAULT_SYMBOLS,
  excludeLookalikes: false,
  requireEach: true,
  noRepeats: false,
  site: null,
};

describe("settings that follow", () => {
  it("aims at 20 characters within the limits of the site", () => {
    const lengthFor = (text: string) => {
      const { found } = readRules(text);
      return found ? follow(found, base).length : 0;
    };
    expect(lengthFor("8 to 16 characters")).toBe(16);
    expect(lengthFor("8 to 64 characters")).toBe(20);
    expect(lengthFor("at least 25 characters")).toBe(25);
    expect(lengthFor("at least 8 characters")).toBe(20);
    expect(lengthFor("up to 255 characters")).toBe(20);
  });

  it("keeps the generator inside its own limits", () => {
    const { found } = readRules("at most 255 characters");
    if (!found) throw new Error("not understood");
    expect(siteRulesOf(found).max).toBe(255);
    expect(lengthRange(siteRulesOf(found))).toEqual({ min: 4, max: 128 });
    expect(lengthRange(null)).toEqual({ min: 4, max: 128 });
  });

  it("uses every kind when a site wants several of them", () => {
    const { found } = readRules("At least 3 of the following: uppercase, lowercase, numbers, symbols");
    if (!found) throw new Error("not understood");
    expect(follow(found, { ...base, requireEach: false }).requireEach).toBe(true);
  });

  it("gives the settings back as they were, with what was changed by hand since", () => {
    const { found } = readRules("8 to 12 characters, letters and digits only");
    if (!found) throw new Error("not understood");
    const before = { ...base, length: 20, noRepeats: true };
    const followed = follow(found, before);
    expect(followed).toMatchObject({ length: 12, symbols: false, noRepeats: true });
    expect(withoutRules(followed)).toEqual(before);
    expect(withoutRules({ ...followed, excludeLookalikes: true, length: 10 })).toEqual({ ...before, excludeLookalikes: true, length: 10 });
    // The way back is stored with the rules, so it is still there after a reload.
    const stored = sanitizeSettings(JSON.parse(JSON.stringify({ password: followed }))).password;
    expect(withoutRules(stored)).toEqual(before);
    // Earlier versions stored the rules without it.
    expect(withoutRules({ ...followed, site: siteRulesOf(found) })).toEqual({ ...followed, site: null });
  });

  it("never makes a password shorter than somebody had set it without need", () => {
    const lengthFor = (text: string, length: number) => {
      const { found } = readRules(text);
      return found ? follow(found, { ...base, length }).length : 0;
    };
    expect(lengthFor("at least one digit, no spaces", 32)).toBe(32);
    expect(lengthFor("at least one digit, no spaces", 9)).toBe(9);
    expect(lengthFor("8 to 64 characters", 32)).toBe(32);
    expect(lengthFor("8 to 64 characters", 9)).toBe(20);
    expect(lengthFor("8 to 16 characters", 32)).toBe(16);
  });

  it("says so when a site wants more than can be made", () => {
    const { found } = readRules("Use at least 200 characters");
    if (!found) throw new Error("not understood");
    expect(planPassword(follow(found, base))).toEqual({ ok: false, error: "The site wants at least 200 characters. Keysmith makes up to 128." });
  });

  it("can say later which rules are in force, without the text", () => {
    const { found } = readRules("8 to 16 characters, at least one digit, no spaces, no \" or \\");
    if (!found) throw new Error("not understood");
    expect(describeSite(siteRulesOf(found)).map(({ label, value }) => `${label}: ${value}`)).toEqual(["Length: 8 to 16", "Digits: at least 1", 'Characters not allowed: "\\']);
    const { found: open } = readRules("at least one symbol");
    if (!open) throw new Error("not understood");
    expect(describeSite(siteRulesOf(open)).map((fact) => fact.id)).toEqual(["symbols"]);
  });

  it("makes passwords that keep every rule of a long list", () => {
    const { found } = readRules("10 to 14 characters. At least 2 digits and 2 capital letters. Only these special characters: ! - _. Must start with a letter. No more than 2 identical characters in a row. No spaces.");
    if (!found) throw new Error("not understood");
    const options = follow(found, { ...base, symbols: false });
    expect(options.length).toBe(14);
    for (const password of sample(planPassword(options), 400)) {
      expect(password).toMatch(/^[a-zA-Z][a-zA-Z0-9!\-_]{13}$/);
      expect(password.match(/[0-9]/g)?.length).toBeGreaterThanOrEqual(2);
      expect(password.match(/[A-Z]/g)?.length).toBeGreaterThanOrEqual(2);
      expect(password).not.toMatch(/(.)\1\1/);
    }
    expect(ready(planPassword(options)).explain.join(" ")).toContain("the site's rules");
  });
});

describe("text that is not a rule", () => {
  it("does not invent anything", () => {
    for (const text of ["", "Pick something you can remember!", "Le chat est sur la table.", "パスワードは8文字以上", "hunter2"]) expect(readRules(text).found, text).toBeNull();
  });

  it("says which passage was not understood", () => {
    const { found, unread } = readRules("At least 8 characters. Contact us at 555 1234.");
    expect(found?.min).toBe(8);
    expect(unread).toEqual(["Contact us at 555 1234"]);
    expect(readRules("Must differ from the old one, be 10+ characters, no spaces, hieroglyphs or quotes").unread).toEqual(["Must differ from the old one", "hieroglyphs"]);
    expect(readRules("Must contain a letter, a digit and a rune").unread).toEqual(["rune"]);
    expect(readRules("No brackets").unread).toEqual(["brackets"]);
    expect(readRules("At least one letter, but not more than 3 digits").unread).toEqual(["not more than 3 digits"]);
  });

  it("takes no notice of polite words and empty phrases", () => {
    for (const text of ["Password can't be blank", "Passwords do not match", "Votre mot de passe est-il assez long ?"]) expect(readRules(text), text).toMatchObject({ found: null, unread: [] });
    expect(readRules("Please use 8 characters, letters, numbers, etc.").unread).toEqual([]);
  });

  it("marks where in the text each rule stands", () => {
    const text = "Your password needs at least one digit and 8–16 characters.";
    const places = readRules(text).followed.map((fact) => [fact.id, ...fact.spans.map((span) => text.slice(span.from, span.to))]);
    expect(places).toEqual([
      ["length", "8–16 characters"],
      ["digits", "needs at least one digit"],
    ]);
  });

  it("stays quick for long and odd texts", () => {
    const started = performance.now();
    for (const text of ["at least 8 characters and ".repeat(400), "(".repeat(4000), "!@# ".repeat(1000), "a-z".repeat(1300), "(?=".repeat(1200)]) readRules(text);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
