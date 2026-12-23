import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzePassword } from "./analyze";
import { effWords } from "./eff-wordlist";
import { createRng } from "./random";
import { DEFAULT_SETTINGS, planFor, type Settings } from "./settings";
import { rateBits } from "./strength";

const YEAR = 2026;
const bits = (password: string) => analyzePassword(password, YEAR).bits;
const kinds = (password: string) => analyzePassword(password, YEAR).segments.map((s) => s.kind);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("password checker", () => {
  it("handles an empty password", () => {
    expect(analyzePassword("", YEAR)).toMatchObject({ length: 0, bits: 0, segments: [] });
  });

  it("rates very common passwords as worthless", () => {
    for (const password of ["password", "123456", "qwerty", "iloveyou", "letmein", "Password", "PASSWORD"]) {
      const result = analyzePassword(password, YEAR);
      expect(result.bits).toBeLessThan(12);
      expect(result.warnings.join(" ")).toMatch(/most common passwords/);
    }
  });

  it("sees through capitals and look-alike substitutions", () => {
    expect(bits("P@ssw0rd")).toBeLessThan(15);
    expect(bits("dr4g0n")).toBeLessThan(15);
    expect(bits("drowssap")).toBeLessThan(15);
    expect(kinds("S3cr3t")).toEqual(["dictionary"]);
  });

  it("says what it has found in one sentence", () => {
    const note = (password: string) => analyzePassword(password, YEAR).segments[0].note;
    expect(note("password")).toBe("a very common password");
    expect(note("Drowssap")).toBe("a very common password, reversed, capitalised");
    expect(note("Dr4g0n")).toBe("a very common password, with letters swapped for look-alikes, capitalised");
  });

  it("recognises sequences, keyboard runs and repeats", () => {
    expect(kinds("abcdefgh")).toEqual(["sequence"]);
    expect(kinds("98765")).toEqual(["sequence"]);
    expect(kinds("poiuytrewq")).toContain("dictionary");
    expect(kinds("lkjhgfds")).toEqual(["keyboard"]);
    expect(kinds("aaaaaaaa")).toEqual(["repeat"]);
    expect(kinds("xyzqxyzqxyzq")).toEqual(["repeat"]);
    for (const password of ["abcdefgh", "lkjhgfds", "aaaaaaaa", "xkxkxkxkxkxk"]) expect(bits(password)).toBeLessThan(20);
  });

  it("knows the keys below each other, also with shift", () => {
    expect(kinds("3edc4rfv")).toEqual(["keyboard", "keyboard"]);
    expect(kinds("!QAZ2wsx")).toEqual(["dictionary"]);
    expect(kinds("1qaz2wsx#EDC$RFV")).toEqual(["dictionary", "keyboard", "keyboard"]);
    for (const password of ["3edc4rfv", "!QAZ2wsx", "mju76yhn"]) expect(bits(password)).toBeLessThan(25);
  });

  it("knows common passwords of other countries", () => {
    for (const password of ["Passwort123", "ichliebedich", "Sommer2025!", "MotDePasse1", "contraseña", "München1860", "wachtwoord1", "senha2024", "пароль", "Привет123"]) expect(bits(password), password).toBeLessThan(30);
    expect(kinds("Frühling")).toEqual(["dictionary"]);
  });

  it("is not impressed by famous examples", () => {
    expect(bits("Tr0ub4dor&3")).toBeLessThan(30);
    expect(bits("correcthorsebatterystaple")).toBeLessThan(12);
  });

  it("does not take a decorated word or name for a good password", () => {
    // A guesser needs about 11 bits for the word, one for the capital and a handful for the end.
    const words = ["Volkswagen1!", "Schneider85!", "Lufthansa747!", "Pikachu25!", "Hannover96!", "Müller1!", "Einhorn123!", "Gandalf1!", "Hogwarts7!", "Johnson1!", "fluffykins99", "Marseille13!", "Kowalski77", "Олександр1", "Barcelona10!", "Metallica81!"];
    for (const password of words) expect(bits(password), password).toBeLessThan(30);
    // Several words, or one that is on no list: still nothing for an important account.
    for (const password of ["MyDogRex2015!", "ILoveMyCat!", "Kevin&Laura2018", "TigerEntenClub#9", "Kaffeemaschine22!", "Der frühe Vogel"]) expect(rateBits(bits(password)).level, password).toBeLessThanOrEqual(2);
  });

  it("does not take a word that is on none of its lists for random letters", () => {
    // Somebody with a dictionary of four million words needs 22 bits for each of these.
    const words = "Zwetschgenknödel Fernsehturm Kühlschrank Erdbeermarmelade Schraubenzieher Zahnbürste Chrysanthemum Wheelbarrow Marshmallow Pamplemousse Quincaillerie Murciélago Sacapuntas Pipistrello Aspirapolvere Szczoteczka Przepraszam Paddenstoel".split(" ");
    for (const word of words) expect(bits(`${word}1!`), word).toBeLessThan(50);
  });

  it("knows a famous phrase with and without spaces and capitals", () => {
    for (const phrase of ["correcthorsebatterystaple", "correct horse battery staple", "Correct-Horse-Battery-Staple", "ToBeOrNotToBe", "to be or not to be", "MayTheForceBeWithYou!", "p.a.s.s.w.o.r.d"]) expect(bits(phrase), phrase).toBeLessThan(16);
    expect(analyzePassword("correct horse battery staple", YEAR).segments).toHaveLength(1);
  });

  it("tells a common password from a changed one", () => {
    expect(analyzePassword("password", YEAR).warnings[0]).toMatch(/right at the start/);
    expect(analyzePassword("P@ssw0rd", YEAR).warnings[0]).toMatch(/small changes/);
  });

  it("says when a part only reads like a word", () => {
    const { segments, warnings } = analyzePassword("Schornfeger", YEAR);
    expect(segments.map((one) => one.kind)).toContain("wordlike");
    expect(warnings.join(" ")).toMatch(/reads like a word or a name/);
  });

  it("counts foreign letters by their own alphabet", () => {
    // Ten letters nobody would put together, in small letters: 33 to choose from in Russian, 26 in Latin.
    expect(bits("щвжгкптчцш")).toBeCloseTo(10 * Math.log2(33), 6);
    // A capital in the middle doubles the choice for each letter. At the front it is a habit and tells less.
    expect(bits("щвжГкПтчцш")).toBeCloseTo(10 * Math.log2(66), 6);
    expect(bits("Щвжгкптчцш")).toBeLessThan(10 * Math.log2(66));
    expect(bits("Щвжгкптчцш")).toBeGreaterThan(10 * Math.log2(33));
    // One accent makes its own letter a little harder, not all the others.
    expect(bits("kqzvhwpxjḿ")).toBeCloseTo(10 * Math.log2(26) + 2, 6);
    expect(bits("kqzvhwpxjm€")).toBeLessThan(10 * Math.log2(26) + 8);
  });

  it("recognises years and dates", () => {
    expect(kinds("1987")).toEqual(["year"]);
    expect(kinds("14/02/1990")).toEqual(["date"]);
    expect(kinds("1990-02-14")).toEqual(["date"]);
    expect(kinds("14021990")).toEqual(["date"]);
    expect(kinds("140290")).toEqual(["date"]);
    expect(bits("14021990")).toBeLessThan(16);
    expect(analyzePassword("emma2015", YEAR).warnings.join(" ")).toMatch(/Dates and years/);
  });

  it("splits a password into its parts", () => {
    const result = analyzePassword("monkey1987!", YEAR);
    expect(result.segments.map((s) => [s.text, s.kind])).toEqual([
      ["monkey", "dictionary"],
      ["1987", "year"],
      ["!", "random"],
    ]);
    expect(result.bits).toBeLessThan(25);
    expect(result.segments.map((s) => s.text).join("")).toBe("monkey1987!");
  });

  it("gives random passwords close to their true entropy", () => {
    const random = "x7#Kp2!vQ9$mZ4&tLw8@";
    expect(bits(random)).toBeGreaterThan(110);
    expect(bits(random)).toBeLessThanOrEqual(20 * Math.log2(94) + 0.001);
    expect(bits("kqzvhwpxjm")).toBeCloseTo(10 * Math.log2(26), 6);
    expect(bits("xK9#mQ2$vL7@")).toBeCloseTo(12 * Math.log2(94), 6);
  });

  it("knows the alphabets and shapes of keys", () => {
    expect(bits("9f86d1c4a5e7b03d")).toBeCloseTo(16 * 4, 6);
    expect(bits("3b1f8c52-9d04-4e67-a1b2-c93f5e7d0a48")).toBe(122);
    // Version 7 begins with the time, which is no secret: 128 bits without 48 for the time and 6 for version and kind.
    expect(bits("01a2a03f-32c5-71ca-9fd6-45d13876e808")).toBe(74);
    // Hyphens between blocks of one length say nothing: 16 letters and digits of 62.
    expect(bits("trbQ-9xLm-2pKv-7wHn")).toBeCloseTo(16 * Math.log2(62) + 4, 6);
  });

  describe("agrees with the generator, which counts", () => {
    /** Always the same row of random numbers, so that a failure can be repeated. */
    const seeded = () => {
      let state = 20261223;
      return createRng((buffer) => {
        for (let at = 0; at < buffer.length; at += 1) {
          state ^= state << 13;
          state ^= state >>> 17;
          state ^= state << 5;
          buffer[at] = state >>> 0;
        }
      });
    };
    const set = (patch: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...patch });
    const { password, passphrase, secret } = DEFAULT_SETTINGS;
    const cases: [string, Settings, above: number][] = [
      ["8 characters", set({ password: { ...password, length: 8 } }), 3],
      ["12 characters", set({ password: { ...password, length: 12 } }), 3],
      ["20 characters", set({ password: { ...password, length: 20 } }), 4],
      ["16 letters and digits", set({ password: { ...password, length: 16, symbols: false } }), 3],
      ["four words", set({ mode: "passphrase", passphrase: { ...passphrase, words: 4 } }), 5],
      ["six words", set({ mode: "passphrase" }), 7],
      ["a pronounceable one", set({ mode: "pronounceable" }), 6],
      ["a pronounceable one of 9 letters", set({ mode: "pronounceable", pronounceable: { length: 9, capitalisation: "lower", addDigits: false, addSymbol: false } }), 3],
      ["a pattern", set({ mode: "pattern" }), 13],
      ["a licence key", set({ mode: "pattern", pattern: { mask: "AAAA-9999-aaaa-99" } }), 12],
      ["16 bytes", set({ mode: "secret", secret: { ...secret, kind: "bytes", bytes: { bytes: 16, encoding: "hex" } } }), 1],
      ["a UUID", set({ mode: "secret", secret: { ...secret, kind: "uuid" } }), 0.1],
    ];
    it.each(cases)("%s", (_, settings, above) => {
      const plan = planFor(settings);
      if (!plan?.ok) throw new Error("these settings make nothing");
      const rng = seeded();
      const found = Array.from({ length: 60 }, () => bits(plan.generate(rng))).sort((a, b) => a - b);
      // Never far above what it is, and in the middle not far below either. Chance makes a word now and then.
      expect(found[found.length - 1]).toBeLessThanOrEqual(plan.bits + above);
      expect(found[30]).toBeGreaterThan(plan.bits * 0.88);
    });
  });

  it("estimates a random-word passphrase near words times 12.9 bits", () => {
    const words = effWords();
    const phrase = [words[100], words[2500], words[5000], words[7000], words[7700]].join("-");
    const result = analyzePassword(phrase, YEAR);
    expect(result.segments.filter((s) => s.kind === "dictionary").length).toBeGreaterThanOrEqual(5);
    expect(result.bits).toBeGreaterThan(5 * 12);
    expect(result.bits).toBeLessThan(5 * Math.log2(7776) + 12);
  });

  it("grows when random characters are added", () => {
    expect(bits("hvq")).toBeLessThan(bits("hvqzkp"));
    expect(bits("hvqzkp")).toBeLessThan(bits("hvqzkpw9T#"));
  });

  it("stays fast on long and repetitive input", () => {
    const started = performance.now();
    analyzePassword("a".repeat(256), YEAR);
    analyzePassword("ab1!".repeat(64), YEAR);
    analyzePassword("correcthorsebatterystaple".repeat(10), YEAR);
    expect(performance.now() - started).toBeLessThan(1500);
  });

  it("handles characters outside ASCII", () => {
    const result = analyzePassword("pässwörd🔑", YEAR);
    expect(result.length).toBe(9);
    expect(result.classes.other).toBe(true);
    expect(result.bits).toBeGreaterThan(0);
  });

  it("keeps the password to itself: no network, no storage, no logging", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const storage = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("sessionStorage", storage);
    const consoleSpies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    analyzePassword("hunter2-Tr0ub4dor&3-1999", YEAR);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.getItem).not.toHaveBeenCalled();
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
