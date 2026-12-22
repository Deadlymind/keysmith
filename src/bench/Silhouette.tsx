import { bladePath, bowPath, holesOf, type Shape } from "@/key/shape";

const SIZE = 96;
const LENGTH = 118;
/** Fixed teeth: these keys stand for a kind of key, not for a secret. */
const TEETH = [0.75, 0.3, 1, 0.55, 0.85, 0.2, 0.6, 0.9, 0.35, 0.7];
const FRAME = "-52 -112 104 256";

/** A small key hanging from its hook. */
export function Silhouette({ shape }: { shape: Shape }) {
  const words = shape === "lever";
  const plain = shape === "dimple";
  const cuts = TEETH.slice(0, words ? 10 : shape === "locker" ? 4 : 6);
  const half = words ? 9 : 24;
  const d =
    bowPath(shape, SIZE, half) +
    bladePath({
      shape,
      upper: plain ? [] : cuts,
      lower: [],
      pitch: LENGTH / cuts.length,
      half,
      deepest: words ? 30 : half * 1.1,
      length: LENGTH,
    });
  return (
    <svg viewBox={FRAME} className="silhouette" aria-hidden="true">
      <g transform="rotate(90)">
        <path d={d} className="silhouette-key" />
        <path d={holesOf(shape, SIZE)} className="silhouette-hole" />
        {plain
          ? [0.18, 0.42, 0.66, 0.9].flatMap((at, column) =>
              [-10, 10].map((y) => <circle key={`${at}${y}`} cx={LENGTH * at} cy={y} r={column % 2 === (y > 0 ? 0 : 1) ? 6.5 : 4.5} className="silhouette-hole" />),
            )
          : null}
      </g>
    </svg>
  );
}

/** The magnifying glass on the last hook, for keys that somebody brought along. */
export function Loupe() {
  return (
    <svg viewBox={FRAME} className="silhouette" aria-hidden="true">
      <path d="M-11 -86a11 11 0 0 1 22 0V24H-11Z" className="silhouette-key" />
      <circle cy="-85" r="5" className="silhouette-hole" />
      <circle cy="66" r="44" className="silhouette-key" />
      <circle cy="66" r="31" className="silhouette-hole" />
    </svg>
  );
}
