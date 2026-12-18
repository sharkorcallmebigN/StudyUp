import { Resvg } from "@resvg/resvg-js";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const ICONS_DIR = path.join(ROOT, "public", "icons");
const PUBLIC_DIR = path.join(ROOT, "public");
mkdirSync(ICONS_DIR, { recursive: true });

const BOOK_GLYPH = `
  <g>
    <!-- bookmark ribbon -->
    <path d="M322 150 h32 v104 l-16 -15 l-16 15 z" fill="#ffd166"/>
    <!-- open book pages -->
    <path d="M256 178 C222 152 176 142 130 148 L130 344 C176 338 222 348 256 374 Z" fill="#ffffff" fill-opacity="0.97"/>
    <path d="M256 178 C290 152 336 142 382 148 L382 344 C336 338 290 348 256 374 Z" fill="#ffffff" fill-opacity="0.88"/>
    <!-- spine -->
    <path d="M256 178 V374" stroke="#6b52ef" stroke-opacity="0.35" stroke-width="10" stroke-linecap="round"/>
    <!-- page lines -->
    <g fill="none" stroke="#6b52ef" stroke-opacity="0.42" stroke-width="11" stroke-linecap="round">
      <path d="M164 208 C187 204 207 209 224 219"/>
      <path d="M164 240 C187 236 207 241 224 251"/>
      <path d="M164 272 C187 268 207 273 224 283"/>
      <path d="M288 219 C305 209 325 204 348 208"/>
      <path d="M288 251 C305 241 325 236 348 240"/>
      <path d="M288 283 C305 273 325 268 348 272"/>
    </g>
  </g>
`;

function buildSvg({ rounded, scale }: { rounded: boolean; scale: number }) {
  const radius = rounded ? 112 : 0;
  const transform = `translate(256 256) scale(${scale}) translate(-256 -256)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#9b86ff"/>
      <stop offset="0.52" stop-color="#7357f5"/>
      <stop offset="1" stop-color="#3f8cff"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.26" cy="0.16" r="0.8">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.4"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="${radius}" fill="url(#bg)"/>
  <rect width="512" height="512" rx="${radius}" fill="url(#glow)"/>
  <g transform="${transform}">${BOOK_GLYPH}</g>
</svg>`;
}

function writePng(svg: string, size: number, file: string) {
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: size } });
  writeFileSync(path.join(ICONS_DIR, file), resvg.render().asPng());
  console.log(`wrote icons/${file} (${size}x${size})`);
}

const roundedSvg = buildSvg({ rounded: true, scale: 1 });
const squareSvg = buildSvg({ rounded: false, scale: 0.92 });

writePng(roundedSvg, 192, "icon-192.png");
writePng(roundedSvg, 512, "icon-512.png");
writePng(squareSvg, 192, "maskable-192.png");
writePng(squareSvg, 512, "maskable-512.png");
writePng(squareSvg, 180, "apple-touch-icon.png");
writeFileSync(path.join(PUBLIC_DIR, "favicon.svg"), roundedSvg);
console.log("wrote favicon.svg");
