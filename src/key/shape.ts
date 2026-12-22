/**
 * The outlines of the keys, as path data. All of them lie on their side: the bow (the part you hold)
 * on the left of x = 0, the blade on the right, y = 0 is the middle of the blade.
 */
export type Shape = "cylinder" | "lever" | "locker" | "wave" | "hex" | "dimple";

type Point = readonly [x: number, y: number];

const round = (value: number) => Math.round(value * 10) / 10;
const line = (points: readonly Point[]) => points.map(([x, y]) => `${round(x)} ${round(y)}`).join("L");
const circle = (x: number, y: number, r: number) => `M${round(x - r)} ${round(y)}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;

export interface Blade {
  shape: Shape;
  /** Depths from 0 to 1, from the shoulder to the tip. */
  upper: readonly number[];
  /** Cuts on the lower edge. An empty list leaves it straight. */
  lower: readonly number[];
  /** Distance between two cuts. */
  pitch: number;
  /** Half the height of the blade. */
  half: number;
  /** How deep 1 goes. */
  deepest: number;
  /** Where the blade ends without its tip. */
  length: number;
}

/** The edge from left to right as distances from the straight line, `[x, depth]`. */
function edgeOf(shape: Shape, cuts: readonly number[], pitch: number, deepest: number): Point[] {
  const points: Point[] = [];
  const middle = (index: number) => (index + 0.5) * pitch;
  if (shape === "locker") {
    // Square steps, one per digit.
    cuts.forEach((cut, index) => {
      const reach = pitch * 0.31;
      points.push([middle(index) - reach, 0], [middle(index) - reach, cut * deepest], [middle(index) + reach, cut * deepest], [middle(index) + reach, 0]);
    });
    return points;
  }
  if (shape === "lever") {
    // Five steps for every word, with a gap to the next one.
    for (let word = 0; word * 5 < cuts.length; word += 1) {
      const wide = pitch * 5 * 0.76;
      const start = word * pitch * 5 + pitch * 5 * 0.12;
      points.push([start, 0]);
      for (let step = 0; step < 5; step += 1) {
        // Steps stand out from the shaft, so a cut takes away from the full height.
        const height = -deepest * (1 - 0.7 * cuts[word * 5 + step]);
        points.push([start + (wide * step) / 5, height], [start + (wide * (step + 1)) / 5, height]);
      }
      points.push([start + wide, 0]);
    }
    return points;
  }
  // Cylinder and hexagon: a flat root, slopes on both sides, and whatever is left of the land between two cuts.
  const root = Math.min(6, pitch * 0.18);
  const slope = deepest / (pitch - 2 * root);
  cuts.forEach((cut, index) => {
    const depth = cut * deepest;
    const left = middle(index) - root;
    if (index === 0) points.push([Math.max(0, left - depth / slope), 0]);
    points.push([left, depth], [middle(index) + root, depth]);
    const right = middle(index) + root;
    if (index === cuts.length - 1) {
      points.push([right + depth / slope, 0]);
      return;
    }
    const next = cuts[index + 1] * deepest;
    const nextLeft = middle(index + 1) - root;
    const peak = (depth + next - slope * (nextLeft - right)) / 2;
    if (peak > 0) points.push([right + (depth - peak) / slope, peak]);
    else points.push([right + depth / slope, 0], [nextLeft - next / slope, 0]);
  });
  return points;
}

/** A smooth line through the depths, for the wave-cut key. */
function waveOf(cuts: readonly number[], pitch: number, deepest: number, from: number, sign: 1 | -1, forward: boolean): string {
  const stops: Point[] = [[0, 0], ...cuts.map((cut, index): Point => [(index + 0.5) * pitch, cut * deepest]), [cuts.length * pitch + pitch * 0.2, 0]];
  const path = forward ? stops : [...stops].reverse();
  return path
    .slice(1)
    .map(([x, depth], index) => {
      const [beforeX, before] = path[index];
      const half = (x - beforeX) / 2;
      return `C${round(beforeX + half)} ${round(from + sign * before)} ${round(x - half)} ${round(from + sign * depth)} ${round(x)} ${round(from + sign * depth)}`;
    })
    .join("");
}

/** How far the tip stands out behind the last cut. */
export const tipOf = (half: number) => half * 0.72;

export function bladePath({ shape, upper, lower, pitch, half, deepest, length }: Blade): string {
  const tip = length + tipOf(half);
  const twoSided = lower.length > 0;
  if (shape === "lever") {
    const top = edgeOf(shape, upper, pitch, deepest).map(([x, depth]): Point => [x, -half + depth]);
    const bottom = edgeOf(shape, lower, pitch, deepest).map(([x, depth]): Point => [x, half - depth]);
    const end = length + half * 0.9;
    return `M-6 ${-half}L${line(top)}L${line([[end, -half]])}A${half} ${half} 0 0 1 ${round(end)} ${half}L${bottom.length ? `${line([...bottom].reverse())}L` : ""}-6 ${half}Z`;
  }
  if (shape === "wave") {
    const end = upper.length * pitch + pitch * 0.2;
    const under = twoSided ? `L${round(end)} ${half}${waveOf(lower, pitch, deepest, half, -1, false)}` : `L0 ${half}`;
    return `M-6 ${-half}L0 ${-half}${waveOf(upper, pitch, deepest, -half, 1, true)}L${round(length)} ${-half}Q${round(tip)} ${-half} ${round(tip)} 0Q${round(tip)} ${half} ${round(length)} ${half}${under}L-6 ${half}Z`;
  }
  const top = edgeOf(shape, upper, pitch, deepest).map(([x, depth]): Point => [Math.min(x, length), -half + depth]);
  const bottom = edgeOf(shape, lower, pitch, deepest).map(([x, depth]): Point => [Math.min(x, length), half - depth]);
  const nose: Point[] =
    shape === "locker" || shape === "dimple"
      ? [
          [tip - half * 0.3, -half],
          [tip, -half * 0.7],
          [tip, half * 0.7],
          [tip - half * 0.3, half],
        ]
      : twoSided
        ? [
            [length, -half],
            [tip, -half * 0.18],
            [tip, half * 0.18],
            [length, half],
          ]
        : [
            [length, -half],
            [tip, half * 0.2],
            [tip, half * 0.72],
            [tip - half * 0.28, half],
          ];
  return `M${line([[-6, -half], ...top, ...nose, ...[...bottom].reverse(), [-6, half]])}Z`;
}

/** The middle and the three leaves of the clover on a lever key. */
function cloverOf(r: number): { middle: number; lobe: number; lobes: Point[] } {
  const middle = -r * 1.2;
  const lobe = round(r * 0.42);
  return {
    middle,
    lobe,
    lobes: [
      [middle, -r + lobe],
      [middle, r - lobe],
      [middle - r + lobe, 0],
    ],
  };
}

/** The bow with its hole. `size` is the height it may take. */
export function bowPath(shape: Shape, size: number, half: number): string {
  const r = size / 2;
  // The stop that keeps the key from going in too far.
  const collar = (width: number, height: number, at = 0) => `M${round(at - width)} ${round(-height)}h${width}v${round(2 * height)}h${-width}Z`;
  switch (shape) {
    case "lever": {
      // A clover with a plate in the middle, and turned collars on the shaft.
      const { lobes, lobe, middle } = cloverOf(r);
      return [
        `M${round(-r * 0.8)} ${-half}h${round(r * 0.8)}v${2 * half}h${round(-r * 0.8)}Z`,
        collar(r * 0.13, half * 1.8, -r * 0.04),
        collar(r * 0.09, half * 1.5, -r * 0.27),
        circle(middle, 0, round(r * 0.62)),
        ...lobes.map(([x, y]) => circle(x, y, lobe)),
      ].join("");
    }
    case "locker":
      return `${collar(r * 0.14, half * 1.16)}M${round(-r * 0.14)} ${round(-half)}V${round(half)}L${round(-r * 0.5)} ${round(r * 0.78)}H${round(-r * 1.9)}A${round(r * 0.3)} ${round(r * 0.3)} 0 0 1 ${round(-r * 2.2)} ${round(r * 0.48)}V${round(-r * 0.48)}A${round(r * 0.3)} ${round(r * 0.3)} 0 0 1 ${round(-r * 1.9)} ${round(-r * 0.78)}H${round(-r * 0.5)}Z`;
    case "wave":
      return `${collar(r * 0.12, half * 1.12)}M${round(-r * 0.12)} ${round(-half)}V${round(half)}L${round(-r * 0.4)} ${round(r * 0.9)}H${round(-r * 1.5)}A${round(r * 0.7)} ${round(r * 0.7)} 0 0 1 ${round(-r * 2.2)} ${round(r * 0.2)}V${round(-r * 0.2)}A${round(r * 0.7)} ${round(r * 0.7)} 0 0 1 ${round(-r * 1.5)} ${round(-r * 0.9)}H${round(-r * 0.4)}Z`;
    case "hex": {
      const wide = r * 1.0;
      const middle = -r * 1.18;
      const points: Point[] = [
        [middle - wide, 0],
        [middle - wide / 2, -r * 0.94],
        [middle + wide / 2, -r * 0.94],
        [middle + wide, 0],
        [middle + wide / 2, r * 0.94],
        [middle - wide / 2, r * 0.94],
      ];
      return `${collar(r * 0.14, half * 1.16)}M${round(-r * 0.4)} ${-half}H0V${half}H${round(-r * 0.4)}ZM${line(points)}Z`;
    }
    case "dimple":
      return `${collar(r * 0.12, half * 1.14)}M${round(-r * 0.12)} ${round(-half)}V${round(half)}L${round(-r * 0.34)} ${round(r * 0.8)}H${round(-r * 1.95)}L${round(-r * 2.2)} ${round(r * 0.55)}V${round(-r * 0.55)}L${round(-r * 1.95)} ${round(-r * 0.8)}H${round(-r * 0.34)}Z`;
    default:
      return `${collar(r * 0.14, half * 1.16)}M${round(-r * 0.4)} ${-half}H0V${half}H${round(-r * 0.4)}Z${circle(-r * 1.16, 0, r)}`;
  }
}

/**
 * The holes in the bow, drawn in the colour of what lies below. On a phone part of the bow is
 * outside the screen: `inwards` moves the hole towards the blade, by a share of the radius.
 */
export function holesOf(shape: Shape, size: number, inwards = 0): string {
  const r = size / 2;
  const slot = (x: number, height: number, width: number) => `M${round(x)} ${round(-height)}a${width} ${width} 0 0 1 ${2 * width} 0v${round(2 * height)}a${width} ${width} 0 0 1 ${-2 * width} 0Z`;
  switch (shape) {
    case "lever": {
      const { lobes, lobe } = cloverOf(r);
      return lobes.map(([x, y]) => circle(x, y, round(lobe * 0.5))).join("");
    }
    case "hex":
      return circle(-r * (1.86 - inwards), 0, round(r * 0.13));
    case "cylinder":
      return circle(-r * (1.9 - inwards), 0, round(r * 0.13));
    default:
      return slot(-r * (2 - inwards), r * 0.26, round(r * 0.09));
  }
}

/** Where the number of bits is stamped, and how much room there is for it. */
export function stampOf(shape: Shape, size: number): { x: number; width: number } {
  const r = size / 2;
  switch (shape) {
    case "lever":
      return { x: cloverOf(r).middle, width: r * 0.95 };
    case "hex":
      return { x: -r * 1.1, width: r * 1.05 };
    case "cylinder":
      return { x: -r * 1.1, width: r * 1.2 };
    default:
      return { x: -r * 1.08, width: r * 1.3 };
  }
}

export interface Dimple {
  x: number;
  y: number;
  r: number;
}

/** One dimple per byte, in rows along the blade. */
export function dimplesOf(depths: readonly number[], length: number, half: number): Dimple[] {
  const rows = depths.length <= 16 ? 2 : depths.length <= 48 ? 3 : 4;
  const columns = Math.ceil(depths.length / rows);
  const stepX = length / columns;
  const stepY = (half * 1.62) / rows;
  const largest = Math.min(stepX, stepY) * 0.42;
  return depths.map((depth, index) => {
    const row = index % rows;
    const column = Math.floor(index / rows);
    return { x: round((column + 0.5) * stepX), y: round((row - (rows - 1) / 2) * stepY), r: round(largest * (0.34 + 0.66 * depth)) };
  });
}
