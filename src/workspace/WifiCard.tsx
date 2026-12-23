"use client";

import { Download, Printer } from "lucide-react";
import { qr, qrPath } from "@/engine/qr";
import { type WifiProblem, wifiProblem, wifiText } from "@/engine/wifi";
import { t } from "@/i18n";
import { fileName, picture, save, toast } from "@/kit";
import { useLocale } from "@/use-locale";
import { Bolt } from "@/bench/controls";
import { Characters } from "@/bench/Secret";
import { useKept } from "@/bench/visit";
import { usePrint } from "./usePrint";

const PROBLEMS: Record<WifiProblem, string> = {
  "no name": "Type the name of your network and the code appears here.",
  "long name": "The name is too long. A network name can have at most 32 bytes.",
  "short password": "A Wi-Fi password needs at least 8 characters. Cut a longer key.",
  "long password": "A Wi-Fi password can have at most 63 characters. Cut a shorter key.",
  "foreign characters": "A Wi-Fi password can only have the characters of an English keyboard.",
};
const INK = "#0e2930";

function drawing(text: string): { side: number; path: string } {
  return qrPath(qr(text, "M"));
}

function toSvg({ side, path }: { side: number; path: string }): Blob {
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><rect width="${side}" height="${side}" fill="#fff"/><path d="${path}" fill="${INK}"/></svg>\n`], { type: "image/svg+xml" });
}

function toPng({ side, path }: { side: number; path: string }): Promise<Blob> {
  const scale = Math.ceil(1200 / side);
  const canvas = document.createElement("canvas");
  canvas.width = side * scale;
  canvas.height = side * scale;
  const pen = canvas.getContext("2d");
  if (!pen) return Promise.reject(new Error("no canvas"));
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.scale(scale, scale);
  pen.fillStyle = INK;
  pen.fill(new Path2D(path));
  return picture(canvas);
}

/** The code holds the password, so it is said once more when it leaves the page. */
function saveCode(file: Blob, network: string, kind: "svg" | "png"): void {
  const name = fileName(`${network} wifi`, kind);
  save(file, name, { quiet: true, next: [] });
  toast.success(t("Saved {name}", { name }), { id: "saved", description: t("The code contains the password. Whoever sees it can join the network."), duration: 6000 });
}

/** A card for the fridge: guests scan it and are online. `blocked` says why the key on the bench is no password for a network. */
export function WifiCard({ password, blocked, reveal, onReveal }: { password: string; blocked: string | null; reveal: boolean; onReveal: () => void }) {
  useLocale();
  const [name, setName] = useKept("network", "");
  const [hidden, setHidden] = useKept("network is hidden", false);
  const { sheet, print } = usePrint();
  const wrong = wifiProblem({ name, password });
  const problem = blocked ?? (wrong ? t(PROBLEMS[wrong]) : null);
  // Whoever can see the code can read the password.
  const code = problem || !reveal ? null : drawing(wifiText({ name, password, hidden }));

  const savePicture = async (from: { side: number; path: string }) => {
    try {
      saveCode(await toPng(from), name, "png");
    } catch {
      toast.error(t("This browser could not make the picture. Save it as SVG instead."));
    }
  };

  const card = code ? (
    <div className="wifi-card" data-user-content="" data-secret="">
      <svg viewBox={`0 0 ${code.side} ${code.side}`} role="img" aria-label={t("QR code for the Wi-Fi network")} shapeRendering="crispEdges">
        <path d={code.path} fill={INK} />
      </svg>
      <div>
        <p className="wifi-name">{name}</p>
        <p className="wifi-password" translate="no" dir="ltr">
          <Characters text={password} />
        </p>
        <p>{t("Scan the code to join, or type the password.")}</p>
      </div>
    </div>
  ) : null;

  return (
    <div className="wifi">
      <div className="wifi-ask">
        <div className="field">
          <label htmlFor="network">Name of the network</label>
          <input id="network" data-user-content="" dir="auto" value={name} spellCheck={false} autoComplete="off" autoCapitalize="off" placeholder="Pretty Fly for a Wi-Fi" aria-describedby="network-hint" onChange={(event) => setName(event.target.value)} />
          <p id="network-hint" className="hint">
            The key on the bench is the password. Enter the same one in your router. Neither is stored here.
          </p>
        </div>
        <Bolt label="The network is hidden" checked={hidden} onChange={setHidden} />
        {code ? (
          <div className="row">
            <button type="button" className="btn" onClick={() => print(card)}>
              <Printer size={18} aria-hidden="true" />
              <span>Print the card</span>
            </button>
            <button type="button" className="btn small" translate="no" aria-label={`${t("Save")} SVG`} onClick={() => saveCode(toSvg(code), name, "svg")}>
              <Download size={16} aria-hidden="true" />
              SVG
            </button>
            <button type="button" className="btn small" translate="no" aria-label={`${t("Save")} PNG`} onClick={() => void savePicture(code)}>
              <Download size={16} aria-hidden="true" />
              PNG
            </button>
          </div>
        ) : null}
      </div>
      {card ?? (
        <div className="wifi-card" data-empty="">
          {problem ? (
            <p role="status" translate="no">
              {problem}
            </p>
          ) : (
            <div className="drawer-empty">
              <p>The key is hidden, and the code would give it away.</p>
              <button type="button" className="btn" onClick={onReveal}>
                Show the password
              </button>
            </div>
          )}
        </div>
      )}
      {sheet}
    </div>
  );
}
