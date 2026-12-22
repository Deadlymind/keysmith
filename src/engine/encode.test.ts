import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { base32, base64, base64url, bech32, crc32, hex, tokenChecksum } from "./encode";
import { sha256 } from "./sha256";

const ascii = (text: string) => new TextEncoder().encode(text);

describe("notations", () => {
  it("writes base 64 and base 32 as in the examples of RFC 4648", () => {
    const words = ["", "f", "fo", "foo", "foob", "fooba", "foobar"].map(ascii);
    expect(words.map(base64)).toEqual(["", "Zg==", "Zm8=", "Zm9v", "Zm9vYg==", "Zm9vYmE=", "Zm9vYmFy"]);
    expect(words.map(base32)).toEqual(["", "MY======", "MZXQ====", "MZXW6===", "MZXW6YQ=", "MZXW6YTB", "MZXW6YTBOI======"]);
  });

  it("agrees with Node for random bytes of any length", () => {
    for (let length = 0; length < 70; length += 1) {
      const bytes = randomBytes(length);
      expect(hex(bytes)).toBe(bytes.toString("hex"));
      expect(base64(bytes)).toBe(bytes.toString("base64"));
      expect(base64url(bytes)).toBe(bytes.toString("base64url"));
    }
  });

  it("writes Bech32 as in BIP 173", () => {
    // The valid strings of the document that carry data in whole bytes or none at all.
    expect(bech32("a", new Uint8Array())).toBe("a12uel5l");
    expect(bech32("an83characterlonghumanreadablepartthatcontainsthenumber1andtheexcludedcharactersbio", new Uint8Array())).toBe(
      "an83characterlonghumanreadablepartthatcontainsthenumber1andtheexcludedcharactersbio1tt5tgs",
    );
  });

  it("adds the checksum that well-known tokens end with", () => {
    expect(crc32("123456789")).toBe(0xcbf43926);
    // A published example of GitHub's format, without its prefix.
    expect(tokenChecksum("zQWBuTSOoRi4A9spHcVY5ncnsDkxkJ")).toBe("0mLq17");
  });
});

describe("SHA-256", () => {
  it("matches the examples of FIPS 180", () => {
    expect(hex(sha256(ascii("")))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(hex(sha256(ascii("abc")))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hex(sha256(ascii("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")))).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  });

  it("agrees with Node around the block boundaries", () => {
    for (const length of [1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 127, 128, 1000]) {
      const bytes = randomBytes(length);
      expect(hex(sha256(bytes))).toBe(createHash("sha256").update(bytes).digest("hex"));
    }
  });
});
