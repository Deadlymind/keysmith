"use client";

import { Copy, Download } from "lucide-react";
import type { ReactNode } from "react";
import type { Pair, PairPart } from "@/engine/pairs";
import type { Piece } from "@/engine/plan";
import { t } from "@/i18n";
import { copySecret } from "@/bench/clipboard";
import { Characters } from "@/bench/Secret";
import { saveSecret } from "./save";

const PART_NAMES: Record<PairPart["id"], string> = { public: "Public key", private: "Private key", shared: "Preshared key" };
const PART_NOTES: Record<PairPart["id"], string> = { public: "Fine to share", private: "Never leaves your device", shared: "Goes to both sides" };

function File({ name, title, note, text, hide, clearAfter, children }: { name: string; title: string; note?: string; text: string; hide: boolean; clearAfter: number; children: ReactNode }) {
  // The lines of a private SSH key belong as they are. Everything else may wrap.
  const lines = text.startsWith("-----BEGIN");
  return (
    <figure className="file">
      <figcaption>
        <strong>{title}</strong>
        {note ? <span>{note}</span> : null}
        <span className="file-tools">
          <button type="button" className="btn small" onClick={() => void copySecret(text, clearAfter)} aria-label={`${t("Copy")}: ${t(title)}`}>
            <Copy size={16} aria-hidden="true" />
            <span aria-hidden="true">{t("Copy")}</span>
          </button>
          <button type="button" className="btn small" onClick={() => saveSecret(text, name)} aria-label={`${t("Save")}: ${name}`}>
            <Download size={16} aria-hidden="true" />
            <span aria-hidden="true" translate="no">
              {name}
            </span>
          </button>
        </span>
      </figcaption>
      <pre dir="ltr" translate="no" data-user-content="" data-secret={clearAfter > 0 ? "" : undefined} data-lines={lines || undefined} tabIndex={0} aria-label={t(title)}>
        {hide ? <span className="hidden-file">{t("Hidden")}</span> : children}
      </pre>
    </figure>
  );
}

/** A key may wrap anywhere, but the comment behind it stays in one piece. */
function PublicKey({ text }: { text: string }) {
  const [kind, key, ...comment] = text.split(" ");
  if (comment.length === 0) return text;
  return (
    <>
      {kind} {key} <span className="file-comment">{comment.join(" ")}</span>
    </>
  );
}

/** The two or three files of a key pair. */
export function PairFiles({ pair, reveal, clearAfter }: { pair: Pair; reveal: boolean; clearAfter: number }) {
  return (
    <div className="files" data-count={pair.parts.length}>
      {pair.parts.map((part) => (
        <File key={part.id} name={part.file} title={PART_NAMES[part.id]} note={PART_NOTES[part.id]} text={part.text} hide={!reveal && part.id !== "public"} clearAfter={part.id === "public" ? 0 : clearAfter}>
          {part.id === "public" ? <PublicKey text={part.text} /> : part.text}
        </File>
      ))}
      {pair.fingerprint ? (
        <p className="fingerprint">
          <span>Fingerprint</span> <code dir="ltr">{pair.fingerprint}</code>
        </p>
      ) : null}
    </div>
  );
}

/** A file with a secret in every line. */
export function EnvFile({ pieces, text, reveal, clearAfter }: { pieces: readonly Piece[]; text: string; reveal: boolean; clearAfter: number }) {
  return (
    <div className="files">
      <File name="secrets.env" title=".env file" text={`${text}\n`} hide={false} clearAfter={clearAfter}>
        {pieces.map((piece, index) => (piece.kind === "fixed" ? <b key={index}>{piece.text}</b> : <span key={index}>{reveal ? <Characters text={piece.text} /> : "•".repeat(24)}</span>))}
      </File>
    </div>
  );
}
