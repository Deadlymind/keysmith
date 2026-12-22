// Draws the Open Graph image (public/og.png, 1200×630).
// Run with: node scripts/make-og.mjs
// Uses sharp, which is installed alongside Next.js. The example secrets in the picture are
// fixed strings written for the artwork; they were not produced by the generator.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await mkdir(path.join(root, "public"), { recursive: true });

const W = 1200;
const H = 630;
const brass = "#f2bd3c";
const steel = "#141925";
const sans = "Segoe UI, Helvetica Neue, Arial, sans-serif";
const mono = "Consolas, Menlo, DejaVu Sans Mono, monospace";

/** A line of monospaced text with digits and symbols tinted, like the app's output. */
function secret(text, x, y, size) {
  const step = size * 0.6;
  return [...text]
    .map((ch, i) => {
      const colour = /[0-9]/.test(ch) ? "#7cc4ff" : /[a-zA-Z]/.test(ch) ? "#f4f6fb" : "#ff8fa3";
      const safe = ch.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      return `<text x="${x + i * step}" y="${y}" font-family="${mono}" font-size="${size}" font-weight="600" fill="${colour}">${safe}</text>`;
    })
    .join("");
}

let grid = "";
for (let x = 0; x <= W; x += 42) grid += `<path d="M${x} 0V${H}" stroke="#ffffff" stroke-opacity="0.045"/>`;
for (let y = 0; y <= H; y += 42) grid += `<path d="M0 ${y}H${W}" stroke="#ffffff" stroke-opacity="0.045"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="glow" cx="18%" cy="0%" r="90%">
      <stop offset="0" stop-color="${brass}" stop-opacity="0.22"/>
      <stop offset="0.55" stop-color="${brass}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${steel}"/>
  ${grid}
  <rect width="${W}" height="${H}" fill="url(#glow)"/>

  <g transform="translate(80 76)">
    <rect width="72" height="72" rx="18" fill="#1b2130" stroke="${brass}" stroke-opacity="0.5" stroke-width="2"/>
    <g transform="scale(2.25)" fill="none" stroke="${brass}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="11.5" cy="11.5" r="4.6"/>
      <path d="m14.9 14.9 9.6 9.6M19.6 19.6l3.1-3.1M23.3 23.3l2.2-2.2"/>
    </g>
    <text x="96" y="52" font-family="${sans}" font-size="44" font-weight="700" fill="#ffffff">Key<tspan fill="${brass}">smith</tspan></text>
  </g>

  <text x="80" y="262" font-family="${sans}" font-size="68" font-weight="700" fill="#ffffff">Passwords cut to order.</text>
  <text x="80" y="322" font-family="${sans}" font-size="30" fill="#aab3c5">Free password, passphrase and PIN generator. Runs in your browser.</text>

  <g transform="translate(80 372)">
    <rect width="1040" height="92" rx="20" fill="#1d2433" stroke="${brass}" stroke-opacity="0.55" stroke-width="2"/>
    ${secret("m7#Qv2!xKp9$Rw4&tLz8", 34, 59, 38)}
    <rect x="842" y="24" width="168" height="44" rx="22" fill="#12301f"/>
    <text x="926" y="54" text-anchor="middle" font-family="${sans}" font-size="22" font-weight="600" fill="#7ee2a8">128 bits</text>
  </g>
  <g transform="translate(80 484)">
    <rect width="1040" height="78" rx="20" fill="#1d2433" stroke="#ffffff" stroke-opacity="0.12" stroke-width="2"/>
    ${secret("copper-lantern-orbit-velvet-harbor-quill", 34, 50, 30)}
    <rect x="842" y="17" width="168" height="44" rx="22" fill="#12301f"/>
    <text x="926" y="47" text-anchor="middle" font-family="${sans}" font-size="22" font-weight="600" fill="#7ee2a8">77.5 bits</text>
  </g>
</svg>`;

await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path.join(root, "public", "og.png"));
console.log("public/og.png written");
