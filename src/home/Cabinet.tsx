"use client";

import { Copy, RotateCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { type Piece, textOf } from "@/engine/plan";
import { cryptoRng } from "@/engine/random";
import { DEFAULT_SETTINGS } from "@/engine/settings";
import { planEnv } from "@/engine/secrets";
import { t } from "@/i18n";
import { copySecret } from "@/bench/clipboard";
import { loadSettings } from "@/bench/remembered";
import { useAlive } from "@/bench/useAlive";

const { env } = DEFAULT_SETTINGS.secret;

function draw(): readonly Piece[] | null {
  const plan = planEnv(env, "en");
  return plan.ok ? plan.make(cryptoRng) : null;
}

const MORE: { href: string; title: string; note: string }[] = [
  { href: "/generator/?make=token", title: "API tokens", note: "With a prefix that scanners recognise and a checksum against typing mistakes." },
  { href: "/generator/?make=ssh", title: "SSH key pairs", note: "Ed25519, in the files that OpenSSH expects." },
  { href: "/generator/?make=wireguard", title: "Keys for WireGuard and age", note: "Private, public and preshared, made by your browser." },
  { href: "/generator/?make=bytes", title: "Random bytes and UUIDs", note: "In hex, Base64 or Base32, from 8 to 128 bytes." },
  { href: "/generator/?make=dice", title: "Passphrases from real dice", note: "You roll, Keysmith looks up the words." },
  { href: "/generator/?make=pattern", title: "Your own pattern", note: "Licence keys, vouchers, first passwords for colleagues." },
  { href: "/generator/?make=pronounceable", title: "Passwords you can say", note: "Consonants and vowels take turns, for the telephone." },
  { href: "/generator/?make=read#drawers", title: "Reading out", note: "Every character in the spelling alphabet, also in large print." },
  { href: "/generator/?make=wifi#drawers", title: "A Wi-Fi card for guests", note: "They scan the code and are online." },
  { href: "/generator/?make=bulk#drawers", title: "Up to 500 at once", note: "As a text file or a table." },
];

/** A file that fills itself. */
function EnvSheet({ alive }: { alive: boolean }) {
  const [pieces, setPieces] = useState(() => (alive ? draw() : null));
  return (
    <figure className="cabinet-env">
      <figcaption>
        <span dir="ltr" translate="no">
          .env
        </span>
        <button type="button" className="btn small" onClick={() => setPieces(draw())}>
          <RotateCw size={16} aria-hidden="true" />
          <span>New values</span>
        </button>
        <button type="button" className="btn small" onClick={() => pieces && void copySecret(`${textOf(pieces)}\n`, loadSettings().clipboardClearSeconds)}>
          <Copy size={16} aria-hidden="true" />
          <span>Copy</span>
        </button>
      </figcaption>
      <pre dir="ltr" translate="no" data-user-content="" data-secret="" tabIndex={0} aria-label={t("Example of a file with secrets")}>
        {pieces
          ? pieces.map((piece, index) => (piece.kind === "fixed" ? <b key={index}>{piece.text}</b> : <span key={index}>{piece.text}</span>))
          : env.map((line, index) => (
              <b key={line.name}>
                {index ? "\n" : ""}
                {line.name}=
              </b>
            ))}
      </pre>
      <p>Fill a whole file of secrets in one go. You name the lines and choose what goes into each.</p>
      <Link href="/generator/?make=env" className="tag">
        Make your own .env file
      </Link>
    </figure>
  );
}

/** Everything else that lies in the drawers. */
export function Cabinet() {
  const alive = useAlive();
  return (
    <section className="cabinet" id="features" aria-labelledby="cabinet">
      <div className="wide">
        <h2 id="cabinet">There is more in the drawers</h2>
        <EnvSheet key={alive ? "alive" : "delivered"} alive={alive} />
        <ul className="cabinet-list">
          {MORE.map(({ href, title, note }) => (
            <li key={href}>
              <Link href={href}>{title}</Link>
              <p>{note}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
