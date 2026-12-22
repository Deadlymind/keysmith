import { makePair, PairUnavailable, type Pair } from "@/engine/pairs";
import { fromDice, inCase, joinWords, ROLLS, wordsOfRolls } from "@/engine/passphrase";
import { textOf, type Piece } from "@/engine/plan";
import { cryptoRng } from "@/engine/random";
import { PAIR_BITS, pairKindOf, partOf, planFor, type SecretKind, type Settings } from "@/engine/settings";

/** A key as it lies on the bench. */
export interface Cut {
  id: number;
  pieces: readonly Piece[];
  /** What is copied. For key pairs the private half. */
  text: string;
  bits: number;
  pair: Pair | null;
  /** Rolls of real dice, 1 to 6, while a passphrase is made with them. */
  rolls: readonly number[];
  /** When it was made. */
  at: number;
  /** The browser is still working on it. What is shown until then is the key before. */
  waiting: boolean;
  /** The browser cannot make this kind of key. */
  refused: boolean;
}

/** The settings and the key that was cut to them. Undo brings both back. */
export interface Work {
  settings: Settings;
  cut: Cut;
}

let serial = 0;
function make(more: Partial<Cut>): Cut {
  serial += 1;
  return { pieces: [], text: "", bits: 0, pair: null, rolls: [], waiting: false, refused: false, ...more, id: serial, at: Date.now() };
}

/** A key from pieces that were drawn elsewhere on the page. */
export const cutOf = (pieces: readonly Piece[], bits: number): Cut => make({ pieces, text: textOf(pieces), bits });

export const usesDice = (settings: Settings): boolean => settings.mode === "passphrase" && settings.dice;

/** Rolls that the wanted number of words takes. */
export const rollsNeeded = (settings: Settings): number => settings.passphrase.words * ROLLS;

/** A passphrase from real dice, as far as it has been rolled. */
export function cutFromDice(settings: Settings, rolls: readonly number[]): Cut {
  const kept = rolls.slice(0, rollsNeeded(settings));
  const { capitalisation, separator } = fromDice(settings.passphrase);
  const words = wordsOfRolls(kept).map((word) => inCase(word, capitalisation === "mixed" ? "lower" : capitalisation));
  const pieces = joinWords(words, separator);
  return make({ pieces, text: textOf(pieces), rolls: kept, bits: words.length * ROLLS * Math.log2(6) });
}

/** A new key for these settings. Key pairs take the browser a moment: they come out as `waiting`. */
export function cutFor(settings: Settings, before?: Cut): Cut {
  if (usesDice(settings)) return cutFromDice(settings, before?.rolls ?? []);
  const plan = planFor(settings, "en");
  if (!plan) return make({ ...(before?.pair ? before : {}), waiting: true });
  if (!plan.ok) return make({});
  return cutOf(plan.make(cryptoRng), plan.bits);
}

/** Finishes a cut that is waiting for the browser. */
export async function cutPair(settings: Settings): Promise<Cut> {
  const kind = pairKindOf(settings);
  if (!kind) return cutFor(settings);
  try {
    const pair = await makePair(kind, settings.secret.comment);
    return make({ pair, text: partOf(pair, "private"), bits: PAIR_BITS });
  } catch (error) {
    if (error instanceof PairUnavailable) return make({ refused: true });
    throw error;
  }
}

/** A key that somebody could use, not a blank and not half a passphrase. */
export const isFinished = ({ cut, settings }: Work): boolean =>
  cut.text !== "" && !cut.waiting && (!usesDice(settings) || cut.rolls.length === rollsNeeded(settings));

export const SECRET_NAMES: Record<SecretKind, string> = {
  token: "API token",
  bytes: "Random bytes",
  uuid: "UUID",
  env: ".env file",
  ssh: "SSH key pair",
  wireguard: "WireGuard keys",
  age: "age key pair",
};

/** What kind of thing the settings make, in English. */
export function nameOf({ mode, secret }: Settings): string {
  switch (mode) {
    case "password":
      return "Password";
    case "passphrase":
      return "Passphrase";
    case "pin":
      return "PIN";
    case "pronounceable":
      return "Pronounceable";
    case "pattern":
      return "Pattern";
    case "secret":
      return SECRET_NAMES[secret.kind];
  }
}
