/**
 * Counts every password that follows a set of rules, and picks one of them by its number.
 *
 * Drawing characters and repairing the result afterwards ("put a digit here, then shuffle") makes
 * some passwords likelier than others. Drawing until one happens to fit is fair but can take
 * forever. So the rules are turned into a count instead: how many ways are there to finish a
 * password from this point on? With those counts one uniform number selects one password, each
 * exactly as likely as the next, and log2 of the total is the exact entropy.
 */
import { bigBelow, sampleDistinct, shuffle, type Rng } from "./random";

export interface CountedSet {
  /** How many different characters the set has. */
  size: number;
  /** The password has at least this many characters of the set. */
  min: number;
  /** Whether the password may start with a character of this set. */
  first: boolean;
}

export interface CountedRules {
  /** Sets that share no character. */
  sets: readonly CountedSet[];
  /** Every character at most once. */
  distinct: boolean;
  /** The same character at most this often in a row. 0 for no limit. */
  run: number;
}

/** One character: which set, and which member of it. */
export type Place = readonly [set: number, member: number];

/** The passwords of one length. */
export interface Counted {
  /** How many different passwords follow the rules. */
  total: bigint;
  /** One of them, each equally likely. */
  draw(rng: Rng): Place[];
}

/** The option that a number falls on when the options are laid end to end. */
function choose<T extends { ways: bigint }>(options: readonly T[], rng: Rng): T {
  let number = bigBelow(
    options.reduce((sum, option) => sum + option.ways, 0n),
    rng,
  );
  for (const option of options) {
    if (number < option.ways) return option;
    number -= option.ways;
  }
  throw new RangeError("choose: nothing to choose from");
}

/* ------------------------------------------------ characters may come again */

interface Move {
  set: number;
  /** The same character this many times. */
  taken: number;
  /** Characters to choose from. */
  choices: number;
  ways: bigint;
}

/**
 * The password is built from blocks of one character, at most `run` long and each different from
 * the block before. Without a limit on repetition every character is a block of its own, and may
 * be followed by itself.
 */
function withRepeats({ sets, run }: CountedRules): (length: number) => Counted {
  const limit = Math.max(0, run);
  // What the sets still need, as one number in a mixed base.
  const places: number[] = [];
  let codes = 1;
  for (const set of sets) {
    places.push(codes);
    codes *= set.min + 1;
  }
  const openOf = (code: number, set: number) => Math.floor(code / places[set]) % (sets[set].min + 1);
  /** What is still needed after `taken` characters of a set. */
  const less = (code: number, set: number, taken: number) => code - Math.min(openOf(code, set), taken) * places[set];
  const longest = (left: number) => (limit ? Math.min(limit, left) : 1);

  type Next = { blocks: bigint[]; all: bigint };
  const known = new Map<number, Next>();
  /** With `left` characters to go: the ways to go on with one given character of each set, and with any at all. */
  const nextOf = (left: number, code: number): Next => {
    const key = left * codes + code;
    let next = known.get(key);
    if (!next) {
      let needed = 0;
      for (let set = 0; set < sets.length; set += 1) needed += openOf(code, set);
      const blocks = sets.map(({ size }, set) => {
        let ways = 0n;
        if (size > 0 && needed <= left) for (let taken = 1; taken <= longest(left); taken += 1) ways += after(left - taken, less(code, set, taken), set);
        return ways;
      });
      next = { blocks, all: blocks.reduce((sum, ways, set) => sum + ways * BigInt(sets[set].size), 0n) };
      known.set(key, next);
    }
    return next;
  };
  /** Ways to finish after a block of the set `last`. With a limit, the next block takes another character. */
  const after = (left: number, code: number, last: number): bigint => {
    if (left === 0) return code === 0 ? 1n : 0n;
    const next = nextOf(left, code);
    return limit ? next.all - next.blocks[last] : next.all;
  };

  /** Every block that can come next, for drawing. */
  const moves = (left: number, code: number, last: number, start: boolean): Move[] => {
    const found: Move[] = [];
    sets.forEach(({ size, first }, set) => {
      const choices = size - (limit && set === last ? 1 : 0);
      if (choices < 1 || (start && !first)) return;
      for (let taken = 1; taken <= longest(left); taken += 1) {
        const ways = BigInt(choices) * after(left - taken, less(code, set, taken), set);
        if (ways) found.push({ set, taken, choices, ways });
      }
    });
    return found;
  };

  return (length) => {
    const opening = moves(length, codes - 1, -1, true);
    return {
      total: opening.reduce((sum, move) => sum + move.ways, 0n),
      draw(rng) {
        const drawn: Place[] = [];
        let code = codes - 1;
        let last: Place = [-1, -1];
        while (drawn.length < length) {
          const { set, taken, choices } = choose(drawn.length ? moves(length - drawn.length, code, last[0], false) : opening, rng);
          let member = rng.int(choices);
          // The character of the block before is not among the choices.
          if (limit && set === last[0] && member >= last[1]) member += 1;
          for (let again = 0; again < taken; again += 1) drawn.push([set, member]);
          code = less(code, set, taken);
          last = [set, member];
        }
        return drawn;
      },
    };
  };
}

/* ------------------------------------------------- shared out among the sets */

const triangle: bigint[][] = [[1n]];
/** Ways to pick `k` of `n` places. */
function placings(n: number, k: number): bigint {
  for (let row = triangle.length; row <= n; row += 1) {
    const above = triangle[row - 1];
    triangle.push(Array.from({ length: row + 1 }, (_, at) => (above[at - 1] ?? 0n) + (above[at] ?? 0n)));
  }
  return triangle[n][k] ?? 0n;
}

/** Ways to put `k` different members of a set of `n` in order. */
function arrangements(n: number, k: number): bigint {
  let ways = 1n;
  for (let at = 0; at < k; at += 1) ways *= BigInt(n - at);
  return ways;
}

/**
 * First how many characters each set gets, then their places, then the characters. This works for
 * characters that come only once, and wherever equal neighbours do not matter.
 */
function inShares({ sets, distinct }: CountedRules, length: number): Counted {
  const fillings = (size: number, places: number) => (distinct ? arrangements(size, places) : BigInt(size) ** BigInt(places));
  /** Shares `all` places out among the sets, one set after the other. */
  const sharing = (among: readonly CountedSet[], all: number) => {
    const known = new Map<number, { used: number; ways: bigint }[]>();
    const options = (set: number, places: number): { used: number; ways: bigint }[] => {
      const key = set * (length + 1) + places;
      let found = known.get(key);
      if (!found) {
        found = [];
        const { size, min } = among[set];
        for (let used = min; used <= (distinct ? Math.min(places, size) : places); used += 1) {
          const after = waysFrom(set + 1, places - used);
          if (after) found.push({ used, ways: placings(places, used) * fillings(size, used) * after });
        }
        known.set(key, found);
      }
      return found;
    };
    const waysFrom = (set: number, places: number): bigint => {
      if (set === among.length) return places === 0 ? 1n : 0n;
      return options(set, places).reduce((sum, option) => sum + option.ways, 0n);
    };
    return { options, ways: waysFrom(0, all) };
  };

  // The first character is settled on its own, because it may have a rule of its own.
  const opening = sets.flatMap((set, index) => {
    if (!set.first || set.size < 1) return [];
    const rest = sets.map((one, at) => (at === index ? { ...one, size: one.size - (distinct ? 1 : 0), min: Math.max(0, one.min - 1) } : one));
    const shares = sharing(rest, length - 1);
    return shares.ways ? [{ index, shares, ways: BigInt(set.size) * shares.ways }] : [];
  });

  return {
    total: opening.reduce((sum, option) => sum + option.ways, 0n),
    draw(rng) {
      const { index, shares } = choose(opening, rng);
      const first = rng.int(sets[index].size);
      const order: number[] = [];
      let places = length - 1;
      const members = sets.map(({ size }, set) => {
        const { used } = choose(shares.options(set, places), rng);
        places -= used;
        for (let one = 0; one < used; one += 1) order.push(set);
        if (!distinct) return Array.from({ length: used }, () => rng.int(size));
        const left = Array.from({ length: size }, (_, member) => member).filter((member) => set !== index || member !== first);
        return sampleDistinct(left, used, rng);
      });
      return [[index, first], ...shuffle(order, rng).map((set): Place => [set, members[set].pop() as number])];
    },
  };
}

/* ------------------------------------------------------------- which way to go */

/** How many states of "still needed" there are. */
const statesOf = ({ sets }: CountedRules) => sets.reduce((states, { min }) => states * (min + 1), 1);

/** Whether counting would keep the page waiting: a limit on equal neighbours together with large demands on several sets. */
export const isTangled = (rules: CountedRules, length: number): boolean =>
  !rules.distinct && rules.run > 0 && rules.run < length && statesOf(rules) * length * rules.run > 400_000;

/** Counts the passwords of any length under the same rules. What was counted once is kept. */
export function passwordCounter(rules: CountedRules): (length: number) => Counted {
  const { distinct, run } = rules;
  // Counting on from length to length is quick as long as there are few states.
  const few = !distinct && statesOf(rules) <= 400;
  const onwards = withRepeats(rules);
  const known = new Map<number, Counted>();
  return (length) => {
    if (few || (!distinct && run > 0 && run < length)) return onwards(length);
    const counted = known.get(length) ?? inShares(rules, length);
    known.set(length, counted);
    return counted;
  };
}

/** log2 of a whole number of any size. `-Infinity` for 0. */
export function log2Of(count: bigint): number {
  if (count <= 0n) return -Infinity;
  const digits = count.toString(16);
  const lead = digits.slice(0, 14); // 56 bits, more than a number can hold exactly
  return Math.log2(Number.parseInt(lead, 16)) + 4 * (digits.length - lead.length);
}
