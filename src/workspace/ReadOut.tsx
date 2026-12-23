"use client";

import { Printer, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Piece } from "@/engine/plan";
import { kindOf, spell } from "@/engine/spelling";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { usePrint } from "./usePrint";

interface Tile {
  text: string;
  kind: string;
  /** Every letter with its name, in case it is misheard. */
  spelled: string;
  /** For the voice, which can say a word as a word. */
  spoken: string;
  /** What stands between this word and the next. */
  after: { text: string; kind: string }[];
}

/**
 * Words are read as words and take along the hyphen, digit or space behind them. Everything else
 * goes one by one.
 */
function tilesOf(pieces: readonly Piece[]): Tile[] {
  const tiles: Tile[] = [];
  for (const piece of pieces) {
    if (piece.kind === "word") {
      tiles.push({ text: piece.text, kind: "word", spelled: [...piece.text].map(spell).join(" "), spoken: piece.text, after: [] });
      continue;
    }
    for (const character of piece.text) {
      const sign = { text: character === " " ? "␣" : character, kind: kindOf(character) };
      const name = spell(character);
      const word = tiles.at(-1);
      if (word?.kind === "word") {
        word.after.push(sign);
        word.spelled += `, ${name}`;
        word.spoken += `, ${name}`;
      } else {
        tiles.push({ ...sign, spelled: name, spoken: name, after: [] });
      }
    }
  }
  return tiles;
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
  /** Kept here because Chrome forgets to say when it has finished with words that nobody holds on to. */
  const spoken = useRef<SpeechSynthesisUtterance | null>(null);
  const { sheet, print } = usePrint();
  const tiles = tilesOf(pieces);
  const words = pieces.some((piece) => piece.kind === "word") && tiles.length < 40;

  // A voice that goes on with a key that has been replaced would only confuse.
  useEffect(() => () => window.speechSynthesis?.cancel(), [pieces]);

  const speak = () => {
    window.speechSynthesis.cancel();
    if (speaking) {
      setSpeaking(false);
      return;
    }
    const voice = localVoice(lang);
    if (!voice) return;
    const speech = new SpeechSynthesisUtterance(tiles.map((tile) => tile.spoken).join(", "));
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.rate = 0.75;
    speech.onend = () => setSpeaking(false);
    speech.onerror = () => setSpeaking(false);
    spoken.current = speech;
    setSpeaking(true);
    window.speechSynthesis.speak(speech);
  };

  const list = (
    <ol className="spelled" data-words={words || undefined} translate="no" data-user-content="" data-secret="" dir="ltr">
      {tiles.map((tile, index) => (
        <li key={index} data-kind={tile.kind}>
          <b>
            {tile.text}
            {tile.after.map((sign, place) => (
              <i key={place} data-kind={sign.kind}>
                {sign.text}
              </i>
            ))}
          </b>
          <span>{tile.spelled}</span>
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
