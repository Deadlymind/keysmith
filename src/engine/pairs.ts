/**
 * Key pairs for servers, made by the browser's own cryptography (WebCrypto) and written down in the
 * formats of the tools that read them: OpenSSH, WireGuard and age.
 */
import { base64, bech32 } from "./encode";
import { sha256 } from "./sha256";

export type PairKind = "ssh" | "wireguard" | "age";

export interface PairPart {
  id: "public" | "private" | "shared";
  /** What stands in the file or is pasted somewhere. */
  text: string;
  /** Its usual name. */
  file: string;
}
export interface Pair {
  parts: PairPart[];
  /** SSH only: what `ssh-keygen -l` prints for the key. */
  fingerprint?: string;
}

/** The browser does not know the algorithm yet, or the page was opened without https. */
export class PairUnavailable extends Error {}

const ascii = (text: string) => new TextEncoder().encode(text);

function joined(...parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/* ------------------------------------------------------------------ OpenSSH */

const uint32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
};
/** A length and that many bytes: the "string" of the SSH protocol (RFC 4251). */
const field = (value: Uint8Array | string) => {
  const bytes = typeof value === "string" ? ascii(value) : value;
  return joined(uint32(bytes.length), bytes);
};
const lines = (text: string, width: number) => (text.match(new RegExp(`.{1,${width}}`, "g")) ?? []).join("\n");

/** One line at most, or the key file could be read as two keys. */
export const cleanComment = (comment: string): string => comment.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 80);

/** `check` is any random number. OpenSSH stores it twice to notice a wrong passphrase. */
export function sshFiles(seed: Uint8Array, publicKey: Uint8Array, comment: string, check: number): Pair {
  const type = "ssh-ed25519";
  const blob = joined(field(type), field(publicKey));
  const secret = joined(uint32(check), uint32(check), field(type), field(publicKey), field(joined(seed, publicKey)), field(comment));
  // Filled up with 1, 2, 3 … to whole blocks of eight.
  const filling = Uint8Array.from({ length: (8 - (secret.length % 8)) % 8 }, (_, at) => at + 1);
  const file = joined(ascii("openssh-key-v1\0"), field("none"), field("none"), field(""), uint32(1), field(blob), field(joined(secret, filling)));
  return {
    parts: [
      { id: "public", file: "id_ed25519.pub", text: `${type} ${base64(blob)}${comment ? ` ${comment}` : ""}\n` },
      { id: "private", file: "id_ed25519", text: `-----BEGIN OPENSSH PRIVATE KEY-----\n${lines(base64(file), 70)}\n-----END OPENSSH PRIVATE KEY-----\n` },
    ],
    fingerprint: `SHA256:${base64(sha256(blob)).replace(/=+$/, "")}`,
  };
}

/* -------------------------------------------------------- WireGuard and age */

/** The three bits that X25519 (RFC 7748) sets in every private key. `wg genkey` stores them that way. */
export function clamped(key: Uint8Array): Uint8Array {
  const bytes = key.slice();
  bytes[0] &= 248;
  bytes[31] = (bytes[31] & 127) | 64;
  return bytes;
}

export function wireguardFiles(privateKey: Uint8Array, publicKey: Uint8Array, shared: Uint8Array): Pair {
  return {
    parts: [
      { id: "public", file: "public.key", text: `${base64(publicKey)}\n` },
      { id: "private", file: "private.key", text: `${base64(clamped(privateKey))}\n` },
      { id: "shared", file: "preshared.key", text: `${base64(shared)}\n` },
    ],
  };
}

export function ageFiles(identity: Uint8Array, recipient: Uint8Array): Pair {
  const name = bech32("age", recipient);
  return {
    parts: [
      { id: "public", file: "recipient.txt", text: `${name}\n` },
      { id: "private", file: "key.txt", text: `# public key: ${name}\n${bech32("age-secret-key-", identity).toUpperCase()}\n` },
    ],
  };
}

/* ------------------------------------------------------------------- making */

/**
 * The private key inside a PKCS #8 file (RFC 8410): 32 bytes in a string in a string. A browser may
 * add more behind it, for example the public key, so the place is looked for and not counted from the end.
 */
export function privateKeyIn(file: Uint8Array): Uint8Array {
  const at = file.findIndex((_, index) => file[index] === 0x04 && file[index + 1] === 0x22 && file[index + 2] === 0x04 && file[index + 3] === 0x20);
  if (at < 0 || file.length < at + 36) throw new Error("no private key in the file");
  return file.slice(at + 4, at + 36);
}

async function rawPair(algorithm: "Ed25519" | "X25519"): Promise<{ privateKey: Uint8Array; publicKey: Uint8Array }> {
  const { subtle } = globalThis.crypto;
  if (!subtle) throw new PairUnavailable("WebCrypto needs https");
  try {
    const pair = (await subtle.generateKey({ name: algorithm }, true, algorithm === "Ed25519" ? ["sign", "verify"] : ["deriveBits"])) as CryptoKeyPair;
    const [file, raw] = await Promise.all([subtle.exportKey("pkcs8", pair.privateKey), subtle.exportKey("raw", pair.publicKey)]);
    return { privateKey: privateKeyIn(new Uint8Array(file)), publicKey: new Uint8Array(raw) };
  } catch (error) {
    throw new PairUnavailable(error instanceof Error ? error.message : String(error));
  }
}

export async function makePair(kind: PairKind, comment = ""): Promise<Pair> {
  const random = globalThis.crypto.getRandomValues(new Uint8Array(32));
  if (kind === "ssh") {
    const { privateKey, publicKey } = await rawPair("Ed25519");
    return sshFiles(privateKey, publicKey, cleanComment(comment), new DataView(random.buffer).getUint32(0));
  }
  const { privateKey, publicKey } = await rawPair("X25519");
  return kind === "age" ? ageFiles(privateKey, publicKey) : wireguardFiles(privateKey, publicKey, random);
}
