import Link from "next/link";
import { bladePath, bowPath, holesOf } from "@/key/shape";
import { LanguageMenu } from "./language";
import "./reading.css";

export const metadata = {
  title: { absolute: "Page not found · Keysmith" },
  robots: { index: false },
};

const cuts = [0.9, 0.35, 0.7, 0.2, 1, 0.5];
const key = bowPath("cylinder", 150, 38) + bladePath({ shape: "cylinder", upper: cuts, lower: [], pitch: 44, half: 38, deepest: 46, length: 264 });

export default function NotFound() {
  return (
    <div className="wide page lost">
      <h1>This key does not fit</h1>
      <svg viewBox="0 0 620 200" aria-hidden="true">
        <g transform="translate(180 100)">
          <path d={key} fill="var(--brass-dark)" transform="translate(5 7)" />
          <path d={key} fill="var(--brass)" />
          <path d={holesOf("cylinder", 150)} fill="var(--ground)" />
        </g>
        <path d="M536 20h64v160h-64Z" fill="var(--ink)" />
        <path d="M568 78a15 15 0 0 1 7 28l5 28h-24l5 -28a15 15 0 0 1 7 -28Z" fill="var(--ground)" />
      </svg>
      <p>There is no page at this address. The link may be broken, or the page may have moved.</p>
      <div className="row">
        <Link href="/generator/" className="tag">
          Open the generator
        </Link>
        <Link href="/" className="btn">
          Home
        </Link>
      </div>
      <div className="ld-missing">
        <LanguageMenu />
      </div>
    </div>
  );
}
