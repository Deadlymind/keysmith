import { parseEnv } from "node:util";
import { describe, expect, it } from "vitest";
import { tokenChecksum } from "./encode";
import { textOf } from "./plan";
import { ready, sample } from "./plan.testing";
import { cryptoRng } from "./random";
import { cleanPrefix, ENCODINGS, ENV_KINDS, newEnvName, planBytes, planEnv, planToken, planUuid, widthOf } from "./secrets";

describe("random bytes", () => {
  it("has the length and the characters of its notation", () => {
    const shapes = { hex: /^[0-9a-f]+$/, base64: /^[A-Za-z0-9+/]+=*$/, base64url: /^[A-Za-z0-9_-]+$/, base32: /^[A-Z2-7]+=*$/ };
    for (const encoding of ENCODINGS) {
      for (const bytes of [8, 20, 32, 33, 64]) {
        const plan = planBytes({ bytes, encoding });
        expect(plan.bits).toBe(bytes * 8);
        const [text] = sample(plan, 1);
        expect(text).toMatch(shapes[encoding]);
        expect(text).toHaveLength(widthOf(bytes, encoding));
        if (encoding === "hex" || encoding === "base64") expect(Buffer.from(text, encoding)).toHaveLength(bytes);
      }
    }
  });
});

describe("tokens", () => {
  it("has a prefix, a body and a checksum that fits", () => {
    for (const token of sample(planToken({ prefix: "acme_live", length: 30, checksum: true }), 50)) {
      expect(token).toMatch(/^acme_live_[0-9A-Za-z]{36}$/);
      const body = token.slice("acme_live_".length);
      expect(tokenChecksum(body.slice(0, 30))).toBe(body.slice(30));
    }
    expect(sample(planToken({ prefix: "", length: 24, checksum: false }), 1)[0]).toMatch(/^[0-9A-Za-z]{24}$/);
  });

  it("counts the random part only", () => {
    expect(planToken({ prefix: "acme", length: 30, checksum: true }).bits).toBeCloseTo(30 * Math.log2(62), 9);
  });

  it("keeps the prefix in one piece for a double click", () => {
    expect(cleanPrefix("  my app-live! ")).toBe("my_app_live");
    expect(cleanPrefix("___")).toBe("");
  });
});

describe("UUIDs", () => {
  it("follows RFC 9562", () => {
    for (const id of sample(planUuid(4), 200)) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(planUuid(4).bits).toBe(122);
  });

  it("starts version 7 with the time, like the example of the RFC", () => {
    // 2022-02-22, 14:22:22 in New York.
    const id = planUuid(7, () => 1645557742000).generate(cryptoRng);
    expect(id).toMatch(/^017f22e2-79b0-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    let time = 1_700_000_000_000;
    const ids = Array.from({ length: 40 }, () => planUuid(7, () => (time += 1)).generate(cryptoRng));
    expect([...ids].sort()).toEqual(ids);
  });
});

describe(".env files", () => {
  it("names a new line like no other", () => {
    const named = (...names: string[]) => names.map((name) => ({ name, kind: "hex" as const }));
    expect(newEnvName(named("A", "B", "C"))).toBe("SECRET_4");
    // SECRET_4 was removed, SECRET_5 is still there.
    expect(newEnvName(named("A", "B", "C", "SECRET_5"))).toBe("SECRET_6");
    expect(newEnvName(named("SECRET_2", "SECRET_3"))).toBe("SECRET_4");
  });

  const lines = ENV_KINDS.map((kind, index) => ({ name: `SECRET_${index}`, kind }));

  it("is read back by Node exactly as written", () => {
    const pieces = ready(planEnv(lines)).make(cryptoRng);
    const values = parseEnv(textOf(pieces));
    expect(Object.keys(values)).toEqual(lines.map((line) => line.name));
    expect(Object.values(values)).toEqual(pieces.filter((piece) => piece.kind === "free").map((piece) => piece.text));
  });

  it("needs no quotes anywhere", () => {
    for (const value of Object.values(parseEnv(sample(planEnv(lines), 1)[0]))) expect(value).toMatch(/^[A-Za-z0-9_-]{24,}$/);
  });

  it("is as strong as the weakest line", () => {
    expect(ready(planEnv([lines[0]])).bits).toBe(256);
    expect(ready(planEnv([lines[0], { name: "ID", kind: "uuid" }])).bits).toBe(122);
  });

  it("refuses names that no shell accepts", () => {
    for (const name of ["", "1ST", "MY-KEY", "ä"]) expect(planEnv([{ name, kind: "hex" }]).ok).toBe(false);
    expect(planEnv([]).ok).toBe(false);
    expect(planEnv([lines[0], lines[0]]).ok).toBe(false);
  });
});
