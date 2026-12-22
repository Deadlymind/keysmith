/**
 * Unbiased random numbers from the browser's cryptographic generator.
 *
 * Everything Keysmith generates goes through `Rng.int`, and the only entropy source in this
 * file is `crypto.getRandomValues`. Nothing here or in the files that use it calls `Math.random`.
 */

/** A source of uniformly distributed integers. */
export interface Rng {
  /** A uniform integer in `[0, n)`. `n` must be an integer from 1 to 2^32. */
  int(n: number): number;
}

const WORD_RANGE = 2 ** 32;

/**
 * Turns uniform words in `[0, range)` into a uniform integer in `[0, n)` by rejection sampling.
 *
 * `word % n` alone is biased whenever `range` is not a multiple of `n`: the lowest
 * `range % n` results would come up once more often than the rest. So the words at the top of
 * the range that do not fill a complete block of `n` are thrown away and drawn again, which
 * leaves every result with exactly the same number of words mapping to it.
 *
 * `range` is a parameter so that tests can check the distribution exhaustively with a small one.
 */
export function uniformInt(n: number, nextWord: () => number, range: number = WORD_RANGE): number {
  if (!Number.isInteger(n) || n < 1 || n > range) {
    throw new RangeError(`uniformInt: n must be an integer from 1 to ${range}, got ${n}`);
  }
  if (n === 1) return 0;
  const limit = range - (range % n); // the largest multiple of n that fits in the range
  for (;;) {
    const word = nextWord();
    if (word < limit) return word % n;
  }
}

/** Fills a buffer with random 32-bit words. */
export type WordFiller = (buffer: Uint32Array) => void;

const cryptoFiller: WordFiller = (buffer) => {
  globalThis.crypto.getRandomValues(buffer);
};

/**
 * An `Rng` over 32-bit words. Words are fetched in small batches and each one is used once.
 * The batch is wiped as it is consumed so unused or used randomness does not linger in memory.
 */
export function createRng(fill: WordFiller = cryptoFiller, batchSize = 64): Rng {
  const buffer = new Uint32Array(batchSize);
  let next = batchSize;
  const nextWord = () => {
    if (next >= batchSize) {
      fill(buffer);
      next = 0;
    }
    const word = buffer[next];
    buffer[next] = 0;
    next += 1;
    return word;
  };
  return { int: (n) => uniformInt(n, nextWord) };
}

/** The generator used by the app: `crypto.getRandomValues` with rejection sampling. */
export const cryptoRng: Rng = createRng();

/** A uniform whole number in `[0, n)` for an `n` of any size. */
export function bigBelow(n: bigint, rng: Rng): bigint {
  if (n < 1n) throw new RangeError("bigBelow: n must be at least 1");
  const bits = (n - 1n).toString(2).length;
  const words = Math.ceil(bits / 32);
  // Only as many bits as needed are kept, so at least every second draw is in range.
  const top = 2 ** (bits - (words - 1) * 32);
  for (;;) {
    let value = BigInt(rng.int(top));
    for (let word = 1; word < words; word += 1) value = (value << 32n) | BigInt(rng.int(WORD_RANGE));
    if (value < n) return value;
  }
}

/** One uniformly chosen element. */
export function pick<T>(items: ArrayLike<T>, rng: Rng): T {
  if (items.length === 0) throw new RangeError("pick: nothing to choose from");
  return items[rng.int(items.length)];
}

/** Fisher–Yates shuffle, in place. Every ordering is equally likely. */
export function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = rng.int(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** `count` different elements in random order (a uniform sample without replacement). */
export function sampleDistinct<T>(items: readonly T[], count: number, rng: Rng): T[] {
  if (count > items.length) throw new RangeError("sampleDistinct: not enough items");
  const pool = items.slice();
  for (let i = 0; i < count; i += 1) {
    const j = i + rng.int(pool.length - i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
