// Baut die Erweiterung für Firefox (dist/firefox) und Chromium (dist/chromium:
// Chrome, Edge, Vivaldi, Brave, Opera).
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const ENTRIES = ["src/background.js", "src/content.js", "src/options.js", "src/chat-insert.js"];
// Chromium kennt nur `chrome.*` (in MV3 mit Promises), Firefox hat `browser.*`.
const BANNER = "globalThis.browser ??= globalThis.chrome;";

// ---------- PNG-Symbol (Chromium unterstützt keine SVG-Symbole) ----------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

// Gleiche Formen wie static/icon.svg (96×96-Koordinaten): [x, y, w, h, radius, rgb]
const SHAPES = [
  [6, 18, 84, 60, 16, [0xd9, 0x77, 0x57]],
  [22, 34, 52, 6, 3, [255, 255, 255]],
  [22, 46, 40, 6, 3, [255, 255, 255]],
  [22, 58, 28, 6, 3, [255, 255, 255]],
];
function inRoundRect(px, py, [x, y, w, h, r]) {
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}
function iconPng(size) {
  const SS = 4; // Supersampling für Kantenglättung
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4); // Filterbyte 0 + RGBA
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const px = ((x + (sx + 0.5) / SS) * 96) / size;
          const py = ((y + (sy + 0.5) / SS) * 96) / size;
          let col = null;
          for (const s of SHAPES) if (inRoundRect(px, py, s)) col = s[5];
          if (col) { r += col[0]; g += col[1]; b += col[2]; a++; }
        }
      if (a) row.set([r / a, g / a, b / a, (a / (SS * SS)) * 255].map(Math.round), 1 + x * 4);
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8 Bit, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- Build ----------

async function buildTarget(target) {
  const out = `dist/${target}`;
  mkdirSync(out, { recursive: true });
  cpSync("static", out, { recursive: true });

  const manifest = JSON.parse(readFileSync("static/manifest.json", "utf8"));
  if (target === "chromium") {
    // icon.svg bleibt: die Einstellungsseite zeigt es als Logo
    const icons = {};
    for (const size of [16, 32, 48, 128]) {
      writeFileSync(`${out}/icon-${size}.png`, iconPng(size));
      icons[size] = `icon-${size}.png`;
    }
    manifest.icons = icons;
    manifest.action.default_icon = icons;
    manifest.background = { service_worker: "background.js" };
    delete manifest.browser_specific_settings;
    manifest.minimum_chrome_version = "120";
  }
  writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2) + "\n");

  await build({
    entryPoints: ENTRIES,
    outdir: out,
    bundle: true,
    format: "iife",
    target: target === "firefox" ? "firefox140" : "chrome120",
    banner: { js: BANNER },
    logLevel: "warning",
  });
  console.log(`✓ ${out}`);
}

rmSync("dist", { recursive: true, force: true });
await buildTarget("firefox");
await buildTarget("chromium");
