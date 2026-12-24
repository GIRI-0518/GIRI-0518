import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_PATH = path.join(__dirname, "data", "github.json");
const CARDS_DIR = path.join(__dirname, "cards");
const FONTS_DIR = path.join(__dirname, "fonts");
const README_PATH = path.join(ROOT, "README.md");

const FULL_W = 1280;
const HALF_W = 630;
const LINK_W = 300;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function f1(n) {
  return Number(n.toFixed(1));
}

function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shortCommitHash(text) {
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 7);
}

function wrapText(text, maxChars, maxLines = 2) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) {
    const used = lines.join(" ").length + (lines.length ? 1 : 0);
    const remaining = words.join(" ").slice(used).trim();
    if (remaining && lines.length === maxLines - 1) {
      lines.push(
        remaining.length > maxChars
          ? remaining.slice(0, maxChars - 1).trimEnd() + "…"
          : remaining
      );
    } else if (lines.length < maxLines) {
      lines.push(current);
    }
  }
  return lines.slice(0, maxLines);
}

function formatDateShort(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  if (!y || !m || !d) return iso;
  return `${months[m - 1]} ${d}`;
}

function formatDateFull(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  if (!y || !m || !d) return iso;
  return `${months[m - 1]} ${d}, ${y}`;
}

// ---------------------------------------------------------------------------
// Fonts (subset JetBrains Mono into each SVG as base64 woff2)
// ---------------------------------------------------------------------------

const fontBuffers = {
  regular: await fs.readFile(path.join(FONTS_DIR, "JetBrainsMono-Regular.woff2")),
  bold: await fs.readFile(path.join(FONTS_DIR, "JetBrainsMono-Bold.woff2")),
};

const subsetCache = new Map();

async function buildFontCss(regularText, boldText = "") {
  const rules = [];
  const makeFace = async (weight, rawText) => {
    const unique = Array.from(new Set((rawText + " ").split("")))
      .sort()
      .join("");
    if (!unique.trim()) return;
    const key = `${weight}:${unique}`;
    let b64 = subsetCache.get(key);
    if (!b64) {
      const srcBuf = weight === 700 ? fontBuffers.bold : fontBuffers.regular;
      const out = await subsetFont(srcBuf, unique, { targetFormat: "woff2" });
      b64 = Buffer.from(out).toString("base64");
      subsetCache.set(key, b64);
    }
    rules.push(
      `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};font-display:block;src:url('data:font/woff2;base64,${b64}') format('woff2');}`
    );
  };
  await makeFace(400, regularText);
  if (boldText) await makeFace(700, boldText);
  return rules.join("\n");
}

// ---------------------------------------------------------------------------
// Icons (simple-icons with simple line-icon fallbacks)
// ---------------------------------------------------------------------------

const iconsBySlug = new Map();
for (const entry of Object.values(simpleIcons)) {
  if (entry && typeof entry === "object" && entry.slug && entry.path) {
    iconsBySlug.set(entry.slug.toLowerCase(), entry);
  }
}

// Line icon fallbacks (24x24 viewBox) if simple-icons does not include a slug
const FALLBACK_LINE_ICONS = {
  linkedin: `<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="COLOR" stroke-width="1.8"/><line x1="8" y1="10.5" x2="8" y2="16.5" stroke="COLOR" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="7.5" r="1.1" fill="COLOR"/><path d="M12 16.5v-3.5a2.2 2.2 0 0 1 4.4 0v3.5" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><line x1="12" y1="10.5" x2="12" y2="16.5" stroke="COLOR" stroke-width="1.8" stroke-linecap="round"/>`,
  vscode: `<path d="M17 3.5L7.5 12 17 20.5 20.5 18.8V5.2L17 3.5Z" fill="none" stroke="COLOR" stroke-width="1.7" stroke-linejoin="round"/><path d="M4.2 8.8L17 18.5M4.2 15.2L17 5.5" fill="none" stroke="COLOR" stroke-width="1.7" stroke-linecap="round"/>`,
  vscodium: `<path d="M17 3.5L7.5 12 17 20.5 20.5 18.8V5.2L17 3.5Z" fill="none" stroke="COLOR" stroke-width="1.7" stroke-linejoin="round"/><path d="M4.2 8.8L17 18.5M4.2 15.2L17 5.5" fill="none" stroke="COLOR" stroke-width="1.7" stroke-linecap="round"/>`,
  instagram: `<rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="none" stroke="COLOR" stroke-width="1.8"/><circle cx="12" cy="12" r="4" fill="none" stroke="COLOR" stroke-width="1.8"/><circle cx="17.2" cy="6.8" r="1.1" fill="COLOR"/>`,
  gmail: `<rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="COLOR" stroke-width="1.8"/><path d="M3.5 7l8.5 6 8.5-6" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  email: `<rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="COLOR" stroke-width="1.8"/><path d="M3.5 7l8.5 6 8.5-6" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  css3: `<path d="M4 3h16l-1.5 15.5L12 21l-6.5-2.5L4 3Z" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 8h8l-.5 4H9.2l.3 3 2.5.9 2.5-.9.2-1.8" fill="none" stroke="COLOR" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`,
  code: `<polyline points="8.5 7 3.5 12 8.5 17" fill="none" stroke="COLOR" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><polyline points="15.5 7 20.5 12 15.5 17" fill="none" stroke="COLOR" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><line x1="13.5" y1="5" x2="10.5" y2="19" stroke="COLOR" stroke-width="1.7" stroke-linecap="round"/>`,
};

function renderIcon(slug, x, y, size, color) {
  const key = String(slug || "").toLowerCase();
  const si = iconsBySlug.get(key);
  const scale = size / 24;
  if (si) {
    return `<g transform="translate(${f1(x)},${f1(y)}) scale(${scale.toFixed(4)})"><path d="${si.path}" fill="${color}"/></g>`;
  }
  const fallback = FALLBACK_LINE_ICONS[key] || FALLBACK_LINE_ICONS.code;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${scale.toFixed(4)})">${fallback.replaceAll("COLOR", color)}</g>`;
}

// ---------------------------------------------------------------------------
// 5x7 Pixel Font for Header Name
// ---------------------------------------------------------------------------

const PIXEL_FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  0: ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  6: ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  _: ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

// ---------------------------------------------------------------------------
// Photo -> 40x40 rounded-square grid (7 accent shades + empty background)
// ---------------------------------------------------------------------------

async function loadPortraitGrid(config) {
  const SIZE = 40;
  const photoPath = path.resolve(ROOT, config.photo);
  const meta = await sharp(photoPath).metadata();
  const crop = config.photoCrop || { left: 0.14, top: 0.05, width: 0.72, height: 0.72 };
  const extractLeft = Math.max(0, Math.round((meta.width || 400) * crop.left));
  const extractTop = Math.max(0, Math.round((meta.height || 400) * crop.top));
  const extractWidth = Math.min(
    (meta.width || 400) - extractLeft,
    Math.round((meta.width || 400) * crop.width)
  );
  const extractHeight = Math.min(
    (meta.height || 400) - extractTop,
    Math.round((meta.height || 400) * crop.height)
  );

  const { data } = await sharp(photoPath)
    .extract({
      left: extractLeft,
      top: extractTop,
      width: extractWidth,
      height: extractHeight,
    })
    .resize(SIZE, SIZE, { fit: "cover" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sample outer top/left/right borders to estimate the plain background color
  const borderPixels = [];
  for (let x = 0; x < SIZE; x += 1) {
    const i = x * 3;
    borderPixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  for (let y = 1; y < Math.floor(SIZE * 0.65); y += 1) {
    const li = y * SIZE * 3;
    const ri = (y * SIZE + (SIZE - 1)) * 3;
    borderPixels.push([data[li], data[li + 1], data[li + 2]]);
    borderPixels.push([data[ri], data[ri + 1], data[ri + 2]]);
  }
  const avgBg = borderPixels.reduce(
    (acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]],
    [0, 0, 0]
  ).map((v) => v / borderPixels.length);

  // Compute luminance & detect plain background using flood-fill from border
  const isBg = new Uint8Array(SIZE * SIZE);
  const lum = new Float32Array(SIZE * SIZE);
  const bgDist = new Float32Array(SIZE * SIZE);

  for (let idx = 0; idx < SIZE * SIZE; idx += 1) {
    const r = data[idx * 3];
    const g = data[idx * 3 + 1];
    const b = data[idx * 3 + 2];
    lum[idx] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const dr = r - avgBg[0];
    const dg = g - avgBg[1];
    const db = b - avgBg[2];
    bgDist[idx] = Math.sqrt(dr * dr + dg * dg + db * db);
  }

  // BFS flood-fill from top, left, and right edges for close-to-backdrop pixels
  const BG_THRESH = 22;
  const queue = [];
  const push = (x, y) => {
    const idx = y * SIZE + x;
    if (isBg[idx]) return;
    if (bgDist[idx] <= BG_THRESH) {
      isBg[idx] = 1;
      queue.push(idx);
    }
  };
  for (let x = 0; x < SIZE; x += 1) push(x, 0);
  for (let y = 0; y < SIZE; y += 1) {
    push(0, y);
    push(SIZE - 1, y);
  }
  while (queue.length > 0) {
    const idx = queue.shift();
    const x = idx % SIZE;
    const y = Math.floor(idx / SIZE);
    if (x > 0) push(x - 1, y);
    if (x < SIZE - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < SIZE - 1) push(x, y + 1);
  }

  // Also clear subtle dark-edge artifacts from portrait shirt collar vs background? Keep foreground solid.

  // Contrast-stretch foreground luminance across 7 accent shades (1..7)
  const fgLums = [];
  for (let idx = 0; idx < SIZE * SIZE; idx += 1) {
    if (!isBg[idx]) fgLums.push(lum[idx]);
  }
  fgLums.sort((a, b) => a - b);
  const pLow = fgLums[Math.floor(fgLums.length * 0.03)] ?? 0;
  const pHigh = fgLums[Math.floor(fgLums.length * 0.97)] ?? 255;
  const range = Math.max(1, pHigh - pLow);

  const grid = [];
  for (let y = 0; y < SIZE; y += 1) {
    const row = [];
    for (let x = 0; x < SIZE; x += 1) {
      const idx = y * SIZE + x;
      if (isBg[idx]) {
        row.push({ empty: true, normLum: 1 });
      } else {
        const norm = Math.max(0, Math.min(1, (lum[idx] - pLow) / range));
        row.push({ empty: false, normLum: norm });
      }
    }
    grid.push(row);
  }
  return { size: SIZE, grid };
}

// ---------------------------------------------------------------------------
// Sample data generator (deterministic, clearly labeled "Sample data")
// ---------------------------------------------------------------------------

function computeStreaks(days) {
  let longest = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  for (const d of days) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run += 1;
      if (run >= longest) {
        longest = run;
        longestStart = runStart;
        longestEnd = d.date;
      }
    } else {
      run = 0;
      runStart = null;
    }
  }

  let current = 0;
  let currentStart = null;
  let currentEnd = null;
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i -= 1;
  while (i >= 0 && days[i].count > 0) {
    if (current === 0) currentEnd = days[i].date;
    currentStart = days[i].date;
    current += 1;
    i -= 1;
  }

  return {
    longest: { length: longest, start: longestStart, end: longestEnd },
    current: { length: current, start: currentStart, end: currentEnd },
  };
}

function buildSampleData(config) {
  const rng = mulberry32(hash32(`sample:${config.username}`));
  const end = new Date("2026-12-24T00:00:00Z");
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 364);
  // Align start back to Sunday so weeks are complete 7-day columns
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());

  const days = [];
  const weeks = [];
  let cursor = new Date(start);
  let week = [];
  let total = 0;

  while (cursor <= end) {
    const iso = cursor.toISOString().slice(0, 10);
    const dayIdx = days.length;
    // Plant a clear sample longest streak near the middle (days 196..217)
    const inStreak = dayIdx >= 196 && dayIdx <= 218;
    // Plant a short active current streak at the tail
    const diffEnd = Math.round((end - cursor) / 86400000);
    const inTail = diffEnd <= 6;
    const roll = rng();
    let count = 0;
    if (inStreak) {
      count = 3 + Math.floor(rng() * 8);
    } else if (inTail) {
      count = 1 + Math.floor(rng() * 5);
    } else if (roll > 0.42) {
      if (roll > 0.92) count = 8 + Math.floor(rng() * 6);
      else if (roll > 0.78) count = 4 + Math.floor(rng() * 4);
      else if (roll > 0.60) count = 2 + Math.floor(rng() * 2);
      else count = 1;
    }
    const level =
      count === 0 ? 0 : count <= 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
    total += count;
    const item = { date: iso, count, level };
    days.push(item);
    week.push(item);
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  if (week.length > 0) weeks.push(week);

  return {
    source: "sample",
    sample: true,
    fetchedAt: null,
    user: { login: config.username, name: config.fullName, followers: 0 },
    stats: {
      commits: 418,
      prs: 26,
      issues: 14,
      stars: 19,
      repos: 10,
      followers: 12,
    },
    languages: [
      { name: "TypeScript", pct: 34, color: config.languageColors?.TypeScript || "#3178C6" },
      { name: "JavaScript", pct: 27, color: config.languageColors?.JavaScript || "#F1E05A" },
      { name: "Python", pct: 18, color: config.languageColors?.Python || "#3572A5" },
      { name: "HTML", pct: 14, color: config.languageColors?.HTML || "#E34C26" },
      { name: "CSS", pct: 7, color: config.languageColors?.CSS || "#663399" },
    ],
    calendar: {
      totalContributions: total,
      weeks,
      days,
      streaks: computeStreaks(days),
    },
  };
}

async function loadData(config) {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && parsed.stats && parsed.calendar) return parsed;
  } catch {
    // Missing or unreadable data file -> fall back to labeled sample data
  }
  return buildSampleData(config);
}

// ---------------------------------------------------------------------------
// SVG Wrapper & Reusable Badges
// ---------------------------------------------------------------------------

function svgShell({ width, height, title, palette, fontCss, animCss, defs = "", body }) {
  const id = "t-" + shortCommitHash(title);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="${id}">
<title id="${id}">${esc(title)}</title>
<defs>${defs}</defs>
<style><![CDATA[
${fontCss}
text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
.t-main { fill: ${palette.text}; }
.t-muted { fill: ${palette.muted}; }
.t-accent { fill: ${palette.squares[3]}; }
.t-peak { fill: ${palette.squares[4]}; }
.tile-flip { transform-box: fill-box; transform-origin: center; }
.sq-pop { transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: no-preference) {
${animCss}
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
]]></style>
<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="16" fill="${palette.bg}" stroke="${palette.border}" stroke-width="1"/>
${body}
</svg>
`;
}

function sampleBadge(x, y, palette) {
  const w = 96;
  const h = 22;
  return `<g>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="${x + 8}" y="${y + 7.5}" width="7" height="7" rx="1.8" fill="${palette.squares[3]}"/>
  <text x="${x + 21}" y="${y + 15}" font-size="10.5" font-weight="400" class="t-muted">Sample data</text>
</g>`;
}

// ---------------------------------------------------------------------------
// Card 1: Header (1280 x 420)
// ---------------------------------------------------------------------------

async function renderHeader(config, palette, mode, portrait) {
  const W = FULL_W;
  const H = 420;
  const isDark = mode === "dark";
  const CYCLE = "12s";

  // Left: 40x40 rounded-square portrait
  const pSize = portrait.size;
  const pStep = 9;
  const pSq = 7.5;
  const pOx = 34;
  const pOy = 30;
  const portraitRects = [];
  const pBuckets = 16;

  for (let y = 0; y < pSize; y += 1) {
    for (let x = 0; x < pSize; x += 1) {
      const cell = portrait.grid[y][x];
      let fill = palette.portrait[0];
      if (!cell.empty) {
        // Flip shades between light and dark so the face always reads naturally
        const shadeIdx = isDark
          ? 1 + Math.round(cell.normLum * 6)
          : 1 + Math.round((1 - cell.normLum) * 6);
        fill = palette.portrait[Math.max(1, Math.min(7, shadeIdx))];
      }
      const b = Math.min(pBuckets - 1, Math.floor(((x + y) / (pSize * 2 - 2)) * pBuckets));
      const rx = f1(pOx + x * pStep);
      const ry = f1(pOy + y * pStep);
      portraitRects.push(
        `<rect class="sq-pop p${b}" x="${rx}" y="${ry}" width="${pSq}" height="${pSq}" rx="1.7" fill="${fill}"/>`
      );
    }
  }

  // Right: 5x7 pixel font name on a contribution-style square grid
  const rawName = String(config.shortName || config.username || "DEV")
    .toUpperCase()
    .slice(0, 8);
  const chars = rawName.split("");
  const nameCols = chars.length * 6 - 1;
  const padCols = chars.length <= 5 ? 5 : 2;
  const cols = Math.max(33, nameCols + padCols * 2);
  const rows = 11;
  const startCol = Math.floor((cols - nameCols) / 2);
  const startRow = 2;

  const isNameCell = Array.from({ length: rows }, () => new Uint8Array(cols));
  chars.forEach((ch, idx) => {
    const glyph = PIXEL_FONT[ch] || PIXEL_FONT[" "];
    const gx = startCol + idx * 6;
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if (glyph[r][c] === "1") {
          const tx = gx + c;
          const ty = startRow + r;
          if (tx >= 0 && tx < cols && ty >= 0 && ty < rows) {
            isNameCell[ty][tx] = 1;
          }
        }
      }
    }
  });

  const gAreaX = 446;
  const gAreaW = 796;
  const gStep = Math.min(22.6, gAreaW / cols);
  const gSq = f1(gStep * 0.82);
  const gTotalW = cols * gStep - (gStep - gSq);
  const gOx = f1(gAreaX + (gAreaW - gTotalW) / 2);
  const gTotalH = rows * gStep - (gStep - gSq);
  const gOy = f1(48 + (236 - gTotalH) / 2);

  const rng = mulberry32(hash32(`header-bg:${config.username}:${rawName}`));
  const gridRects = [];
  const cBuckets = Math.min(18, cols);
  const peakColor = isDark ? palette.squares[4] : palette.squares[3];
  const sweepColor = isDark ? "#FFE2E2" : "#FF5A5E";

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const rx = f1(gOx + c * gStep);
      const ry = f1(gOy + r * gStep);
      const cb = Math.min(cBuckets - 1, Math.floor((c / Math.max(1, cols - 1)) * cBuckets));
      const randLevel = rng() < 0.3 ? 0 : rng() < 0.62 ? 1 : rng() < 0.86 ? 2 : 3;

      if (isNameCell[r][c]) {
        // Base resting fill is lit peak color; animation starts from random contrib color,
        // lights up left-to-right, and receives a soft light sweep!
        gridRects.push(
          `<rect class="sq-pop nm nm${cb}" x="${rx}" y="${ry}" width="${gSq}" height="${gSq}" rx="3.4" fill="${peakColor}"/>`
        );
      } else {
        gridRects.push(
          `<rect class="bgc bg${randLevel}" x="${rx}" y="${ry}" width="${gSq}" height="${gSq}" rx="3.4" fill="${palette.squares[0]}"/>`
        );
      }
    }
  }

  // Portrait keyframes (diagonal ripple pop-in, long readable hold, crisp clear)
  const animCss = [];
  for (let b = 0; b < pBuckets; b += 1) {
    const s = f1(b * 0.9);
    const e = f1(s + 5.0);
    animCss.push(
      `@keyframes pk${b}{0%,${s}%{opacity:0;transform:scale(.45)}${e}%,89%{opacity:1;transform:scale(1)}95%,100%{opacity:0;transform:scale(.7)}}`,
      `.p${b}{animation:pk${b} ${CYCLE} ease-out infinite;}`
    );
  }

  // Background noise squares start as a random contribution graph, then fade calm as name lights up
  for (let lv = 0; lv <= 3; lv += 1) {
    const startColr = palette.squares[lv];
    const endColr = palette.squares[0];
    animCss.push(
      `@keyframes bgk${lv}{0%,6%{fill:${startColr};opacity:1}24%,88%{fill:${endColr};opacity:0.85}95%,100%{fill:${startColr};opacity:0.95}}`,
      `.bg${lv}{animation:bgk${lv} ${CYCLE} ease-in-out infinite;}`
    );
  }

  // Name squares light up left-to-right, then a soft light sweeps across them
  for (let b = 0; b < cBuckets; b += 1) {
    const litStart = f1(4 + b * 0.95);
    const litEnd = f1(litStart + 4.0);
    const swStart = f1(44 + b * 1.15);
    const swMid = f1(swStart + 3.2);
    const swEnd = f1(swStart + 6.8);
    animCss.push(
      `@keyframes nmk${b}{0%,${litStart}%{fill:${palette.squares[1]};transform:scale(.82)}${litEnd}%,${swStart}%{fill:${peakColor};transform:scale(1)}${swMid}%{fill:${sweepColor};transform:scale(1.06)}${swEnd}%,89%{fill:${peakColor};transform:scale(1)}95%,100%{fill:${palette.squares[1]};transform:scale(.86)}}`,
      `.nm${b}{animation:nmk${b} ${CYCLE} ease-in-out infinite;}`
    );
  }

  animCss.push(
    `@keyframes htext{0%,10%{opacity:0;transform:translateY(8px)}22%,89%{opacity:1;transform:translateY(0)}95%,100%{opacity:0;transform:translateY(4px)}}`,
    `.htext{animation:htext ${CYCLE} ease-out infinite;}`
  );

  // Subtle horizontal divider above role
  const roleLines = wrapText(config.role || "", 58, 2);
  const roleYStart = roleLines.length === 1 ? 330 : 318;
  const roleSvg = roleLines
    .map(
      (line, i) =>
        `<text x="${gAreaX}" y="${roleYStart + i * 26}" font-size="19.5" font-weight="700" class="t-main htext">${esc(line)}</text>`
    )
    .join("\n");

  const metaY = roleLines.length === 1 ? 366 : 374;
  const locText = config.location || "";
  const userText = `@${config.username}`;
  const locX = gAreaX + userText.length * 8.4 + 42;

  // Little square-pixel map pin
  const pinSvg = `
    <g transform="translate(${f1(locX)}, ${metaY - 12})" class="htext">
      <rect x="2" y="0" width="8" height="2" rx="0.5" fill="${palette.squares[3]}"/>
      <rect x="0" y="2" width="12" height="6" rx="1" fill="${palette.squares[3]}"/>
      <rect x="4" y="3.5" width="4" height="3" rx="0.5" fill="${palette.bg}"/>
      <rect x="2" y="8" width="8" height="2" rx="0.5" fill="${palette.squares[3]}"/>
      <rect x="4" y="10" width="4" height="2" rx="0.5" fill="${palette.squares[3]}"/>
    </g>`;

  const body = `
  <rect x="24" y="20" width="380" height="380" rx="12" fill="${palette.bg}" stroke="${palette.border}" stroke-width="1"/>
  <g>${portraitRects.join("")}</g>
  <g>${gridRects.join("")}</g>
  <line x1="${gAreaX}" y1="296" x2="1242" y2="296" stroke="${palette.border}" stroke-width="1"/>
  ${roleSvg}
  <g class="htext">
    <rect x="${gAreaX}" y="${metaY - 12}" width="10" height="10" rx="2.2" fill="${palette.squares[3]}"/>
    <text x="${gAreaX + 18}" y="${metaY - 2}" font-size="13.5" font-weight="400" class="t-muted">${esc(userText)}</text>
  </g>
  ${pinSvg}
  <text x="${f1(locX + 19)}" y="${metaY - 2}" font-size="13.5" font-weight="400" class="t-muted htext">${esc(locText)}</text>
`;

  const fontCss = await buildFontCss(
    `${userText} ${locText}`,
    roleLines.join(" ")
  );

  return svgShell({
    width: W,
    height: H,
    title: `${config.fullName || config.username} — ${config.role}`,
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// Card 2: About (git log --graph)
// ---------------------------------------------------------------------------

async function renderAbout(config, palette) {
  const entries = (config.about || []).slice(0, 6);
  const rowH = 56;
  const headerH = 54;
  const padB = 26;
  const W = FULL_W;
  const H = headerH + entries.length * rowH + padB;
  const CYCLE = "12s";

  const gx = 54;
  const lineTop = headerH + 22;
  const lineBot = headerH + (entries.length - 1) * rowH + 22;
  const lineLen = Math.max(1, lineBot - lineTop);

  const animCss = [
    `@keyframes gline{0%{stroke-dashoffset:${lineLen}}26%,89%{stroke-dashoffset:0}95%,100%{stroke-dashoffset:${lineLen}}}`,
    `.gline{stroke-dasharray:${lineLen};stroke-dashoffset:0;animation:gline ${CYCLE} ease-in-out infinite;}`,
  ];

  const rows = [];
  let regularText = "git log --graph --oneline --decorate (HEAD -> main) main ";
  let boldText = "HEAD main ";

  entries.forEach((item, i) => {
    const cy = headerH + i * rowH + 22;
    const hash = shortCommitHash(`${item.message}|${item.date}`);
    const isHead = i === 0;
    const delayStart = f1(i * 5.2);
    const delayEnd = f1(delayStart + 7.5);
    const msgX = isHead ? 286 : 158;

    animCss.push(
      `@keyframes crow${i}{0%,${delayStart}%{opacity:0;transform:translateX(-10px)}${delayEnd}%,89%{opacity:1;transform:translateX(0)}95%,100%{opacity:0;transform:translateX(-6px)}}`,
      `.crow${i}{animation:crow${i} ${CYCLE} ease-out infinite;}`
    );

    const nodeFill = isHead ? palette.squares[4] : palette.squares[3 - Math.min(2, i)];
    const nodeRing = isHead
      ? `<rect x="${gx - 10}" y="${cy - 10}" width="20" height="20" rx="5" fill="none" stroke="${palette.squares[4]}" stroke-width="1.5" opacity="0.45"/>`
      : "";

    const headPill = isHead
      ? `<g>
          <rect x="158" y="${cy - 11}" width="118" height="22" rx="6" fill="${palette.squares[0]}" stroke="${palette.squares[3]}" stroke-width="1"/>
          <text x="217" y="${cy + 4}" font-size="11.5" font-weight="700" text-anchor="middle" class="t-accent">(HEAD -&gt; main)</text>
        </g>`
      : "";

    const msgMax = isHead ? 72 : 84;
    const msg =
      item.message.length > msgMax
        ? item.message.slice(0, msgMax - 1).trimEnd() + "…"
        : item.message;

    rows.push(`
      <g class="crow${i}">
        ${nodeRing}
        <rect x="${gx - 6.5}" y="${cy - 6.5}" width="13" height="13" rx="3.2" fill="${nodeFill}"/>
        <text x="86" y="${cy + 5}" font-size="13.5" font-weight="700" class="t-accent">${esc(hash)}</text>
        ${headPill}
        <text x="${msgX}" y="${cy + 5}" font-size="14.5" font-weight="400" class="t-main">${esc(msg)}</text>
        <text x="1240" y="${cy + 5}" font-size="13" font-weight="400" class="t-muted" text-anchor="end">${esc(item.date)}</text>
        ${i < entries.length - 1 ? `<line x1="86" y1="${cy + 28}" x2="1240" y2="${cy + 28}" stroke="${palette.border}" stroke-width="1" stroke-dasharray="3 4"/>` : ""}
      </g>
    `);

    regularText += `${hash} ${msg} ${item.date} `;
    boldText += `${hash} `;
  });

  const body = `
  <rect x="1" y="1" width="${W - 2}" height="${headerH - 2}" rx="15" fill="${palette.squares[0]}"/>
  <rect x="1" y="${headerH - 16}" width="${W - 2}" height="16" fill="${palette.squares[0]}"/>
  <line x1="0" y1="${headerH}" x2="${W}" y2="${headerH}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="28" y="21" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
  <text x="50" y="32" font-size="13.5" font-weight="700" class="t-main">$ git log --graph --oneline --decorate</text>
  <g transform="translate(1196, 22)">
    <rect x="0" y="0" width="10" height="10" rx="2.2" fill="${palette.squares[1]}"/>
    <rect x="16" y="0" width="10" height="10" rx="2.2" fill="${palette.squares[2]}"/>
    <rect x="32" y="0" width="10" height="10" rx="2.2" fill="${palette.squares[4]}"/>
  </g>
  <line class="gline" x1="${gx}" y1="${lineTop}" x2="${gx}" y2="${lineBot}" stroke="${palette.squares[2]}" stroke-width="3" stroke-linecap="round"/>
  ${rows.join("\n")}
`;

  const fontCss = await buildFontCss(
    regularText,
    `$ git log --graph --oneline --decorate ${boldText}`
  );

  return svgShell({
    width: W,
    height: H,
    title: "About — git log graph",
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// Card 3: Stack (8 square tiles per row, flipping in one by one)
// ---------------------------------------------------------------------------

async function renderStack(config, palette) {
  const items = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const padX = 36;
  const headerH = 66;
  const padB = 34;
  const gap = 12;
  const tile = Math.floor((FULL_W - padX * 2 - gap * (cols - 1)) / cols);
  const gridW = cols * tile + (cols - 1) * gap;
  const startX = Math.floor((FULL_W - gridW) / 2);
  const W = FULL_W;
  const H = headerH + rows * tile + (rows - 1) * gap + padB;
  const CYCLE = "12s";

  const animCss = [];
  const tiles = [];
  let regularText = `${items.length} tools `;
  let boldText = "TECH STACK ";

  items.forEach((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tile + gap);
    const y = headerH + r * (tile + gap);
    const iconSize = 44;
    const ix = x + (tile - iconSize) / 2;
    const iy = y + 32;
    const delayStart = f1(idx * 1.45);
    const delayMid = f1(delayStart + 3.0);
    const delayEnd = f1(delayStart + 5.8);

    animCss.push(
      `@keyframes tflip${idx}{0%,${delayStart}%{opacity:0;transform:scaleX(0.08)}${delayMid}%{opacity:1;transform:scaleX(1.06)}${delayEnd}%,89%{opacity:1;transform:scaleX(1)}95%,100%{opacity:0;transform:scaleX(0.08)}}`,
      `.tf${idx}{animation:tflip${idx} ${CYCLE} ease-out infinite;}`
    );

    const accentSquareColor =
      palette.squares[(idx % 4) + 1];

    tiles.push(`
      <g class="tile-flip tf${idx}">
        <rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="12" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
        <rect x="${x + tile - 16}" y="${y + 10}" width="6" height="6" rx="1.6" fill="${accentSquareColor}"/>
        ${renderIcon(item.icon, ix, iy, iconSize, palette.text)}
        <text x="${f1(x + tile / 2)}" y="${y + tile - 20}" font-size="12.5" font-weight="700" text-anchor="middle" class="t-main">${esc(item.name)}</text>
      </g>
    `);
    boldText += `${item.name} `;
  });

  const body = `
  <rect x="36" y="25" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
  <text x="58" y="36" font-size="15" font-weight="700" class="t-main">TECH STACK</text>
  <rect x="1146" y="20" width="98" height="24" rx="7" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
  <text x="1195" y="36" font-size="11.5" font-weight="400" text-anchor="middle" class="t-muted">${items.length} tools</text>
  ${tiles.join("\n")}
`;

  const fontCss = await buildFontCss(regularText, boldText);

  return svgShell({
    width: W,
    height: H,
    title: "Tech Stack",
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// Card 4: Stats (half width, log-scale stacked blocks dropping in)
// ---------------------------------------------------------------------------

async function renderStats(config, data, palette) {
  const W = HALF_W;
  const H = 360;
  const CYCLE = "12s";

  const metrics = [
    { key: "Commits", value: Number(data.stats.commits || 0) },
    { key: "PRs", value: Number(data.stats.prs || 0) },
    { key: "Issues", value: Number(data.stats.issues || 0) },
    { key: "Stars", value: Number(data.stats.stars || 0) },
    { key: "Repos", value: Number(data.stats.repos || 0) },
  ];

  const maxBlocks = 10;
  const maxRef = Math.max(100, ...metrics.map((m) => m.value));
  const denom = Math.log10(maxRef + 1);

  const areaX = 42;
  const areaW = W - areaX * 2;
  const colW = areaW / metrics.length;
  const baseY = 300;
  const blkW = 62;
  const blkH = 16;
  const blkGap = 5;
  const stepY = blkH + blkGap;

  const animCss = [];
  const towers = [];
  let regularText = "log scale Sample data ";
  let boldText = "STATS ";

  metrics.forEach((m, mi) => {
    const cx = areaX + colW * mi + colW / 2;
    const bx = f1(cx - blkW / 2);
    const ratio = m.value > 0 ? Math.log10(m.value + 1) / denom : 0;
    const count =
      m.value > 0 ? Math.max(1, Math.min(maxBlocks, Math.round(ratio * maxBlocks))) : 0;

    // Subtle slot rails showing tower scale capacity
    for (let s = 0; s < maxBlocks; s += 1) {
      const sy = baseY - (s + 1) * stepY + blkGap;
      towers.push(
        `<rect x="${bx}" y="${sy}" width="${blkW}" height="${blkH}" rx="3.5" fill="none" stroke="${palette.border}" stroke-width="0.7" opacity="0.45"/>`
      );
    }

    if (count === 0) {
      const sy = baseY - blkH;
      towers.push(
        `<rect x="${bx}" y="${sy}" width="${blkW}" height="${blkH}" rx="3.5" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>`
      );
    } else {
      for (let b = 0; b < count; b += 1) {
        const sy = baseY - (b + 1) * stepY + blkGap;
        const level = Math.min(
          4,
          1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 4)
        );
        const start = f1(mi * 2.5 + b * 1.45);
        const end = f1(start + 5.2);
        const cls = `sb_${mi}_${b}`;
        animCss.push(
          `@keyframes ${cls}{0%,${start}%{opacity:0;transform:translateY(-28px) scale(.86)}${end}%,89%{opacity:1;transform:translateY(0) scale(1)}95%,100%{opacity:0;transform:translateY(8px) scale(.9)}}`,
          `.${cls}{animation:${cls} ${CYCLE} cubic-bezier(.22,1,.36,1) infinite;}`
        );
        towers.push(
          `<rect class="sq-pop ${cls}" x="${bx}" y="${sy}" width="${blkW}" height="${blkH}" rx="3.5" fill="${palette.squares[level]}"/>`
        );
      }
    }

    const numY = baseY - Math.max(1, count) * stepY - 8;
    const numStart = f1(mi * 2.5 + count * 1.45 + 1.5);
    const numEnd = f1(numStart + 5.0);
    animCss.push(
      `@keyframes sn_${mi}{0%,${numStart}%{opacity:0;transform:translateY(6px)}${numEnd}%,89%{opacity:1;transform:translateY(0)}95%,100%{opacity:0;transform:translateY(4px)}}`,
      `.sn_${mi}{animation:sn_${mi} ${CYCLE} ease-out infinite;}`
    );

    const valStr = m.value.toLocaleString("en-US");
    towers.push(
      `<text class="sn_${mi} t-main" x="${f1(cx)}" y="${numY}" font-size="16" font-weight="700" text-anchor="middle">${esc(valStr)}</text>`,
      `<text x="${f1(cx)}" y="${baseY + 26}" font-size="12.5" font-weight="400" text-anchor="middle" class="t-muted">${esc(m.key)}</text>`
    );

    regularText += `${m.key} `;
    boldText += `${valStr} `;
  });

  const body = `
  <rect x="30" y="25" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
  <text x="52" y="36" font-size="15" font-weight="700" class="t-main">STATS</text>
  <text x="${data.sample ? 492 : 600}" y="35" font-size="11.5" font-weight="400" text-anchor="end" class="t-muted">log scale</text>
  ${data.sample ? sampleBadge(504, 19, palette) : ""}
  <line x1="36" y1="${baseY + 6}" x2="${W - 36}" y2="${baseY + 6}" stroke="${palette.border}" stroke-width="1"/>
  ${towers.join("\n")}
`;

  const fontCss = await buildFontCss(regularText, boldText);

  return svgShell({
    width: W,
    height: H,
    title: "GitHub Stats",
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// Card 5: Languages (half width, 10x10 grid where each square = 1%)
// ---------------------------------------------------------------------------

function allocateHundred(langs) {
  const top = langs.slice(0, 5);
  const rest = langs.slice(5);
  const merged = top.map((l) => ({ ...l }));
  if (rest.length > 0) {
    const otherPct = rest.reduce((s, l) => s + (l.pct || 0), 0);
    if (otherPct > 0.2) {
      merged.push({ name: "Other", pct: otherPct, color: "#8F7B78" });
    }
  }

  const sumPct = merged.reduce((s, l) => s + (l.pct || 0), 0) || 1;
  const raw = merged.map((l) => ({
    ...l,
    exact: ((l.pct || 0) / sumPct) * 100,
  }));
  const floored = raw.map((l) => ({
    ...l,
    squares: Math.floor(l.exact),
    frac: l.exact - Math.floor(l.exact),
  }));
  let left = 100 - floored.reduce((s, l) => s + l.squares, 0);
  const order = [...floored].sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < left; i += 1) {
    order[i % order.length].squares += 1;
  }
  return floored.filter((l) => l.squares > 0);
}

async function renderLanguages(config, data, palette, mode) {
  const W = HALF_W;
  const H = 360;
  const CYCLE = "12s";
  const isDark = mode === "dark";

  // Harmonious high-contrast language colors (distinct per language, readable on both themes)
  const paletteOverrides = isDark
    ? ["#FF5A5E", "#F59E0B", "#38BDF8", "#A78BFA", "#34D399", "#A98F8B"]
    : ["#E1141A", "#D97706", "#2563EB", "#7C3AED", "#059669", "#7A5E5A"];

  const langs = allocateHundred(data.languages || []);
  const cells = [];
  langs.forEach((l, li) => {
    const fill = paletteOverrides[li % paletteOverrides.length];
    l.displayColor = fill;
    for (let k = 0; k < l.squares; k += 1) {
      cells.push({ fill, langIdx: li });
    }
  });
  while (cells.length < 100) {
    cells.push({ fill: palette.squares[0], langIdx: -1 });
  }

  const gx = 36;
  const gy = 82;
  const step = 22.8;
  const sq = 19;
  const animCss = [];
  const buckets = 20;

  for (let b = 0; b < buckets; b += 1) {
    const s = f1(b * 1.1);
    const e = f1(s + 3.8);
    animCss.push(
      `@keyframes lk${b}{0%,${s}%{opacity:0.08;transform:scale(.45)}${e}%,89%{opacity:1;transform:scale(1)}95%,100%{opacity:0.08;transform:scale(.6)}}`,
      `.l${b}{animation:lk${b} ${CYCLE} ease-out infinite;}`
    );
  }

  const gridRects = [];
  for (let i = 0; i < 100; i += 1) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = f1(gx + c * step);
    const y = f1(gy + r * step);
    const b = Math.min(buckets - 1, Math.floor((i / 100) * buckets));
    gridRects.push(
      `<rect class="sq-pop l${b}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.8" fill="${cells[i].fill}"/>`
    );
  }

  const lx = 294;
  const legendStartY = 104;
  const legendStep = 36;
  let regularText = "1 square = 1% Sample data ";
  let boldText = "LANGUAGES ";

  const legend = langs.map((l, i) => {
    const ly = legendStartY + i * legendStep;
    const s = f1(4 + i * 3.0);
    const e = f1(s + 5.0);
    animCss.push(
      `@keyframes lg${i}{0%,${s}%{opacity:0;transform:translateX(8px)}${e}%,89%{opacity:1;transform:translateX(0)}95%,100%{opacity:0;transform:translateX(4px)}}`,
      `.lg${i}{animation:lg${i} ${CYCLE} ease-out infinite;}`
    );
    const pctStr = `${l.squares}%`;
    boldText += `${l.name} ${pctStr} `;
    return `
      <g class="lg${i}">
        <rect x="${lx}" y="${ly - 12}" width="14" height="14" rx="3.4" fill="${l.displayColor}"/>
        <text x="${lx + 24}" y="${ly}" font-size="14" font-weight="700" class="t-main">${esc(l.name)}</text>
        <text x="${W - 36}" y="${ly}" font-size="14" font-weight="700" text-anchor="end" class="t-muted">${esc(pctStr)}</text>
        <line x1="${lx}" y1="${ly + 14}" x2="${W - 36}" y2="${ly + 14}" stroke="${palette.border}" stroke-width="1" stroke-dasharray="2 4"/>
      </g>`;
  });

  const body = `
  <rect x="30" y="25" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
  <text x="52" y="36" font-size="15" font-weight="700" class="t-main">LANGUAGES</text>
  ${data.sample ? sampleBadge(504, 19, palette) : ""}
  <g>${gridRects.join("")}</g>
  <text x="${f1(gx + (10 * step - (step - sq)) / 2)}" y="${f1(gy + 10 * step + 22)}" font-size="11.5" font-weight="400" text-anchor="middle" class="t-muted">1 square = 1%</text>
  <g>${legend.join("\n")}</g>
`;

  const fontCss = await buildFontCss(regularText, boldText);

  return svgShell({
    width: W,
    height: H,
    title: "Languages — 10x10 breakdown",
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// Card 6: Streak (full year graph + longest streak wave + metrics beside it)
// ---------------------------------------------------------------------------

async function renderStreak(config, data, palette, mode) {
  const W = FULL_W;
  const H = 316;
  const CYCLE = "13s";
  const isDark = mode === "dark";

  const weeks = data.calendar.weeks || [];
  const streaks = data.calendar.streaks || {
    longest: { length: 0, start: null, end: null },
    current: { length: 0, start: null, end: null },
  };
  const lStart = streaks.longest.start;
  const lEnd = streaks.longest.end;

  const gx = 72;
  const gy = 104;
  const step = 15.2;
  const sq = 12.2;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  // Month labels above week columns
  const monthLabels = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const firstDay = week[0];
    if (!firstDay) return;
    const m = Number(firstDay.date.split("-")[1]) - 1;
    if (m !== lastMonth && wi < weeks.length - 1) {
      // Avoid cramming a label on a tiny initial partial month next to the next month
      const nextWeek = weeks[wi + 2]?.[0];
      const nextMonth = nextWeek ? Number(nextWeek.date.split("-")[1]) - 1 : m;
      lastMonth = m;
      if (wi === 0 && nextMonth !== m) return;
      monthLabels.push(
        `<text x="${f1(gx + wi * step)}" y="${gy - 12}" font-size="11" font-weight="400" class="t-muted">${months[m]}</text>`
      );
    }
  });

  // Collect longest streak day order for one-day-at-a-time lighting animation
  const streakOrder = new Map();
  let sIdx = 0;
  for (const w of weeks) {
    for (const d of w) {
      if (lStart && lEnd && d.date >= lStart && d.date <= lEnd && d.count > 0) {
        streakOrder.set(d.date, sIdx);
        sIdx += 1;
      }
    }
  }
  const totalStreakDays = Math.max(1, sIdx);

  const animCss = [];
  const wBuckets = 16;
  for (let b = 0; b < wBuckets; b += 1) {
    const s = f1(b * 1.15);
    const e = f1(s + 3.5);
    animCss.push(
      `@keyframes wk${b}{0%,${s}%{opacity:0;transform:scale(.4)}${e}%,90%{opacity:1;transform:scale(1)}96%,100%{opacity:0;transform:scale(.6)}}`,
      `.w${b}{animation:wk${b} ${CYCLE} ease-out infinite;}`
    );
  }

  const streakColor = isDark ? "#FFE2E2" : "#9A0B10";
  const streakRing = isDark ? "#FF5A5E" : "#E1141A";

  const rects = [];
  weeks.forEach((week, wi) => {
    const wb = Math.min(wBuckets - 1, Math.floor((wi / Math.max(1, weeks.length - 1)) * wBuckets));
    week.forEach((day, di) => {
      const x = f1(gx + wi * step);
      const y = f1(gy + di * step);
      const baseFill = palette.squares[day.level] || palette.squares[0];
      if (streakOrder.has(day.date)) {
        const idx = streakOrder.get(day.date);
        const litStart = f1(26 + (idx / totalStreakDays) * 28);
        const litMid = f1(litStart + 3.0);
        const cls = `st${idx}`;
        // Resting fill highlights the longest streak cleanly even with reduced motion
        animCss.push(
          `@keyframes ${cls}{0%,${f1(Math.max(0, litStart - 4))}%{opacity:0;transform:scale(.65)}${litStart}%{opacity:1;transform:scale(1.18);fill:${streakColor}}${litMid}%,90%{opacity:1;transform:scale(1);fill:${palette.squares[4]}}96%,100%{opacity:0;transform:scale(.7)}}`,
          `.${cls}{animation:${cls} ${CYCLE} ease-out infinite;}`
        );
        rects.push(
          `<rect class="sq-pop w${wb}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.6" fill="${baseFill}"/>`,
          `<rect class="sq-pop ${cls}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.6" fill="${palette.squares[4]}" stroke="${streakRing}" stroke-width="1.4"/>`
        );
      } else {
        rects.push(
          `<rect class="sq-pop w${wb}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.6" fill="${baseFill}"/>`
        );
      }
    });
  });

  // Legend row under the heatmap
  const legY = gy + 7 * step + 28;
  const legSwatches = palette.squares
    .map(
      (col, i) =>
        `<rect x="${gx + 40 + i * 16}" y="${legY - 10}" width="12" height="12" rx="2.4" fill="${col}"/>`
    )
    .join("");

  // Metrics panel on the right
  const mx = 918;
  const mw = 326;
  const firstDate = data.calendar.days[0]?.date || "";
  const lastDate = data.calendar.days[data.calendar.days.length - 1]?.date || "";
  const totalRange =
    firstDate && lastDate
      ? `${formatDateFull(firstDate)} – ${formatDateFull(lastDate)}`
      : "";
  const curRange =
    streaks.current.length > 0
      ? `${formatDateShort(streaks.current.start)} – ${formatDateShort(streaks.current.end)}`
      : "No active streak";
  const longRange =
    streaks.longest.length > 0
      ? `${formatDateShort(streaks.longest.start)} – ${formatDateShort(streaks.longest.end)}`
      : "—";

  animCss.push(
    `@keyframes mfade{0%,12%{opacity:0;transform:translateY(8px)}26%,90%{opacity:1;transform:translateY(0)}96%,100%{opacity:0;transform:translateY(4px)}}`,
    `.mfade{animation:mfade ${CYCLE} ease-out infinite;}`
  );

  const body = `
  <rect x="30" y="25" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
  <text x="52" y="36" font-size="15" font-weight="700" class="t-main">CONTRIBUTIONS &amp; STREAK</text>
  ${data.sample ? sampleBadge(1148, 19, palette) : ""}

  <g>${monthLabels.join("")}</g>
  <text x="${gx - 12}" y="${f1(gy + 1 * step + 10)}" font-size="10.5" text-anchor="end" class="t-muted">Mon</text>
  <text x="${gx - 12}" y="${f1(gy + 3 * step + 10)}" font-size="10.5" text-anchor="end" class="t-muted">Wed</text>
  <text x="${gx - 12}" y="${f1(gy + 5 * step + 10)}" font-size="10.5" text-anchor="end" class="t-muted">Fri</text>
  <g>${rects.join("")}</g>

  <text x="${gx}" y="${legY}" font-size="11" class="t-muted">Less</text>
  ${legSwatches}
  <text x="${gx + 40 + 5 * 16 + 4}" y="${legY}" font-size="11" class="t-muted">More</text>
  <rect x="${gx + 216}" y="${legY - 10}" width="12" height="12" rx="2.4" fill="${palette.squares[4]}" stroke="${streakRing}" stroke-width="1.4"/>
  <text x="${gx + 234}" y="${legY}" font-size="11" class="t-muted">Longest streak</text>

  <line x1="${mx - 22}" y1="68" x2="${mx - 22}" y2="284" stroke="${palette.border}" stroke-width="1"/>

  <g class="mfade">
    <text x="${mx}" y="94" font-size="11.5" font-weight="400" class="t-muted">TOTAL CONTRIBUTIONS</text>
    <text x="${mx}" y="128" font-size="30" font-weight="700" class="t-main">${esc(data.calendar.totalContributions.toLocaleString("en-US"))}</text>
    <text x="${mx}" y="146" font-size="11" font-weight="400" class="t-muted">${esc(totalRange)}</text>

    <line x1="${mx}" y1="164" x2="${mx + mw}" y2="164" stroke="${palette.border}" stroke-width="1"/>

    <text x="${mx}" y="190" font-size="11.5" font-weight="400" class="t-muted">CURRENT STREAK</text>
    <text x="${mx}" y="220" font-size="24" font-weight="700" class="t-main">${streaks.current.length} ${streaks.current.length === 1 ? "day" : "days"}</text>
    <text x="${mx + mw}" y="220" font-size="11.5" font-weight="400" text-anchor="end" class="t-muted">${esc(curRange)}</text>

    <line x1="${mx}" y1="236" x2="${mx + mw}" y2="236" stroke="${palette.border}" stroke-width="1"/>

    <text x="${mx}" y="262" font-size="11.5" font-weight="700" class="t-accent">LONGEST STREAK</text>
    <text x="${mx}" y="292" font-size="24" font-weight="700" class="t-peak">${streaks.longest.length} ${streaks.longest.length === 1 ? "day" : "days"}</text>
    <text x="${mx + mw}" y="292" font-size="11.5" font-weight="400" text-anchor="end" class="t-muted">${esc(longRange)}</text>
  </g>
`;

  const regularText = `Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec Mon Wed Fri Less More Longest streak TOTAL CONTRIBUTIONS CURRENT STREAK Sample data ${totalRange} ${curRange} ${longRange}`;
  const boldText = `CONTRIBUTIONS & STREAK LONGEST STREAK ${data.calendar.totalContributions.toLocaleString("en-US")} ${streaks.current.length} ${streaks.longest.length} days day`;

  const fontCss = await buildFontCss(regularText, boldText);

  return svgShell({
    width: W,
    height: H,
    title: "Contribution graph and streak",
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// Card 7: Projects heading + 4 half-width project cards
// ---------------------------------------------------------------------------

async function renderProjectsHeading(palette) {
  const W = FULL_W;
  const H = 68;
  const CYCLE = "11s";

  const animCss = [
    `@keyframes pbar{0%{opacity:0.25;transform:scale(.7)}12%,86%{opacity:1;transform:scale(1)}94%,100%{opacity:0.25;transform:scale(.7)}}`,
    ...Array.from({ length: 5 }, (_, i) => `.pb${i}{animation:pbar ${CYCLE} ease-in-out ${f1(i * 0.14)}s infinite;}`),
  ];

  const dots = Array.from(
    { length: 5 },
    (_, i) =>
      `<rect class="sq-pop pb${i}" x="${30 + i * 14}" y="28" width="10" height="10" rx="2.5" fill="${palette.squares[Math.min(4, i)]}"/>`
  ).join("");

  const body = `
  ${dots}
  <text x="112" y="39" font-size="15.5" font-weight="700" class="t-main">SELECTED PROJECTS</text>
  <text x="${W - 32}" y="38" font-size="12.5" font-weight="400" text-anchor="end" class="t-muted">click any card to open repository →</text>
`;

  const fontCss = await buildFontCss(
    "click any card to open repository →",
    "SELECTED PROJECTS"
  );

  return svgShell({
    width: W,
    height: H,
    title: "Selected Projects",
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

async function renderProjectCard(project, index, config, palette) {
  const W = HALF_W;
  const H = 196;
  const CYCLE = "12s";
  const langColor =
    config.languageColors?.[project.language] || palette.squares[3];
  const descLines = wrapText(project.description || "", 54, 2);
  const tags = (project.tags || []).slice(0, 3);

  const animCss = [
    `@keyframes pcard${index}{0%,${index * 2}%{opacity:0;transform:translateY(6px)}${index * 2 + 12}%,89%{opacity:1;transform:translateY(0)}95%,100%{opacity:0;transform:translateY(4px)}}`,
    `.pc${index}{animation:pcard${index} ${CYCLE} ease-out infinite;}`,
    ...Array.from(
      { length: 4 },
      (_, i) =>
        `@keyframes pd${index}_${i}{0%,${f1(i * 2.5)}%${"{opacity:0.2;transform:scale(.6)}"}${f1(i * 2.5 + 8)}%,88%{opacity:1;transform:scale(1)}95%,100%{opacity:0.2;transform:scale(.6)}}.pd${index}_${i}{animation:pd${index}_${i} ${CYCLE} ease-out infinite;}`
    ),
  ];

  // Top-right 4-square accent strip
  const strip = Array.from(
    { length: 4 },
    (_, i) =>
      `<rect class="sq-pop pd${index}_${i}" x="${W - 30 - (3 - i) * 10}" y="170" width="7" height="7" rx="1.8" fill="${palette.squares[i + 1]}"/>`
  ).join("");

  let tagX = 30;
  const tagNodes = tags.map((tag) => {
    const tw = Math.max(54, tag.length * 7.4 + 22);
    const node = `
      <rect x="${f1(tagX)}" y="152" width="${f1(tw)}" height="25" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
      <text x="${f1(tagX + tw / 2)}" y="168.5" font-size="11.5" font-weight="400" text-anchor="middle" class="t-muted">${esc(tag)}</text>`;
    tagX += tw + 8;
    return node;
  });

  const body = `
  <g class="pc${index}">
    <rect x="30" y="29" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="50" y="40" font-size="17" font-weight="700" class="t-main">${esc(project.name)}</text>

    <circle cx="${W - 30 - (project.language || "").length * 7.5 - 12}" cy="35" r="5" fill="${langColor}"/>
    <text x="${W - 30}" y="39" font-size="12.5" font-weight="400" text-anchor="end" class="t-muted">${esc(project.language || "")}</text>

    <line x1="30" y1="58" x2="${W - 30}" y2="58" stroke="${palette.border}" stroke-width="1"/>

    ${descLines
      .map(
        (line, li) =>
          `<text x="30" y="${88 + li * 24}" font-size="13.8" font-weight="400" class="t-main">${esc(line)}</text>`
      )
      .join("\n")}

    <g>${tagNodes.join("")}</g>
    ${strip}
  </g>
`;

  const regularText = `${descLines.join(" ")} ${project.language || ""} ${tags.join(" ")}`;
  const boldText = project.name || "";
  const fontCss = await buildFontCss(regularText, boldText);

  return svgShell({
    width: W,
    height: H,
    title: `${project.name} — ${project.description}`,
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// Card 8: Link button card (300 x 88)
// ---------------------------------------------------------------------------

async function renderLinkCard(link, index, palette) {
  const W = LINK_W;
  const H = 88;
  const CYCLE = "12s";

  const animCss = [
    `@keyframes lnk${index}{0%,${f1(index * 2.5)}%{opacity:0.35;transform:scale(.92)}${f1(index * 2.5 + 10)}%,89%{opacity:1;transform:scale(1)}95%,100%{opacity:0.35;transform:scale(.92)}}`,
    `.ln${index}{animation:lnk${index} ${CYCLE} ease-out infinite;}`,
    ...Array.from(
      { length: 3 },
      (_, i) =>
        `@keyframes ld${index}_${i}{0%,${f1(index * 2 + i * 2.5)}%{opacity:0.2;transform:scale(.6)}${f1(index * 2 + i * 2.5 + 6)}%,88%{opacity:1;transform:scale(1)}95%,100%{opacity:0.2;transform:scale(.6)}}.ld${index}_${i}{animation:ld${index}_${i} ${CYCLE} ease-out infinite;}`
    ),
  ];

  const dots = Array.from(
    { length: 3 },
    (_, i) =>
      `<rect class="sq-pop ld${index}_${i}" x="${W - 26}" y="${28 + i * 11}" width="7" height="7" rx="1.8" fill="${palette.squares[i + 2]}"/>`
  ).join("");

  const handle =
    String(link.handle || "").length > 20
      ? String(link.handle).slice(0, 19) + "…"
      : String(link.handle || "");

  const body = `
  <g class="tile-flip ln${index}">
    <rect x="20" y="20" width="48" height="48" rx="11" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
    ${renderIcon(link.icon, 32, 32, 24, palette.squares[3])}
    <text x="82" y="40" font-size="15.5" font-weight="700" class="t-main">${esc(link.label)}</text>
    <text x="82" y="59" font-size="11.5" font-weight="400" class="t-muted">${esc(handle)}</text>
    ${dots}
  </g>
`;

  const fontCss = await buildFontCss(handle, link.label || "");

  return svgShell({
    width: W,
    height: H,
    title: `${link.label} — ${link.handle}`,
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// Card 9: Footer ("git push origin main", bar of squares, "Everything up-to-date")
// ---------------------------------------------------------------------------

async function renderFooter(palette) {
  const W = FULL_W;
  const H = 96;
  const CYCLE = "11s";
  const count = 36;
  const step = 18.2;
  const sq = 13.8;
  const barX = 326;
  const barY = 41;

  const animCss = [];
  const squares = [];

  for (let i = 0; i < count; i += 1) {
    const start = f1(4 + (i / count) * 24);
    const mid = f1(start + 3.0);
    const fill =
      i === count - 1
        ? palette.squares[4]
        : palette.squares[Math.min(4, 1 + Math.floor((i / count) * 4))];
    animCss.push(
      `@keyframes fsq${i}{0%,${start}%{fill:${palette.squares[0]};transform:scale(.85)}${mid}%,90%{fill:${fill};transform:scale(1)}96%,100%{fill:${palette.squares[0]};transform:scale(.85)}}`,
      `.fs${i}{animation:fsq${i} ${CYCLE} ease-out infinite;}`
    );
    squares.push(
      `<rect class="sq-pop fs${i}" x="${f1(barX + i * step)}" y="${barY}" width="${sq}" height="${sq}" rx="3.2" fill="${fill}"/>`
    );
  }

  animCss.push(
    `@keyframes fdone{0%,28%{opacity:0;transform:translateX(-6px)}36%,90%{opacity:1;transform:translateX(0)}96%,100%{opacity:0;transform:translateX(4px)}}`,
    `.fdone{animation:fdone ${CYCLE} ease-out infinite;}`
  );

  const body = `
  <rect x="30" y="42" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
  <text x="52" y="53" font-size="14.5" font-weight="700" class="t-main">$ git push origin main</text>
  <g>${squares.join("")}</g>
  <g class="fdone">
    <rect x="1024" y="34" width="224" height="28" rx="8" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
    <rect x="1040" y="44" width="8" height="8" rx="2" fill="${palette.squares[4]}"/>
    <text x="1148" y="52.5" font-size="13" font-weight="700" text-anchor="middle" class="t-accent">Everything up-to-date</text>
  </g>
`;

  const fontCss = await buildFontCss("", "$ git push origin main Everything up-to-date");

  return svgShell({
    width: W,
    height: H,
    title: "git push origin main — Everything up-to-date",
    palette,
    fontCss,
    animCss: animCss.join("\n"),
    body,
  });
}

// ---------------------------------------------------------------------------
// README.md generator (<picture> light/dark switches, exact widths, alt text)
// ---------------------------------------------------------------------------

function pictureTag(name, alt, width) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" /><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" /><img alt="${esc(alt)}" src="profile/cards/${name}-light.svg" width="${width}" /></picture>`;
}

function buildReadme(config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const projPair = (a, b, ia, ib) => {
    const parts = [];
    if (a) parts.push(`<a href="${esc(a.url)}">${pictureTag(`project-${ia}`, `${a.name}: ${a.description}`, "49%")}</a>`);
    if (b) parts.push(`<a href="${esc(b.url)}">${pictureTag(`project-${ib}`, `${b.name}: ${b.description}`, "49%")}</a>`);
    return `<p align="center">\n  ${parts.join("\n  ")}\n</p>`;
  };

  const linkRow = links
    .map(
      (link, i) =>
        `<a href="${esc(link.url)}">${pictureTag(`link-${i + 1}`, `${link.label} (${link.handle})`, "23%")}</a>`
    )
    .join("\n  ");

  return `<!-- Generated by profile/render.mjs — edit profile/config.json to customize -->

<p align="center">
  ${pictureTag("header", `${config.fullName || config.username} — ${config.role}`, "100%")}
</p>

<p align="center">
  ${pictureTag("about", "About me shown as a git log graph", "100%")}
</p>

<p align="center">
  ${pictureTag("stack", "Tech stack grid", "100%")}
</p>

<p align="center">
  ${pictureTag("stats", "GitHub statistics as stacked blocks", "49%")}
  ${pictureTag("languages", "Programming languages 10x10 breakdown", "49%")}
</p>

<p align="center">
  ${pictureTag("streak", "Annual contribution calendar and streak stats", "100%")}
</p>

<p align="center">
  ${pictureTag("projects-heading", "Selected projects heading", "100%")}
</p>

${projPair(projects[0], projects[1], 1, 2)}

${projPair(projects[2], projects[3], 3, 4)}

<p align="center">
  ${linkRow}
</p>

<p align="center">
  ${pictureTag("footer", "git push origin main — Everything up-to-date", "100%")}
</p>
`;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const data = await loadData(config);
  const portrait = await loadPortraitGrid(config);

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const written = [];
  for (const mode of ["light", "dark"]) {
    const palette = config.colors[mode];
    const outputs = [
      ["header", await renderHeader(config, palette, mode, portrait)],
      ["about", await renderAbout(config, palette)],
      ["stack", await renderStack(config, palette)],
      ["stats", await renderStats(config, data, palette)],
      ["languages", await renderLanguages(config, data, palette, mode)],
      ["streak", await renderStreak(config, data, palette, mode)],
      ["projects-heading", await renderProjectsHeading(palette)],
      ["footer", await renderFooter(palette)],
    ];

    const projects = (config.projects || []).slice(0, 4);
    for (let i = 0; i < projects.length; i += 1) {
      outputs.push([
        `project-${i + 1}`,
        await renderProjectCard(projects[i], i, config, palette),
      ]);
    }

    const links = (config.links || []).slice(0, 4);
    for (let i = 0; i < links.length; i += 1) {
      outputs.push([`link-${i + 1}`, await renderLinkCard(links[i], i, palette)]);
    }

    for (const [name, svg] of outputs) {
      const outPath = path.join(CARDS_DIR, `${name}-${mode}.svg`);
      await fs.writeFile(outPath, svg, "utf8");
      written.push(`${name}-${mode}.svg`);
    }
  }

  await fs.writeFile(README_PATH, buildReadme(config), "utf8");

  console.log(
    `Rendered ${written.length} SVG cards (${data.sample ? "sample data" : "real GitHub data"}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
