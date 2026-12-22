import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzePassword } from "./analyze";
import { effWords } from "./eff-wordlist";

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
