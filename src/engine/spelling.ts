import { t } from "../i18n";

/** The spelling alphabet of aviation and radio, the same in every language. */
const LETTERS = "Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu".split(" ");
const DIGIT_NAMES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const SIGNS: Record<string, string> = {
  " ": "space",
  "!": "exclamation mark",
  '"': "double quote",
  "#": "hash",
  $: "dollar sign",
  "%": "percent sign",
  "&": "ampersand",
  "'": "apostrophe",
  "(": "opening bracket",
  ")": "closing bracket",
  "*": "asterisk",
  "+": "plus sign",
  ",": "comma",
  "-": "hyphen",
  ".": "full stop",
  "/": "slash",
  ":": "colon",
  ";": "semicolon",
  "<": "less-than sign",
  "=": "equals sign",
  ">": "greater-than sign",
  "?": "question mark",
  "@": "at sign",
  "[": "opening square bracket",
  "\\": "backslash",
  "]": "closing square bracket",
  "^": "caret",
  _: "underscore",
  "`": "backtick",
  "{": "opening curly bracket",
  "|": "vertical bar",
  "}": "closing curly bracket",
  "~": "tilde",
};

export type CharKind = "letter" | "digit" | "symbol";
export function kindOf(character: string): CharKind {
  if (/^[a-z]$/i.test(character)) return "letter";
  return /^[0-9]$/.test(character) ? "digit" : "symbol";
}

/** A character in words, for reading a password to somebody: "capital Kilo", "seven", "hash". */
export function spell(character: string): string {
  const lower = character.toLowerCase();
  if (/^[a-z]$/.test(lower)) {
    const word = LETTERS[lower.charCodeAt(0) - 97];
    return character === lower ? word : t("capital {letter}", { letter: word });
  }
  if (/^[0-9]$/.test(character)) return t(DIGIT_NAMES[Number(character)]);
  const name = SIGNS[character];
  return name ? t(name) : character;
}
