import { locale, t } from "../i18n";
import { BASE62, base32, base64, base64url, hex, tokenChecksum } from "./encode";
import { planPassphrase } from "./passphrase";
import { planPassword, type PasswordOptions } from "./password";
import { invalid, ready, textOf, twoDecimals, type Piece, type Plan, type ReadyPlan } from "./plan";
import type { Rng } from "./random";

export type Encoding = "hex" | "base64" | "base64url" | "base32";
export const ENCODINGS: readonly Encoding[] = ["hex", "base64", "base64url", "base32"];

export interface BytesOptions {
  bytes: number;
  encoding: Encoding;
}
export interface TokenOptions {
  prefix: string;
  length: number;
  checksum: boolean;
}
export type UuidVersion = 4 | 7;

const write: Record<Encoding, (bytes: Uint8Array) => string> = { hex, base64, base64url, base32 };
/** Characters that `bytes` take in a notation. */
export const widthOf = (bytes: number, encoding: Encoding): number => write[encoding](new Uint8Array(bytes)).length;

export const randomBytes = (count: number, rng: Rng): Uint8Array => Uint8Array.from({ length: count }, () => rng.int(256));

export function planBytes({ bytes, encoding }: BytesOptions): ReadyPlan {
  const explain = [t("{count} random bytes are {bits} bits", { count: bytes, bits: bytes * 8 }), t("The notation adds nothing: it writes them down in {length} characters", { length: widthOf(bytes, encoding) })];
  return ready(256n ** BigInt(bytes), explain, (rng) => [{ kind: "free", text: write[encoding](randomBytes(bytes, rng)) }]);
}

/** What a prefix may consist of, so that a double click selects the whole token. */
export const cleanPrefix = (prefix: string): string => prefix.replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);

/** An API key as large services make them: a name to find leaked ones by, randomness, and a checksum. */
export function planToken({ prefix, length, checksum }: TokenOptions, lang = locale()): ReadyPlan {
  const name = cleanPrefix(prefix);
  const explain = [t("{length} characters, each from {size} letters and digits ({bits} bits each)", { length, size: BASE62.length, bits: twoDecimals(Math.log2(BASE62.length), lang) })];
  if (name) explain.push(t("The prefix says what the token is for and lets scanners find it in public code. It is no secret."));
  if (checksum) explain.push(t("The last 6 characters are a checksum (CRC-32 in base 62). They reveal typing mistakes without a look into the database and add nothing to the strength."));
  return ready(BigInt(BASE62.length) ** BigInt(length), explain, (rng) => {
    const body = Array.from({ length }, () => BASE62[rng.int(BASE62.length)]).join("");
    const pieces: Piece[] = [{ kind: "free", text: body }];
    if (name) pieces.unshift({ kind: "fixed", text: `${name}_` });
    if (checksum) pieces.push({ kind: "fixed", text: tokenChecksum(body) });
    return pieces;
  });
}

/** RFC 9562. Version 4 is random, version 7 starts with the time and sorts by age. */
export function planUuid(version: UuidVersion, now: () => number = Date.now): ReadyPlan {
  const explain =
    version === 4
      ? [t("122 of the 128 bits are random, the other 6 say that this is version 4")]
      : [t("The first 48 bits are the time in milliseconds, so newer IDs sort after older ones"), t("74 bits are random. Do not use this ID as a password: part of it can be guessed")];
  return ready(version === 4 ? 2n ** 122n : 2n ** 74n, explain, (rng) => {
    const bytes = randomBytes(16, rng);
    if (version === 7) {
      let time = now();
      for (let at = 5; at >= 0; at -= 1) {
        bytes[at] = time % 256;
        time = Math.floor(time / 256);
      }
    }
    bytes[6] = (bytes[6] & 0x0f) | (version << 4);
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const text = hex(bytes).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
    if (version === 4) return [{ kind: "free", text }];
    return [
      { kind: "fixed", text: text.slice(0, 15) },
      { kind: "free", text: text.slice(15) },
    ];
  });
}

/* --------------------------------------------------------------- .env files */

export type EnvKind = "hex" | "base64url" | "password" | "token" | "uuid" | "passphrase";
export const ENV_KINDS: readonly EnvKind[] = ["hex", "base64url", "password", "token", "uuid", "passphrase"];
export interface EnvLine {
  name: string;
  kind: EnvKind;
}
export const MAX_ENV_LINES = 24;
export const isEnvName = (name: string): boolean => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);

/** For the next line: SECRET_4, or the first number after it that is not taken. */
export function newEnvName(lines: readonly EnvLine[]): string {
  let number = lines.length + 1;
  while (lines.some((line) => line.name === `SECRET_${number}`)) number += 1;
  return `SECRET_${number}`;
}

const lettersAndDigits: PasswordOptions = {
  length: 32,
  lower: true,
  upper: true,
  digits: true,
  symbols: false,
  symbolSet: "",
  excludeLookalikes: false,
  requireEach: true,
  noRepeats: false,
  site: null,
};

function planValue(kind: EnvKind): Plan {
  switch (kind) {
    case "hex":
      return planBytes({ bytes: 32, encoding: "hex" });
    case "base64url":
      return planBytes({ bytes: 48, encoding: "base64url" });
    case "token":
      return planToken({ prefix: "", length: 40, checksum: false });
    case "uuid":
      return planUuid(4);
    case "passphrase":
      return planPassphrase({ words: 7, separator: "-", capitalisation: "lower", addNumber: false, addSymbol: false });
    default:
      return planPassword(lettersAndDigits);
  }
}

/**
 * A file with one secret per line. All values consist of letters, digits, `-` and `_`, so they need
 * no quotes in any shell, in Docker, in a URL or in the many readers of `.env` files.
 */
export function planEnv(lines: readonly EnvLine[], lang = locale()): Plan {
  if (lines.length === 0) return invalid(t("The file is empty. Add a line."));
  const wrong = lines.find((line) => !isEnvName(line.name));
  if (wrong) {
    return invalid(
      wrong.name === "" ? t("One line has no name yet.") : t("“{name}” cannot be a variable name. Use letters, digits and _, and do not start with a digit.", { name: wrong.name }),
    );
  }
  const twice = lines.find((line, at) => lines.findIndex((other) => other.name === line.name) !== at);
  if (twice) return invalid(t("“{name}” is there twice. The second line would win.", { name: twice.name }));
  const plans = lines.map((line) => ({ line, plan: planValue(line.kind) as ReadyPlan }));
  const weakest = plans.reduce((least, one) => (one.plan.count < least.plan.count ? one : least));
  const explain = [t("The file is as strong as its weakest line: {name} with {bits} bits", { name: weakest.line.name, bits: Math.round(weakest.plan.bits).toLocaleString(lang) })];
  return ready(weakest.plan.count, explain, (rng) =>
    plans.flatMap(({ line, plan }, at): Piece[] => [
      { kind: "fixed", text: `${at ? "\n" : ""}${line.name}=` },
      { kind: "free", text: textOf(plan.make(rng)) },
    ]),
  );
}
