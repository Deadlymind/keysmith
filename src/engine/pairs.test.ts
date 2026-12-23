import { execFileSync } from "node:child_process";
import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { bech32 } from "./encode";
import { ageFiles, clamped, cleanComment, makePair, privateKeyIn, sshFiles, wireguardFiles } from "./pairs";

const bytes = (text: string) => new Uint8Array(Buffer.from(text, "hex"));
/** The public key that Node derives from a private one. */
function publicOf(privateKey: Uint8Array, curve: "Ed25519" | "X25519"): Uint8Array {
  const start = curve === "Ed25519" ? "302e020100300506032b657004220420" : "302e020100300506032b656e04220420";
  const key: KeyObject = createPrivateKey({ key: Buffer.concat([Buffer.from(start, "hex"), privateKey]), format: "der", type: "pkcs8" });
  return new Uint8Array(createPublicKey(key).export({ format: "der", type: "spki" }).subarray(-32));
}

describe("SSH keys", () => {
  // The first test vector of RFC 8032.
  const seed = bytes("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60");
  const publicKey = bytes("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a");

  it("writes the public line and the file of OpenSSH", () => {
    const { parts, fingerprint } = sshFiles(seed, publicKey, "bench", 0x01020304);
    expect(parts[0].text).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]{43} bench\n$/);
    expect(fingerprint).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);
    const file = Buffer.from(parts[1].text.split("\n").slice(1, -2).join(""), "base64");
    expect(file.subarray(0, 15).toString()).toBe("openssh-key-v1\0");
    expect(file.includes(Buffer.concat([seed, publicKey]))).toBe(true);
    // The secret part is filled up to whole blocks of eight.
    const start = 15 + 8 + 8 + 4 + 4 + 4 + 51;
    expect(file.readUInt32BE(start)).toBe(file.length - start - 4);
    expect((file.length - start - 4) % 8).toBe(0);
  });

  it("is accepted by ssh-keygen", async (context) => {
    const folder = mkdtempSync(path.join(tmpdir(), "keysmith-"));
    try {
      const { parts, fingerprint } = await makePair("ssh", "Aunt Hilda’s laptop");
      const file = path.join(folder, "id_ed25519");
      writeFileSync(file, parts[1].text, { mode: 0o600 });
      writeFileSync(`${file}.pub`, parts[0].text);
      let derived: string;
      try {
        derived = execFileSync("ssh-keygen", ["-y", "-f", file], { encoding: "utf8" });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return context.skip();
        throw error;
      }
      expect(derived).toBe(parts[0].text);
      expect(execFileSync("ssh-keygen", ["-l", "-f", `${file}.pub`], { encoding: "utf8" })).toContain(String(fingerprint));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("finds the private key also where the browser writes the public one behind it", () => {
    // The second example of RFC 8410 (10.3): its last 32 bytes are the public key.
    const file = new Uint8Array(Buffer.from("MHICAQEwBQYDK2VwBCIEINTuctv5E1hK1bbY8fdp+K06/nwoy/HU++CXqI9EdVhCoB8wHQYKKoZIhvcNAQkJFDEPDA1DdXJkbGUgQ2hhaXJzgSEAGb9ECWmEzf6FQbrBZ9w7lshQhqowtrbLDFw4rXAxZuE=", "base64"));
    const key = privateKeyIn(file);
    expect(Buffer.from(key).toString("hex")).toBe("d4ee72dbf913584ad5b6d8f1f769f8ad3afe7c28cbf1d4fbe097a88f44755842");
    expect(publicOf(key, "Ed25519")).toEqual(file.slice(-32));
    expect(() => privateKeyIn(new Uint8Array(60))).toThrow();
  });

  it("keeps the comment on one line", () => {
    expect(cleanComment("a\nssh-ed25519 b")).toBe("a ssh-ed25519 b");
  });
});

describe("WireGuard keys", () => {
  it("matches the test vector of RFC 7748", () => {
    const alice = bytes("77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a");
    const known = bytes("8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a");
    expect(publicOf(alice, "X25519")).toEqual(known);
    const { parts } = wireguardFiles(alice, known, new Uint8Array(32));
    expect(parts.find((part) => part.id === "public")?.text).toBe("hSDwCYkwp1R0i33ctD73Wg2/Og0mOBr066SpjqqbTmo=\n");
  });

  it("stores the private key as wg genkey does, without changing the public one", async () => {
    const { parts } = await makePair("wireguard");
    const [publicKey, privateKey, shared] = parts.map((part) => new Uint8Array(Buffer.from(part.text, "base64")));
    expect(privateKey[0] & 7).toBe(0);
    expect(privateKey[31] & 0xc0).toBe(0x40);
    expect(clamped(privateKey)).toEqual(privateKey);
    expect(publicOf(privateKey, "X25519")).toEqual(publicKey);
    expect(shared).toHaveLength(32);
  });
});

describe("age keys", () => {
  it("matches the example of the age specification", () => {
    const identity = new Uint8Array(32).fill(0x42);
    const { parts } = ageFiles(identity, publicOf(identity, "X25519"));
    const recipient = "age1zvkyg2lqzraa2lnjvqej32nkuu0ues2s82hzrye869xeexvn73equnujwj";
    expect(parts[0].text).toBe(`${recipient}\n`);
    // Put together here, so that no scanner takes the published example for a leaked key.
    expect(parts[1].text).toBe(`# public key: ${recipient}\nAGE-SECRET-KEY-1${"GFPYYSJZ".repeat(6)}GFPQ4EGAEX\n`);
    expect(bech32("age-secret-key-", identity).toUpperCase()).toHaveLength(74);
  });

  it("makes a recipient that belongs to the identity", async () => {
    const [recipient, file] = (await makePair("age")).parts;
    expect(recipient.text).toMatch(/^age1[02-9ac-hj-np-z]{58}\n$/);
    expect(file.text).toContain(`# public key: ${recipient.text}`);
    expect(file.text).toMatch(/\nAGE-SECRET-KEY-1[02-9AC-HJ-NP-Z]{58}\n$/);
  });
});
