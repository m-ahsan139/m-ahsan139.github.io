import faces from "./faces.json";
import { harmonic, grow } from "./inpaint.js";

export const FACES = faces;
export const families = (ur) => [...new Set(FACES.filter((f) => !!f.ur === !!ur).map((f) => f.name))];
export const isUrdu = (s) => /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufefc]/.test(s);
const loaded = new Map();
export function loadFace(f) {
  const k = `${f.name}|${f.w}|${f.s}`;
  if (!loaded.has(k)) loaded.set(k, new FontFace(f.name, `url(/fonts/${f.f})`, { weight: String(f.w), style: f.s }).load().then((x) => { document.fonts.add(x); return true; }).catch(() => { loaded.delete(k); return false; }));
  return loaded.get(k);
}
export const loadFamily = (name) => Promise.all(FACES.filter((f) => f.name === name).map(loadFace));
/** The closest weight and slant this family really has. */
export function snap(name, w, s) {
  const own = FACES.filter((f) => f.name === name); if (!own.length) return { w, s };
  const pool = own.some((f) => f.s === s) ? own.filter((f) => f.s === s) : own;
  const f = pool.reduce((a, b) => (Math.abs(b.w - w) < Math.abs(a.w - w) ? b : a)); return { w: f.w, s: f.s };
}

export const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const pen = canvas(8, 8).getContext("2d", { willReadFrequently: true });
export const fontOf = (o) => `${o.italic ? "italic " : ""}${o.weight} ${o.size}px "${o.family}", "Noto Nastaliq Urdu", sans-serif`;

function lineWidth(c, s, sp) { const m = c.measureText(s).width; return sp && !isUrdu(s) ? m + sp * Math.max(0, [...s].length - 1) : m; }
export function measure(o) {
  pen.font = fontOf(o); const lines = o.text.split("\n"), lead = o.size * (isUrdu(o.text) ? 2 : 1.2);
  const m = pen.measureText(o.text.trim() ? lines[0] || "x" : "x");
  const w = Math.max(o.size * 0.4, ...lines.map((l) => lineWidth(pen, l, o.spacing))) * o.stretch;
  const up = Math.max(m.actualBoundingBoxAscent, o.size * (isUrdu(o.text) ? 1.25 : 0.7)), down = Math.max(pen.measureText(lines.at(-1) || "x").actualBoundingBoxDescent, o.size * 0.2);
  const left = o.align === "center" ? -w / 2 : o.align === "right" ? -w : 0;
  return { x: left, y: -up, w, h: up + down + lead * (lines.length - 1), lead };
}
export function drawText(c, o) {
  c.save(); c.translate(o.x, o.y); c.rotate(o.angle); c.globalAlpha = o.opacity;
  if (o.soft && "filter" in c) c.filter = `blur(${o.soft}px)`;
  c.scale(o.stretch, 1); c.font = fontOf(o); c.textBaseline = "alphabetic"; c.lineJoin = "round"; c.textAlign = "left";
  const { lead } = measure(o);
  o.text.split("\n").forEach((line, i) => {
    const w = lineWidth(c, line, o.spacing), x0 = o.align === "center" ? -w / 2 : o.align === "right" ? -w : 0, y = i * lead;
    const put = (fn) => { if (!o.spacing || isUrdu(line)) return fn(line, x0, y); let s = ""; [...line].forEach((ch, k) => { const before = c.measureText(s + ch).width - c.measureText(ch).width; fn(ch, x0 + before + k * o.spacing, y); s += ch; }); };
    if (o.shadow) { c.save(); c.shadowColor = "rgba(0,0,0,.55)"; const k = c.getTransform().a || 1; c.shadowBlur = o.size * 0.12 * k; c.shadowOffsetY = o.size * 0.05 * k; c.fillStyle = o.color; put((s, x, yy) => c.fillText(s, x, yy)); c.restore(); }
    if (o.outline) { c.strokeStyle = o.outlineColor; c.lineWidth = o.outline * 2; put((s, x, yy) => c.strokeText(s, x, yy)); }
    c.fillStyle = o.color; put((s, x, yy) => c.fillText(s, x, yy));
  });
  c.restore();
}

/**
 * Separates printed letters from what is behind them inside a box.
 * Gives the pixels to remove, the ink colour, and how solid each pixel of ink is.
 */
export function analyse(base, box, angle = box.angle || 0) {
  if (angle) { const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle)), W = box.w * c + box.h * s, H = box.w * s + box.h * c; box = { x: box.x + (box.w - W) / 2, y: box.y + (box.h - H) / 2, w: W, h: H, th: box.h }; }
  const pad = Math.max(3, Math.round(Math.min(box.th ?? box.h, box.w) * 0.14));
  const x = Math.max(0, Math.floor(box.x - pad)), y = Math.max(0, Math.floor(box.y - pad));
  const w = Math.min(base.width, Math.ceil(box.x + box.w + pad)) - x, h = Math.min(base.height, Math.ceil(box.y + box.h + pad)) - y;
  const img = base.getContext("2d", { willReadFrequently: true }).getImageData(x, y, w, h), d = img.data, n = w * h;
  // What the background would be, carried in from the box's edge. Edge pixels that belong to other letters are ignored.
  const edge = []; const band = 2;
  for (let i = 0; i < n; i++) { const px = i % w, py = (i / w) | 0; if (px < band || py < band || px >= w - band || py >= h - band) edge.push(i); }
  const med = [0, 1, 2].map((c) => median(edge.map((i) => d[i * 4 + c])));
  const cell = Math.max(24, h), local = new Map();
  for (const i of edge) { const k = ((i % w) / cell | 0) + ":" + (((i / w) | 0) / cell | 0); (local.get(k) ?? local.set(k, []).get(k)).push(i); }
  const hole = new Uint8Array(n).fill(1);
  for (const list of local.values()) { const m = [0, 1, 2].map((c) => median(list.map((i) => d[i * 4 + c]))); for (const i of list) if (gap(d, i, m) < 34 || (list.length < 12 && gap(d, i, med) < 60)) hole[i] = 0; }
  if (hole.every((v) => v)) for (const i of edge) hole[i] = 0;
  const bg = harmonic(d, w, h, hole);
  const diff = new Float32Array(n); for (let i = 0; i < n; i++) diff[i] = Math.hypot(d[i * 4] - bg[i * 4], d[i * 4 + 1] - bg[i * 4 + 1], d[i * 4 + 2] - bg[i * 4 + 2]);
  const cut = Math.max(16, otsu(diff)), core = [];
  const rough = new Uint8Array(n); let count = 0;
  for (let i = 0; i < n; i++) { if (diff[i] > Math.max(14, cut * 0.45)) { rough[i] = 1; count++; } if (diff[i] > cut) core.push(i); }
  core.sort((a, b) => diff[b] - diff[a]);
  const strong = core.slice((core.length * 0.05) | 0, Math.max(4, (core.length * 0.55) | 0));
  const ink = strong.length ? [0, 1, 2].map((c) => median(strong.map((i) => d[i * 4 + c]))) : [20, 20, 20];
  const alpha = new Float32Array(n);
  for (let i = 0; i < n; i++) { const far = Math.hypot(ink[0] - bg[i * 4], ink[1] - bg[i * 4 + 1], ink[2] - bg[i * 4 + 2]); alpha[i] = Math.max(0, 1 - gap(d, i, ink) / Math.max(48, far)); }
  // On a busy background only pixels that share the ink colour count as letters.
  let inkArea = 0; for (const v of alpha) if (v > 0.55) inkArea++;
  const busy = count > inkArea * 1.8; if (busy) { count = 0; for (let i = 0; i < n; i++) { alpha[i] = Math.min(1, Math.max(0, (alpha[i] - 0.42) / 0.5)); rough[i] = alpha[i] > 0.04 ? 1 : 0; count += rough[i]; } }
  let mask = grow(rough, w, h, Math.max(busy ? 3 : 2, Math.round((box.th ?? box.h) * 0.05)));
  const messy = count > n * 0.72 || core.length < 6;
  if (messy) { mask = new Uint8Array(n); for (let i = 0; i < n; i++) { const px = i % w + x, py = ((i / w) | 0) + y; if (px >= box.x && py >= box.y && px <= box.x + box.w && py <= box.y + box.h) mask[i] = 1; } }
  const res = { x, y, w, h, mask, alpha, ink: `#${ink.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`, messy };
  // Leave alone whatever stands beside the words, such as a drawing next to them.
  const u = messy ? null : upright(res, angle);
  if (u) {
    const m = Math.max(4, (u.b - u.t) * 0.22), c = Math.cos(-angle), s = Math.sin(-angle);
    for (let i = 0; i < n; i++) { if (!mask[i]) continue; const dx = i % w - w / 2, dy = ((i / w) | 0) - h / 2, px = dx * c - dy * s + w / 2, py = dx * s + dy * c + h / 2; if (px < u.l - m || px > u.r + m || py < u.t - m || py > u.b + m) mask[i] = 0; }
    const ox = (u.l + u.r) / 2 - w / 2, oy = (u.t + u.b) / 2 - h / 2, C = Math.cos(angle), Z = Math.sin(angle); res.tight = { w: u.r - u.l, h: u.b - u.t, x: x + w / 2 + ox * C - oy * Z - (u.r - u.l) / 2, y: y + h / 2 + ox * Z + oy * C - (u.b - u.t) / 2 };
  }
  return res;
}
/** Shrinks a found line to the letters themselves. */
export function tighten(base, l) {
  const t = analyse(base, l).tight; if (!t || t.h < l.h * 0.3 || t.w < l.w * 0.4) return l;
  return { ...l, ...t, words: l.words?.map((q) => { const x = Math.max(q.x, t.x), r = Math.min(q.x + q.w, t.x + t.w); return Math.abs(l.angle) < 0.01 && r - x > 4 ? { ...q, x, w: r - x, y: Math.max(q.y, t.y), h: Math.min(q.y + q.h, t.y + t.h) - Math.max(q.y, t.y) } : q; }) };
}
const gap = (d, i, m) => Math.hypot(d[i * 4] - m[0], d[i * 4 + 1] - m[1], d[i * 4 + 2] - m[2]);
const median = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1] ?? 0; };
function otsu(v) {
  const H = new Float32Array(256); for (const x of v) H[Math.min(255, x | 0)]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * H[i];
  let wB = 0, sB = 0, best = 0, at = 40; for (let i = 0; i < 256; i++) { wB += H[i]; if (!wB) continue; const wF = v.length - wB; if (!wF) break; sB += i * H[i]; const k = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (k > best) { best = k; at = i; } }
  return at;
}

/** Black letters on white, which is the easiest thing to read. */
export function clean(a) { const c = canvas(a.w, a.h), g = c.getContext("2d"), o = g.createImageData(a.w, a.h); for (let i = 0; i < a.w * a.h; i++) { const v = 255 - a.alpha[i] * 255; o.data.set([v, v, v, 255], i * 4); } g.putImageData(o, 0, 0); const k = Math.min(6, Math.max(1, 60 / a.h)), b = canvas(a.w * k + 40, a.h * k + 40), q = b.getContext("2d"); q.fillStyle = "#fff"; q.fillRect(0, 0, b.width, b.height); q.imageSmoothingQuality = "high"; q.drawImage(c, 20, 20, a.w * k, a.h * k); return b; }

/** Turns the ink upright, then finds its exact edges. */
function upright(a, angle) {
  let { w, h, alpha } = a;
  if (Math.abs(angle) > 0.008) {
    const c = canvas(w, h), g = c.getContext("2d"), o = g.createImageData(w, h); for (let i = 0; i < w * h; i++) o.data.set([0, 0, 0, alpha[i] * 255], i * 4); g.putImageData(o, 0, 0);
    const r = canvas(w, h), q = r.getContext("2d", { willReadFrequently: true }); q.translate(w / 2, h / 2); q.rotate(-angle); q.drawImage(c, -w / 2, -h / 2);
    const e = q.getImageData(0, 0, w, h).data; alpha = new Float32Array(w * h); for (let i = 0; i < w * h; i++) alpha[i] = e[i * 4 + 3] / 255;
  }
  // Ink that touches the frame belongs to a neighbour. Tiny specks are noise.
  const seen = new Uint8Array(w * h), keep = new Uint8Array(w * h), parts = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || alpha[i] < 0.45) continue;
    const q = [i]; seen[i] = 1; let edge = 0;
    for (let k = 0; k < q.length; k++) { const j = q[k], x = j % w, y = (j / w) | 0; if (!y || y === h - 1) edge++; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, t = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[t] && alpha[t] >= 0.45) { seen[t] = 1; q.push(t); } } }
    if (q.length < Math.max(3, h * h * 0.002) || edge) continue;
    let t = h, b = 0, l = w, r = 0; for (const j of q) { const x = j % w, y = (j / w) | 0; t = Math.min(t, y); b = Math.max(b, y); l = Math.min(l, x); r = Math.max(r, x); } let peak = 0; for (const j of q) peak = Math.max(peak, alpha[j]); let solid = 0; for (const j of q) if (alpha[j] > 0.72) solid++; parts.push({ q, t, b, l, r, n: q.length, peak: solid > q.length * 0.18 ? peak : 0 });
  }
  // Real letters stand together on one line. Small marks count only when they sit right by them, like the dot on an i.
  // Weighted middle height: half of all the ink's width belongs to letters at least this tall.
  const by = parts.map((p) => ({ s: p.b - p.t + 1, w: Math.min(p.r - p.l + 1, (p.b - p.t + 1) * 6) })).sort((p, q) => q.s - p.s), sumW = by.reduce((s, p) => s + p.w, 0); let run = 0, half = 0; for (const p of by) { run += p.w; if (run >= sumW * 0.5) { half = p.s; break; } }
  const many = parts.length > 4, tall = Math.max(...by.filter((p) => !many || p.s <= half * 2.7).map((p) => p.s), 0), big = parts.filter((p) => { const s = p.b - p.t + 1; return s > tall * 0.38 && s <= tall && p.peak > 0.72; }), mid = big.map((p) => (p.t + p.b) / 2).sort((p, q) => p - q)[big.length >> 1];
  const main = big.filter((p) => p.t < mid + tall * 0.2 && p.b > mid - tall * 0.2), L0 = Math.min(...main.map((p) => p.l)), R0 = Math.max(...main.map((p) => p.r)), T0 = Math.min(...main.map((p) => p.t)), B0 = Math.max(...main.map((p) => p.b)), area = main.map((p) => p.n).sort((p, q) => p - q)[main.length >> 1] ?? 0;
  for (const p of parts) if (main.includes(p) || (p.peak > 0.72 && p.n > area * 0.05 && p.l >= L0 - tall * 0.3 && p.r <= R0 + tall * 0.3 && p.t > T0 - tall * 0.35 && p.b < B0 + tall * 0.12)) for (const j of p.q) keep[j] = 1;
  let l = w, t = h, r = -1, b = -1; for (let i = 0; i < w * h; i++) if (keep[i]) { const x = i % w, y = (i / w) | 0; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r < 0) return null;
  // Soft edges tell where the letter really ends, to a part of a pixel.
  const peak = (x0, x1, y0, y1) => { let m = 0; for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) m = Math.max(m, alpha[y * w + x]); return m; };
  const L = l + 1 - peak(l, l, t, b) - peak(l - 1, l - 1, t, b) * 0.9, T = t + 1 - peak(l, r, t, t) - peak(l, r, t - 1, t - 1) * 0.9, Rr = r + peak(r, r, t, b) + peak(r + 1, r + 1, t, b) * 0.9, B = b + peak(l, r, b, b) + peak(l, r, b + 1, b + 1) * 0.9;
  return { alpha, keep, w, h, l: L, t: T, r: Rr, b: B };
}

const inkBox = (font, text) => { pen.font = font; const m = pen.measureText(text); return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }; };

/** Tries every font on the same words and ranks them by how well the shapes cover the original ink. */
export async function matchFont(a, text, angle, extra = []) {
  const u = upright(a, angle), ur = isUrdu(text); if (!u || !text.trim()) return null;
  const tw = u.r - u.l, th = u.b - u.t; if (tw < 3 || th < 3) return null;
  const pool = [...FACES.filter((f) => !!f.ur === ur), ...extra]; await Promise.all(pool.filter((f) => f.f).map(loadFace));
  const H = Math.round(Math.min(56, Math.max(24, th))), W = Math.max(4, Math.min(1400, Math.round(H * tw / th)));
  const src = canvas(u.w, u.h), sg = src.getContext("2d"), si = sg.createImageData(u.w, u.h); for (let i = 0; i < u.w * u.h; i++) si.data[i * 4 + 3] = u.alpha[i] * 255; sg.putImageData(si, 0, 0);
  const t = canvas(W, H), g = t.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high";
  g.drawImage(src, u.l, u.t, tw, th, 0, 0, W, H); const A = plane(g, W, H);
  // Drawn at the size of the original first, so both have the same softness.
  const N = th < H ? canvas(tw, th) : canvas(W, H), n = N.getContext("2d");
  const list = [];
  for (const f of pool) {
    const k = inkBox(`${f.s === "italic" ? "italic " : ""}${f.w} 200px "${f.name}"`, text), kw = k.r - k.l, kh = k.a + k.d; if (kw < 1 || kh < 1) continue;
    const size = 200 * th / kh, ratio = tw / (kw * th / kh);
    n.clearRect(0, 0, N.width, N.height); n.save(); n.scale(N.width / kw, N.height / kh); n.font = `${f.s === "italic" ? "italic " : ""}${f.w} 200px "${f.name}"`; n.fillStyle = "#000"; n.fillText(text, -k.l, k.a); n.restore();
    g.clearRect(0, 0, W, H); g.drawImage(N, 0, 0, W, H);
    const B = plane(g, W, H); let dif = 0, sum = 0; for (let i = 0; i < A.length; i++) { dif += Math.abs(A[i] - B[i]); sum += A[i] + B[i]; }
    list.push({ f, size, ratio, score: dif / (sum || 1) + 0.35 * Math.abs(Math.log(ratio)) });
  }
  list.sort((p, q) => p.score - q.score); if (!list.length) return null;
  return { text, list, place: (f) => place(u, a, text, f, angle), score: list[0].score };
}
const plane = (g, W, H) => { const d = g.getImageData(0, 0, W, H).data, o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] / 255; return o; };

/** Size, spacing and position that put these words exactly over the old ones. */
function place(u, a, text, f, angle) {
  const css = (s) => `${f.s === "italic" ? "italic " : ""}${f.w} ${s}px "${f.name}"`, k = inkBox(css(200), text);
  const size = 200 * (u.b - u.t) / (k.a + k.d), z = size / 200, n = [...text].length, ur = isUrdu(text);
  const left = (u.r - u.l) - (k.r - k.l) * z; let spacing = 0, stretch = 1;
  if (!ur && n > 1 && Math.abs(left / (n - 1)) < size * 0.22) spacing = Math.abs(left / (n - 1)) < size * 0.004 ? 0 : left / (n - 1); else stretch = (u.r - u.l) / ((k.r - k.l) * z);
  // From the turned box back to the picture
  const px = u.l - k.l * z * stretch - u.w / 2, py = u.t + k.a * z - u.h / 2, c = Math.cos(angle), s = Math.sin(angle);
  return { family: f.name, weight: f.w, italic: f.s === "italic", size, spacing, stretch, x: a.x + u.w / 2 + px * c - py * s, y: a.y + u.h / 2 + px * s + py * c };
}
