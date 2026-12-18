import { Resvg } from "@resvg/resvg-js";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const ICONS_DIR = path.join(ROOT, "public", "icons");
const PUBLIC_DIR = path.join(ROOT, "public");
mkdirSync(ICONS_DIR, { recursive: true });

const BADGE_BG = "#131627";
const MARK_COLOR = "#a18afb";
// Open book + upward arrow. Bounds: x 5..59, y 4..58 (54 x 54 units).
const MARK_PATH = "M32 4L52 26H42V37H22V26H12L32 4ZM5 39L27 45V58L5 52V39ZM59 39L37 45V58L59 52V39Z";

function buildSvg({ rounded, markSize }: { rounded: boolean; markSize: number }) {
  const radius = rounded ? 112 : 0;
  const scale = markSize / 54;
  const transform = `translate(256 256) scale(${scale}) translate(-32 -31)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${radius}" fill="${BADGE_BG}"/>
  <g transform="${transform}">
    <path d="${MARK_PATH}" fill="${MARK_COLOR}"/>
  </g>
</svg>`;
}

function writePng(svg: string, size: number, file: string) {
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: size } });
  writeFileSync(path.join(ICONS_DIR, file), resvg.render().asPng());
  console.log(`wrote icons/${file} (${size}x${size})`);
}

// Rounded badge for browser and standard app icons.
const roundedSvg = buildSvg({ rounded: true, markSize: 350 });
// Full square for maskable and Apple icons, with the mark inside the safe zone.
const squareSvg = buildSvg({ rounded: false, markSize: 302 });

writePng(roundedSvg, 192, "icon-192.png");
writePng(roundedSvg, 512, "icon-512.png");
writePng(squareSvg, 192, "maskable-192.png");
writePng(squareSvg, 512, "maskable-512.png");
writePng(squareSvg, 180, "apple-touch-icon.png");
writeFileSync(path.join(PUBLIC_DIR, "favicon.svg"), roundedSvg);
writeFileSync(path.join(PUBLIC_DIR, "studyup-logo.svg"), roundedSvg);
console.log("wrote favicon.svg and studyup-logo.svg");
