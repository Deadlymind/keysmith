/** Bytes as text, in the notations that keys and secrets are written in. */

export const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

export const hex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Regroups bytes into numbers of `size` bits. What is left at the end is filled up with zeros. */
function regroup(bytes: Uint8Array, size: number): number[] {
  const groups: number[] = [];
  let held = 0;
  let bits = 0;
  for (const byte of bytes) {
    held = (held << 8) | byte;
    bits += 8;
    while (bits >= size) {
      bits -= size;
      groups.push((held >> bits) & (2 ** size - 1));
    }
    held &= 2 ** bits - 1;
  }
  if (bits > 0) groups.push((held << (size - bits)) & (2 ** size - 1));
  return groups;
}

const padded = (text: string, to: number) => text.padEnd(Math.ceil(text.length / to) * to, "=");
const written = (bytes: Uint8Array, size: number, alphabet: string) =>
  regroup(bytes, size)
    .map((group) => alphabet[group])
    .join("");

/** RFC 4648, section 4. */
export const base64 = (bytes: Uint8Array): string => padded(written(bytes, 6, BASE64), 4);
/** RFC 4648, section 5: for addresses and file names, without padding. */
export const base64url = (bytes: Uint8Array): string => written(bytes, 6, BASE64).replaceAll("+", "-").replaceAll("/", "_");
/** RFC 4648, section 6. */
export const base32 = (bytes: Uint8Array): string => padded(written(bytes, 5, BASE32), 8);

/** Bech32 as in BIP 173, without its limit on the length. */
export function bech32(prefix: string, bytes: Uint8Array): string {
  const data = regroup(bytes, 5);
  const codes = Array.from(prefix, (sign) => sign.charCodeAt(0));
  let check = 1;
  for (const value of [...codes.map((code) => code >> 5), 0, ...codes.map((code) => code & 31), ...data, 0, 0, 0, 0, 0, 0]) {
    const top = check >>> 25;
    check = ((check & 0x1ffffff) << 5) ^ value;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((step, bit) => {
      if ((top >> bit) & 1) check ^= step;
    });
  }
  check ^= 1;
  const sum = Array.from({ length: 6 }, (_, at) => (check >>> (5 * (5 - at))) & 31);
  return `${prefix}1${[...data, ...sum].map((value) => BECH32[value]).join("")}`;
}

/** The checksum of ZIP and PNG files, as a number from 0 to 2^32 - 1. */
export function crc32(text: string): number {
  let check = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) {
    check ^= byte;
    for (let bit = 0; bit < 8; bit += 1) check = check & 1 ? (check >>> 1) ^ 0xedb88320 : check >>> 1;
  }
  return (check ^ 0xffffffff) >>> 0;
}

/** Six characters that tell whether a token was typed or copied in full. */
export function tokenChecksum(body: string): string {
  let rest = crc32(body);
  let text = "";
  for (let place = 0; place < 6; place += 1) {
    text = BASE62[rest % 62] + text;
    rest = Math.floor(rest / 62);
  }
  return text;
}
