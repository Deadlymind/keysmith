"use client";

import { Printer, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Piece } from "@/engine/plan";
import { kindOf, spell } from "@/engine/spelling";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { usePrint } from "./usePrint";

interface Tile {
  text: string;
  kind: string;
  said: string;
}

/** Words are read as words, with their letters in case one is misheard. Everything else goes one by one. */
function tilesOf(pieces: readonly Piece[]): Tile[] {
  return pieces.flatMap((piece): Tile[] => {
    if (piece.kind === "word") return [{ text: piece.text, kind: "word", said: [...piece.text].map(spell).join(" ") }];
    return [...piece.text].map((character) => ({ text: character === " " ? "␣" : character, kind: kindOf(character), said: spell(character) }));
  });
}

const listenToVoices = (listener: () => void) => {
  if (!("speechSynthesis" in window)) return () => {};
  window.speechSynthesis.addEventListener("voiceschanged", listener);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", listener);
};
/** Voices that speak on this device. All others would send the password to a server. */
const localVoice = (lang: string) =>
  "speechSynthesis" in window ? window.speechSynthesis.getVoices().find((voice) => voice.localService && voice.lang.toLowerCase().startsWith(lang)) : undefined;

export function ReadOut({ pieces, reveal, onReveal }: { pieces: readonly Piece[]; reveal: boolean; onReveal: () => void }) {
  const lang = useLocale();
  const canSpeak = useSyncExternalStore(
    listenToVoices,
    () => localVoice(lang) !== undefined,
    () => false,
  );
  const [speaking, setSpeaking] = useState(false);
  const { sheet, print } = usePrint();
  const tiles = tilesOf(pieces);
  const words = pieces.some((piece) => piece.kind === "word") && tiles.length < 40;

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const speak = () => {
    window.speechSynthesis.cancel();
    if (speaking) {
      setSpeaking(false);
      return;
    }
    const voice = localVoice(lang);
    if (!voice) return;
    const words = new SpeechSynthesisUtterance(tiles.map((tile) => (tile.kind === "word" ? tile.text : tile.said)).join(", "));
    words.voice = voice;
    words.lang = voice.lang;
    words.rate = 0.75;
    words.onend = () => setSpeaking(false);
    words.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(words);
  };

  const list = (
    <ol className="spelled" data-words={words || undefined} translate="no" data-user-content="" dir="ltr">
      {tiles.map((tile, index) => (
        <li key={index} data-kind={tile.kind}>
          <b>{tile.text}</b>
          <span>{tile.said}</span>
        </li>
      ))}
    </ol>
  );

  if (!reveal) {
    return (
      <div className="drawer-empty">
        <p>The key is hidden, so there is nothing to read out.</p>
        <button type="button" className="btn" onClick={onReveal}>
          Show the password
        </button>
      </div>
    );
  }
  return (
    <div className="read-out">
      <div className="row">
        <button type="button" className="btn" disabled={!canSpeak} aria-describedby={canSpeak ? undefined : "no-voice"} onClick={speak}>
          {speaking ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          <span>{speaking ? "Stop reading" : "Read aloud"}</span>
        </button>
        <button type="button" className="btn" onClick={() => print(<div className="large-print">{list}</div>)}>
          <Printer size={18} aria-hidden="true" />
          <span>Print in large letters</span>
        </button>
        {canSpeak ? null : (
          <p id="no-voice" className="hint">
            Reading aloud needs a voice that works on this device. This browser has none for your language, and others would send the password to a server.
          </p>
        )}
      </div>
      {list}
      {sheet}
    </div>
  );
}

/** What stands in the drawer when there is no single line of characters. */
export function NotForReading({ empty }: { empty: boolean }) {
  return (
    <div className="drawer-empty">
      <p>{empty ? t("There is no key yet. As soon as there is one, it is spelled out here.") : t("Files and key pairs are not for reading out. Copy them or save them.")}</p>
    </div>
  );
}
