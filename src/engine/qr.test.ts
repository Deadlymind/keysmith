import { describe, expect, it } from "vitest";
import { correctionOf, type Grid, levels, qr, qrPath } from "./qr";

const picture = ({ size, cells }: Grid) => Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => (cells[y * size + x] ? "#" : ".")).join(""));

describe("QR", () => {
  it("computes the correction bytes of the example in the standard", () => {
    const data = Uint8Array.from([0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11]);
    expect([...correctionOf(data, 10)]).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it("draws the same squares as another encoder", () => {
    // HELLO WORLD at level Q with mask 6, as drawn by the npm package qrcode 1.5.
    expect(picture(qr("HELLO WORLD", "Q", { mask: 6, exact: true }))).toEqual([
      "#######....#..#######",
      "#.....#.##..#.#.....#",
      "#.###.#..#.##.#.###.#",
      "#.###.#.#####.#.###.#",
      "#.###.#.##.#..#.###.#",
      "#.....#..#..#.#.....#",
      "#######.#.#.#.#######",
      "........##.##........",
      ".#.####.##..###.##.#.",
      "#.####.#....####.###.",
      "..#.#.##...#..##.....",
      "#.##.#...#.##...##...",
      "##.########.###.#####",
      "........#...#..#.#...",
      "#######..##..##..####",
      "#.....#.#.#..#..#.###",
      "#.###.#.##.#..#...###",
      "#.###.#.#.###...#.#..",
      "#.###.#..#....#....##",
      "#.....#.###..###..##.",
      "#######..#.#.......#.",
    ]);
  });

  it("chooses the densest way of writing and the smallest size", () => {
    expect(qr("0".repeat(41), "L", { exact: true }).size).toBe(21);
    expect(qr("0".repeat(42), "L", { exact: true }).size).toBe(25);
    expect(qr("A".repeat(25), "L", { exact: true }).size).toBe(21);
    expect(qr("a".repeat(17), "L", { exact: true }).size).toBe(21);
    expect(qr("a".repeat(18), "L", { exact: true }).size).toBe(25);
  });

  it("raises the correction level when the size does not change", () => {
    const code = qr("a", "L");
    expect(code.size).toBe(21);
    expect(code.level).toBe("H");
  });

  it("fills the largest size and refuses one byte more", () => {
    expect(qr("x".repeat(2953), "L").size).toBe(177);
    expect(() => qr("x".repeat(2954), "L")).toThrow(RangeError);
  });

  it("draws exactly the black squares, with a margin of four", () => {
    for (const level of levels) {
      const code = qr("WIFI:T:WPA;S:Teapot;P:kettle\\;lid;;", level);
      const { side, path } = qrPath(code);
      expect(side).toBe(code.size + 8);
      const painted = new Uint8Array(code.cells.length);
      for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) for (let at = 0; at < Number(width); at += 1) painted[(Number(y) - 4) * code.size + Number(x) - 4 + at] += 1;
      expect([...painted]).toEqual([...code.cells]);
    }
  });
});
