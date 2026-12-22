import { sha256 } from "@/engine/sha256";

/**
 * Where the teeth of a key come from. The secret goes through SHA-256 together with random bytes
 * that live as long as this tab. So the same secret always gives the same key while the page is
 * open, but nobody can test guesses against a picture of a key.
 */
let salt: Uint8Array | undefined;
const saltOfThisTab = () => (salt ??= globalThis.crypto.getRandomValues(new Uint8Array(16)));

/** Uniform numbers from 0 to 1, as many as needed. */
export function numbersFrom(secret: string, count: number, own = saltOfThisTab()): number[] {
  const text = new TextEncoder().encode(secret);
  const seed = new Uint8Array(own.length + text.length);
  seed.set(own);
  seed.set(text, own.length);
  const root = sha256(seed);
  const numbers: number[] = [];
  const block = new Uint8Array(root.length + 4);
  block.set(root);
  for (let counter = 0; numbers.length < count; counter += 1) {
    new DataView(block.buffer).setUint32(root.length, counter);
    const words = new DataView(sha256(block).buffer);
    for (let at = 0; at < 32 && numbers.length < count; at += 2) numbers.push(words.getUint16(at) / 65536);
  }
  return numbers;
}

/** Bits that one of the 94 keys of a keyboard carries. A character worth that much is cut to the full depth. */
const FULL = Math.log2(94);

/**
 * Turns a uniform number into the depth of a cut from 0 (untouched) to 1. The more bits a character
 * is worth, the more different depths there are and the deeper they go: a password that is easy to
 * guess leaves the blank almost as it was.
 */
export function depthOf(number: number, bits: number): number {
  if (bits <= 0) return 0;
  const levels = Math.min(8, Math.max(2, Math.round(2 ** (bits / 2.2))));
  const reach = Math.min(1, 0.2 + (0.8 * bits) / FULL);
  return (reach * (1 + Math.floor(number * levels))) / levels;
}
