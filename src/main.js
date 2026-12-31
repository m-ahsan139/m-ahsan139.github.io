import "./style.css";
import { createElement as icon, Type, Eraser, Lasso, Stamp, Brush, Crop, Undo2, Redo2, Eye, Minus, Plus, AlignLeft, AlignCenter, AlignRight, Bold, Italic, Pipette, RotateCcw, RotateCw } from "lucide";
import { analyse, canvas, clean, drawText, families, isUrdu, loadFace, loadFamily, matchFont, measure, snap, tighten, FACES } from "./text.js";
import { readLines, readOne } from "./ocr.js";
import { makeSample } from "./sample.js";

const $ = (s) => document.querySelector(s), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ico = (i) => icon(i).outerHTML, view = $("#view"), g = view.getContext("2d"), stage = $("#stage"), panel = $("#panel");
const coarse = matchMedia("(pointer: coarse)").matches;

let base, first, name = "picture", S = { objs: [], lines: [] }, sel = null, tool = "text", V = { k: 1, x: 0, y: 0 }, hist = [], at = 0, dirty = false, epoch = 0;
const opt = { size: 40, soft: 40, color: "#d93025", brush: 24, by: "line", lang: "eng", mode: "brush", keep: false, ratio: 0, from: null, picking: false };
const adj = { b: 0, c: 0, s: 0, w: 0 };
let live = null, crop = null, comparing = false, draft = null, extra = [], jobs = 0, fresh = null;

const TOOLS = [["text", "Text", Type], ["erase", "Remove", Eraser], ["move", "Move", Lasso], ["clone", "Copy", Stamp], ["paint", "Paint", Brush], ["picture", "Picture", Crop]];
$("#tools").innerHTML = TOOLS.map(([id, label, i]) => `<button data-t="${id}">${ico(i)}${label}</button>`).join("");
$("#undo").innerHTML = ico(Undo2); $("#redo").innerHTML = ico(Redo2); $("#compare").innerHTML = ico(Eye); $("[data-z=out]").innerHTML = ico(Minus); $("[data-z=in]").innerHTML = ico(Plus);

// ---------------------------------------------------------------- background work
const wk = new Worker(new URL("./worker.js", import.meta.url), { type: "module" }), waiting = new Map(); let jobId = 0;
wk.onmessage = ({ data }) => { const w = waiting.get(data.id); if (data.out) { waiting.delete(data.id); w.ok(data.out); } };
wk.onerror = (e) => { for (const w of waiting.values()) w.no(e); waiting.clear(); };
const fillJob = (rgba, w, h, mask) => new Promise((ok, no) => { const id = ++jobId; waiting.set(id, { ok, no }); wk.postMessage({ id, rgba, w, h, mask }); });
async function busy(text, fn) { jobs++; $("#busy").hidden = false; $("#busy p").textContent = text; try { return await fn(); } finally { if (!--jobs) $("#busy").hidden = true; } }
let hintTimer; function hint(t, ms = 0) { clearTimeout(hintTimer); $("#hint").textContent = t; if (ms) hintTimer = setTimeout(() => ($("#hint").textContent = ""), ms); }

/** Fills the marked pixels and returns the change, without touching history. */
async function fillMask(m) {
  let l = m.w, t = m.h, r = 0, b = 0, any = false;
  for (let i = 0; i < m.mask.length; i++) if (m.mask[i]) { const x = i % m.w, y = (i / m.w) | 0; any = true; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  if (!any) return null;
  l += m.x; r += m.x; t += m.y; b += m.y;
  const pad = Math.max(48, Math.min(420, Math.round(Math.max(Math.min(r - l, b - t) * 1.6, Math.max(r - l, b - t) * 0.5))));
  const x = Math.max(0, l - pad), y = Math.max(0, t - pad), w = Math.min(base.width, r + pad) - x, h = Math.min(base.height, b + pad) - y;
  const before = ctx(base).getImageData(x, y, w, h), mask = new Uint8Array(w * h);
  for (let i = 0; i < m.mask.length; i++) if (m.mask[i]) { const px = i % m.w + m.x - x, py = ((i / m.w) | 0) + m.y - y; if (px >= 0 && py >= 0 && px < w && py < h) mask[py * w + px] = 1; }
  if (mask.every((v) => v)) throw new Error("whole");
  const out = await fillJob(before.data, w, h, mask);
  return { x, y, before, after: new ImageData(out, w, h) };
}
const ctx = (c) => c.getContext("2d", { willReadFrequently: true });

// ---------------------------------------------------------------- history
function push(e) {
  const last = hist[at - 1], now = Date.now();
  if (e.key && last?.key === e.key && now - last.time < 1200 && at === hist.length) { last.after = e.after; last.time = now; }
  else { hist.length = at; hist.push({ ...e, time: now }); at++; let full = 0; for (let i = hist.length - 1; i >= 0; i--) if (hist[i].full && ++full > (coarse ? 3 : 8)) { hist.splice(0, i + 1); at -= i + 1; break; } if (hist.length > 60) { hist.shift(); at--; } }
  S = e.after; dirty = true; sync();
}
const apply = (e, back) => { if (e.patch) ctx(base).putImageData(back ? e.patch.before : e.patch.after, e.patch.x, e.patch.y); if (e.full) base = back ? e.full.before : e.full.after; S = back ? e.before : e.after; if (!S.objs.some((o) => o.id === sel)) sel = null; };
function undo() { if (jobs) return; if (live) return stopLive(); fresh = null; if (at) { const w = base.width, h = base.height; apply(hist[--at], true); if (w !== base.width || h !== base.height) fit(); } sync(); renderPanel(); }
function redo() { if (jobs) return; if (at < hist.length) { const w = base.width, h = base.height; apply(hist[at++], false); if (w !== base.width || h !== base.height) fit(); } sync(); renderPanel(); }
function sync() { $("#undo").disabled = !at && !live; $("#redo").disabled = at >= hist.length; draw(); }
function patched(patch, after, extraEntry = {}) { ctx(base).putImageData(patch.after, patch.x, patch.y); push({ before: S, after, patch, ...extraEntry }); }
const cur = () => S.objs.find((o) => o.id === sel) ?? null;
function edit(p, key) { const o = cur(); if (!o) return; push({ before: S, after: { ...S, objs: S.objs.map((q) => (q === o ? { ...o, ...p } : q)) }, key: key && `${o.id}:${key}` }); }
/** Fixes everything into one flat picture. */
function flat() { const c = canvas(base.width, base.height), q = ctx(c); q.drawImage(base, 0, 0); for (const o of S.objs) drawObj(q, o); return c; }
function setFull(c, after = { objs: [], lines: [] }) { const before = base; base = c; push({ before: S, after, full: { before, after: c } }); }

// ---------------------------------------------------------------- drawing
function drawObj(c, o) {
  if (o.type === "text") return drawText(c, o);
  c.save(); c.translate(o.x, o.y); c.rotate(o.angle); c.scale(o.scale * (o.flip ? -1 : 1), o.scale); c.globalAlpha = o.opacity; c.imageSmoothingQuality = "high"; c.drawImage(o.img, -o.img.width / 2, -o.img.height / 2); c.restore();
}
const bounds = (o) => (o.type === "text" ? measure(o) : { x: -o.img.width / 2 * o.scale, y: -o.img.height / 2 * o.scale, w: o.img.width * o.scale, h: o.img.height * o.scale });
const toLocal = (o, p) => { const dx = p.x - o.x, dy = p.y - o.y, c = Math.cos(-o.angle), s = Math.sin(-o.angle); return { x: dx * c - dy * s, y: dx * s + dy * c }; };
const toPic = (e) => { const r = view.getBoundingClientRect(); return { x: (e.clientX - r.left - V.x) / V.k, y: (e.clientY - r.top - V.y) / V.k }; };
const shown = () => (opt.by === "line" ? S.lines : S.lines.flatMap((l) => l.words ?? [l]));

let queued = false; function draw() { if (!queued) { queued = true; requestAnimationFrame(paint); } }
function paint() {
  queued = false; if (!base) return;
  const dpr = Math.min(3, devicePixelRatio || 1), W = stage.clientWidth, H = stage.clientHeight;
  if (view.width !== Math.round(W * dpr) || view.height !== Math.round(H * dpr)) { view.width = Math.round(W * dpr); view.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.translate(V.x, V.y); g.scale(V.k, V.k); g.imageSmoothingEnabled = V.k < 4; g.imageSmoothingQuality = "high";
  g.save(); g.shadowColor = "rgba(27,42,73,.28)"; g.shadowBlur = 18 * dpr; g.shadowOffsetY = 4 * dpr; g.fillStyle = "#fff"; g.fillRect(0, 0, base.width, base.height); g.restore();
  if (comparing) { g.drawImage(first, 0, 0, base.width, base.width * first.height / first.width); return; }
  g.save(); g.beginPath(); g.rect(0, 0, base.width, base.height); g.clip();
  g.drawImage(live ?? base, 0, 0); if (!live) for (const o of S.objs) drawObj(g, o);
  const u = 1 / V.k;
  if (tool === "text" && !live) { g.fillStyle = "rgba(255,224,74,.34)"; for (const l of shown()) { g.save(); g.translate(l.x + l.w / 2, l.y + l.h / 2); g.rotate(l.angle); const p = Math.max(2 * u, l.h * 0.1); g.fillRect(-l.w / 2 - p, -l.h / 2 - p, l.w + p * 2, l.h + p * 2); g.restore(); } for (const [col, wd] of [["#1b2a49", 5], ["#ffe04a", 3]]) for (const l of shown()) { g.strokeStyle = col; g.lineWidth = wd * u; g.save(); g.translate(l.x + l.w / 2, l.y + l.h / 2); g.rotate(l.angle); const p = Math.max(2 * u, l.h * 0.1); g.beginPath(); g.moveTo(-l.w / 2 - p, l.h / 2 + p); g.lineTo(l.w / 2 + p, l.h / 2 + p); g.stroke(); g.restore(); } }
  if (draft?.pts && (tool === "erase" || tool === "move")) {
    g.lineJoin = g.lineCap = "round"; g.beginPath(); draft.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); if (draft.pts.length === 1) g.lineTo(draft.pts[0].x + 0.01, draft.pts[0].y);
    if (draft.loop) { g.fillStyle = "rgba(36,71,216,.18)"; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 4 * u; g.stroke(); g.strokeStyle = "#2447d8"; g.lineWidth = 2 * u; g.stroke(); } else { g.strokeStyle = "rgba(255,224,74,.72)"; g.lineWidth = opt.size; g.stroke(); }
  }
  g.restore();
  if (draft?.box) { const b = draft.box; g.strokeStyle = "#2447d8"; g.lineWidth = 2 * u; g.fillStyle = "rgba(255,224,74,.35)"; g.fillRect(b.x, b.y, b.w, b.h); g.strokeRect(b.x, b.y, b.w, b.h); }
  const o = cur(); if (o && !live) { const b = bounds(o), p = 6 * u; g.save(); g.translate(o.x, o.y); g.rotate(o.angle); g.strokeStyle = "#fff"; g.lineWidth = 3.5 * u; g.strokeRect(b.x - p, b.y - p, b.w + 2 * p, b.h + 2 * p); g.strokeStyle = "#2447d8"; g.lineWidth = 1.75 * u; g.strokeRect(b.x - p, b.y - p, b.w + 2 * p, b.h + 2 * p); for (const h of handles(o)) { g.beginPath(); g.arc(h.x, h.y, 8 * u, 0, 7); g.fillStyle = h.k === "turn" ? "#ffe04a" : "#fff"; g.fill(); g.stroke(); } g.restore(); }
  if (tool === "clone" && opt.from) ring(draft?.src ?? opt.from, "#2447d8");
  if (hover && ["erase", "clone", "paint"].includes(tool) && opt.mode !== "loop" && !coarse) { g.beginPath(); g.arc(hover.x, hover.y, (tool === "paint" ? opt.brush : opt.size) / 2, 0, 7); g.strokeStyle = "#fff"; g.lineWidth = 3 * u; g.stroke(); g.strokeStyle = "#1b2a49"; g.lineWidth = 1.25 * u; g.stroke(); }
  if (crop) { const c = crop; g.fillStyle = "rgba(27,42,73,.6)"; g.beginPath(); g.rect(0, 0, base.width, base.height); g.rect(c.x, c.y, c.w, c.h); g.fill("evenodd"); g.strokeStyle = "#fff"; g.lineWidth = 2 * u; g.strokeRect(c.x, c.y, c.w, c.h); g.fillStyle = "#fff"; for (const [hx, hy] of corners(c)) g.fillRect(hx - 8 * u, hy - 8 * u, 16 * u, 16 * u); }
}
let hover = null;
function ring(p, col) { const u = 1 / V.k, r = opt.size / 2; g.lineWidth = 4 * u; g.strokeStyle = "#fff"; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.moveTo(p.x - 8 * u, p.y); g.lineTo(p.x + 8 * u, p.y); g.moveTo(p.x, p.y - 8 * u); g.lineTo(p.x, p.y + 8 * u); g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = col; g.stroke(); }
const corners = (c) => [[c.x, c.y], [c.x + c.w, c.y], [c.x, c.y + c.h], [c.x + c.w, c.y + c.h]];
function handles(o) { const b = bounds(o), p = 6 / V.k; return [{ k: "size", x: b.x + b.w + p, y: b.y + b.h + p }, { k: "turn", x: b.x + b.w + p, y: b.y - p }]; }

function fit() { const W = stage.clientWidth, H = stage.clientHeight, m = coarse ? 14 : 36; V.k = Math.min((W - 2 * m) / base.width, (H - 2 * m - (coarse ? 40 : 24)) / base.height, 3); V.x = (W - base.width * V.k) / 2; V.y = (H - base.height * V.k) / 2 + (coarse ? 12 : 8); draw(); }
function zoom(f, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) { const k = Math.min(24, Math.max(0.03, V.k * f)); V.x = cx - (cx - V.x) * k / V.k; V.y = cy - (cy - V.y) * k / V.k; V.k = k; draw(); }
new ResizeObserver(() => base && fit()).observe(stage);

// ---------------------------------------------------------------- pointer
const down = new Map(); let grab = null, pinch = null, space = false;
view.addEventListener("pointerdown", (e) => {
  if (!base) return; view.setPointerCapture(e.pointerId); down.set(e.pointerId, e); if (document.activeElement?.closest?.("#panel") && coarse) document.activeElement.blur();
  if (down.size === 2) { if (grab?.cancel) grab.cancel(); grab = null; draft = null; const [a, b] = [...down.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; draw(); return; }
  if (down.size > 2) return;
  if (space || e.button === 1) { grab = { pan: 1, x: e.clientX, y: e.clientY }; return; }
  if (e.button) return; const p = toPic(e); if (jobs && tool !== "text") return; start(p);
});
view.addEventListener("pointermove", (e) => {
  hover = toPic(e); if (down.has(e.pointerId)) down.set(e.pointerId, e);
  if (pinch && down.size >= 2) { const [a, b] = [...down.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2, r = view.getBoundingClientRect(); V.x += x - pinch.x; V.y += y - pinch.y; zoom(d / pinch.d, x - r.left, y - r.top); pinch = { d, x, y }; return; }
  if (grab?.pan) { V.x += e.clientX - grab.x; V.y += e.clientY - grab.y; grab.x = e.clientX; grab.y = e.clientY; }
  else if (grab) for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) grab.move?.(toPic(q));
  draw();
});
const up = (e) => { if (!down.delete(e.pointerId)) return; if (pinch) { if (!down.size) pinch = null; return; } const q = grab; grab = null; if (q?.pan) return; e.type === "pointercancel" ? q?.cancel?.() : q?.end?.(toPic(e)); draw(); };
view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up); view.addEventListener("pointerleave", () => { hover = null; draw(); });
view.addEventListener("wheel", (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });

const grip = () => (coarse ? 24 : 13) / V.k;
function start(p) {
  if (opt.picking) { const c = flat(), x = Math.floor(p.x), y = Math.floor(p.y); opt.picking = false; if (x >= 0 && y >= 0 && x < c.width && y < c.height) { const d = ctx(c).getImageData(x, y, 1, 1).data, hex = "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join(""); if (cur()?.type === "text") edit({ color: hex }); else opt.color = hex; } hint(""); renderPanel(); return; }
  if (tool === "text" || tool === "move") {
    const o = cur(); if (o) { const q = toLocal(o, p), h = handles(o).find((h) => Math.hypot(h.x - q.x, h.y - q.y) < grip()); if (h) return h.k === "size" ? scaleGrab(o, p) : turnGrab(o, p); }
    for (const q of [...S.objs].reverse()) { const b = bounds(q), l = toLocal(q, p), m = 6 / V.k; if (l.x > b.x - m && l.y > b.y - m && l.x < b.x + b.w + m && l.y < b.y + b.h + m) { select(q.id); return dragGrab(q, p); } }
  }
  if (tool === "text") {
    const l = shown().find((l) => { const c = Math.cos(-l.angle), s = Math.sin(-l.angle), dx = p.x - l.x - l.w / 2, dy = p.y - l.y - l.h / 2, m = l.h * 0.15 + 4 / V.k; return Math.abs(dx * c - dy * s) < l.w / 2 + m && Math.abs(dx * s + dy * c) < l.h / 2 + m; });
    if (sel) { const had = sel; select(null); if (!l && had) return; }
    grab = { move: (q) => { const b = { x: Math.max(0, Math.min(p.x, q.x)), y: Math.max(0, Math.min(p.y, q.y)) }; b.w = Math.min(base.width, Math.max(p.x, q.x)) - b.x; b.h = Math.min(base.height, Math.max(p.y, q.y)) - b.y; draft = b.w * V.k > 8 || b.h * V.k > 8 ? { box: b } : null; },
      cancel: () => (draft = null), end: () => { const b = draft?.box; draft = null; if (b && b.w > 5 && b.h > 5) takeText({ ...b, angle: 0, text: "" }); else if (l) takeText(l); } }; return;
  }
  if (tool === "erase" || (tool === "move" && !sel)) return strokeGrab(p, tool === "move" || opt.mode === "loop");
  if (tool === "move") { select(null); return; }
  if (tool === "clone") return cloneGrab(p);
  if (tool === "paint") return paintGrab(p);
  if (crop) return cropGrab(p);
}
function dragGrab(o, p) { grab = { move: (q) => { if (Math.hypot(q.x - p.x, q.y - p.y) * V.k > 3 || grab.on) { grab.on = 1; edit({ x: o.x + q.x - p.x, y: o.y + q.y - p.y }, "drag" + p.x); } } }; }
function scaleGrab(o, p) { const b = bounds(o), s0 = Math.hypot(p.x - o.x, p.y - o.y) || 1; grab = { move: (q) => { const f = Math.max(0.05, Math.hypot(q.x - o.x, q.y - o.y) / s0); if (o.type === "text") edit({ size: Math.max(4, o.size * f), spacing: o.spacing * f, outline: o.outline * f }, "size" + p.x); else edit({ scale: o.scale * f }, "size" + p.x); }, end: () => renderPanel() }; void b; }
function turnGrab(o, p) { const a0 = Math.atan2(p.y - o.y, p.x - o.x); grab = { move: (q) => { let a = o.angle + Math.atan2(q.y - o.y, q.x - o.x) - a0; if (Math.abs(Math.sin(a * 2)) < 0.035) a = Math.round(a / (Math.PI / 2)) * Math.PI / 2; edit({ angle: Math.atan2(Math.sin(a), Math.cos(a)) }, "turn" + p.x); }, end: () => renderPanel() }; }

function strokeGrab(p, loop) { draft = { pts: [p], loop }; grab = { move: (q) => { const l = draft.pts.at(-1); if (Math.hypot(q.x - l.x, q.y - l.y) * V.k > 1.5) draft.pts.push(q); }, cancel: () => (draft = null), end: () => { const d = draft; if (loop && d.pts.length < 8) { draft = null; return; } tool === "move" ? cutOut(d) : erase(d); } }; }
/** The pixels under a brush stroke or inside a loop. */
function maskOf(d, spread = 0) {
  const r = d.loop ? 2 : opt.size / 2 + 2, xs = d.pts.map((p) => p.x), ys = d.pts.map((p) => p.y);
  const x = Math.max(0, Math.floor(Math.min(...xs) - r - spread)), y = Math.max(0, Math.floor(Math.min(...ys) - r - spread)), w = Math.min(base.width, Math.ceil(Math.max(...xs) + r + spread)) - x, h = Math.min(base.height, Math.ceil(Math.max(...ys) + r + spread)) - y;
  if (w < 1 || h < 1) return null;
  const c = canvas(w, h), q = ctx(c); q.translate(-x, -y); q.lineCap = q.lineJoin = "round"; q.beginPath(); d.pts.forEach((p, i) => (i ? q.lineTo(p.x, p.y) : q.moveTo(p.x, p.y)));
  if (d.loop) { q.closePath(); q.fill(); if (spread) { q.lineWidth = spread * 2; q.stroke(); } } else { q.lineTo(d.pts.at(-1).x + 0.01, d.pts.at(-1).y); q.lineWidth = opt.size; q.stroke(); }
  const a = q.getImageData(0, 0, w, h).data, mask = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) mask[i] = a[i * 4 + 3] > 100 ? 1 : 0;
  return { x, y, w, h, mask, shape: c };
}
const tooBig = () => hint("That covers the whole picture. Mark a smaller part.", 4000);
async function erase(d) {
  const m = maskOf(d); if (!m) { draft = null; return; } const mine = epoch;
  try { await busy("Filling the space", async () => { const patch = await fillMask(m); draft = null; if (patch && mine === epoch) { const gone = S.lines.filter((l) => !covered(l, m)); patched(patch, { ...S, lines: gone }); } }); } catch { draft = null; tooBig(); } draw();
}
const covered = (l, m) => { let n = 0, k = 0; for (let y = l.y; y < l.y + l.h; y += Math.max(1, l.h / 6)) for (let x = l.x; x < l.x + l.w; x += Math.max(1, l.w / 24)) { n++; const px = (x - m.x) | 0, py = (y - m.y) | 0; if (px >= 0 && py >= 0 && px < m.w && py < m.h && m.mask[py * m.w + px]) k++; } return k > n * 0.45; };

async function cutOut(d) {
  const m = maskOf(d); if (!m || m.w < 4 || m.h < 4) { draft = null; return; } const src = flat(), img = canvas(m.w, m.h), q = ctx(img), mine = epoch;
  if ("filter" in q) q.filter = "blur(0.7px)"; q.drawImage(m.shape, 0, 0); q.filter = "none"; q.globalCompositeOperation = "source-in"; q.drawImage(src, -m.x, -m.y);
  const o = { id: id(), type: "cut", img, x: m.x + m.w / 2, y: m.y + m.h / 2, angle: 0, scale: 1, opacity: 1, flip: false };
  if (opt.keep) { draft = null; push({ before: S, after: { ...S, objs: [...S.objs, { ...o, x: o.x + m.w * 0.12, y: o.y + m.h * 0.08 }] } }); }
  else try { await busy("Lifting it out", async () => { const patch = await fillMask(maskOf(d, 3)); draft = null; if (mine === epoch && patch) patched(patch, { ...S, objs: [...S.objs, o] }); }); } catch { draft = null; tooBig(); return; }
  if (mine === epoch) { sel = o.id; hint("Drag it where you want it", 3000); renderPanel(); draw(); }
}

/** Direct strokes change the picture straight away and are saved as one step. */
function strokeTo(dab, p) {
  const before = canvas(base.width, base.height); ctx(before).drawImage(base, 0, 0); let last = p, l = p.x, t = p.y, r = p.x, b = p.y; const size = tool === "paint" ? opt.brush : opt.size, q = ctx(base);
  const go = (n) => { const d = Math.hypot(n.x - last.x, n.y - last.y), step = Math.max(0.6, size * 0.12), k = Math.max(1, Math.ceil(d / step)); for (let i = 1; i <= k; i++) dab(q, last.x + (n.x - last.x) * i / k, last.y + (n.y - last.y) * i / k, before); last = n; l = Math.min(l, n.x); r = Math.max(r, n.x); t = Math.min(t, n.y); b = Math.max(b, n.y); };
  dab(q, p.x, p.y, before);
  const close = () => { const m = size + 3, x = Math.max(0, Math.floor(l - m)), y = Math.max(0, Math.floor(t - m)), w = Math.min(base.width, Math.ceil(r + m)) - x, h = Math.min(base.height, Math.ceil(b + m)) - y; return w > 0 && h > 0 ? { x, y, before: ctx(before).getImageData(x, y, w, h), after: q.getImageData(x, y, w, h) } : null; };
  grab = { move: go, end: () => { draft = null; const patch = close(); if (patch) push({ before: S, after: S, patch }); }, cancel: () => { draft = null; const c = close(); if (c) q.putImageData(c.before, c.x, c.y); } }; draw();
}
function tip(size, soft, color) { const c = canvas(size + 2, size + 2), q = ctx(c), m = c.width / 2, f = q.createRadialGradient(m, m, size / 2 * (1 - soft / 100) * 0.98, m, m, size / 2); f.addColorStop(0, color); f.addColorStop(1, color + "00"); q.fillStyle = f; q.beginPath(); q.arc(m, m, size / 2, 0, 7); q.fill(); return c; }
function paintGrab(p) { if (S.objs.length) setFull(flat()); const t = tip(opt.brush, opt.soft * 0.5, opt.color); strokeTo((q, x, y) => q.drawImage(t, x - t.width / 2, y - t.height / 2), p); }
function cloneGrab(p) {
  if (!opt.from) { opt.from = p; hint("Now paint where you want the copy", 3500); renderPanel(); return; }
  if (S.objs.length) setFull(flat());
  const off = (opt.off ??= { x: opt.from.x - p.x, y: opt.from.y - p.y }), t = tip(opt.size, opt.soft, "#000000"), s = canvas(t.width, t.height), k = ctx(s);
  strokeTo((q, x, y, before) => { k.globalCompositeOperation = "copy"; k.drawImage(t, 0, 0); k.globalCompositeOperation = "source-in"; k.drawImage(before, x + off.x - t.width / 2, y + off.y - t.height / 2, t.width, t.height, 0, 0, t.width, t.height); q.drawImage(s, x - t.width / 2, y - t.height / 2); draft = { src: { x: x + off.x, y: y + off.y } }; }, p);
}
function cropGrab(p) {
  const c0 = { ...crop }, k = corners(crop).findIndex(([x, y]) => Math.hypot(x - p.x, y - p.y) < grip() * 1.4), B = base;
  const inside = p.x > c0.x && p.y > c0.y && p.x < c0.x + c0.w && p.y < c0.y + c0.h; if (k < 0 && !inside) return;
  grab = { move: (q) => {
    if (k < 0) { crop.x = Math.max(0, Math.min(B.width - c0.w, c0.x + q.x - p.x)); crop.y = Math.max(0, Math.min(B.height - c0.h, c0.y + q.y - p.y)); return; }
    const ax = k & 1 ? c0.x : c0.x + c0.w, ay = k & 2 ? c0.y : c0.y + c0.h, qx = Math.max(0, Math.min(B.width, q.x)), qy = Math.max(0, Math.min(B.height, q.y)); let w = Math.max(16, k & 1 ? qx - ax : ax - qx), h = Math.max(16, k & 2 ? qy - ay : ay - qy);
    if (opt.ratio) { const mw = k & 1 ? B.width - ax : ax, mh = k & 2 ? B.height - ay : ay; w = Math.min(Math.max(w, h * opt.ratio), mw, mh * opt.ratio); h = w / opt.ratio; }
    crop = { x: k & 1 ? ax : ax - w, y: k & 2 ? ay : ay - h, w, h }; } };
}

// ---------------------------------------------------------------- text
const id = () => Math.random().toString(36).slice(2, 9);
const plainText = (p) => ({ id: id(), type: "text", text: "", family: "Arimo", weight: 400, italic: false, size: 40, color: "#1b2a49", spacing: 0, stretch: 1, angle: 0, align: "left", opacity: 1, soft: 0, outline: 0, outlineColor: "#ffffff", shadow: false, ...p });
/** Lifts words off the picture and puts the same words back as something you can type in. */
async function takeText(l) {
  if (jobs && $("#busy p").textContent !== READING) return; const mine = epoch;
  try {
    await busy("Matching the font", async () => {
      const a = analyse(base, l); let text = l.text, m = null;
      if (!text) { try { text = await readOne(clean(a), opt.lang); } catch { text = ""; } }
      if (text) m = await matchFont(a, text, l.angle, extra);
      const patch = await fillMask(a); if (mine !== epoch) return;
      let o = plainText({ text, color: a.ink, x: l.x, y: l.y + l.h * 0.82, size: l.h * 0.95, angle: l.angle, found: true, src: { a, angle: l.angle } });
      if (m) o = { ...o, ...m.place(m.list[0].f), match: m, ranks: ranks(m) }; else { const f = isUrdu(text) || opt.lang === "urd" ? "Noto Nastaliq Urdu" : "Arimo"; await loadFamily(f); o.family = f; }
      if (mine !== epoch) return;
      patched(patch, { objs: [...S.objs, o], lines: S.lines.map((q) => (q === l ? null : q.words?.includes(l) ? { ...q, words: q.words.filter((w) => w !== l), part: true } : l.words || !hits(q, l) ? q : null)).filter((q) => q && (!q.words || q.words.length)).map((q) => (q.part ? join(q) : q)) });
      sel = o.id; fresh = { id: o.id, o, at }; hint(text ? "" : "I couldn’t read this one. Type what it should say.", 5000); renderPanel(!coarse || !text); draw();
      if (!m || m.score > 0.62) hint(text ? "This lettering is unusual. Pick the closest font." : $("#hint").textContent, 5000);
    });
  } catch (e) { console.error(e); hint("That didn’t work. Draw a slightly bigger box around the words.", 5000); }
}
const hits = (a, b) => { const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return x > 0 && y > 0 && x * y > a.w * a.h * 0.5; };
const join = (q) => { const x = Math.min(...q.words.map((w) => w.x)), y = Math.min(...q.words.map((w) => w.y)); return { ...q, x, y, w: Math.max(...q.words.map((w) => w.x + w.w)) - x, h: Math.max(...q.words.map((w) => w.y + w.h)) - y, text: q.words.map((w) => w.text).join(" ") }; };
function ranks(m) { const out = [], seen = new Set(); for (const r of m.list) { if (seen.has(r.f.name)) continue; seen.add(r.f.name); out.push(r.f); if (out.length === 7) break; } return out; }
function select(i) {
  if (sel && sel !== i) { const o = cur(); // Untouched words go back exactly as they were
    if (fresh && o && fresh.id === sel && fresh.at === at && S.objs.includes(fresh.o)) { apply(hist[--at], true); hist.length = at; }
    else if (o?.type === "text" && !o.text.trim()) push({ before: S, after: { ...S, objs: S.objs.filter((q) => q !== o) } });
    fresh = null; }
  if (sel === i) return; sel = i; renderPanel(); sync();
}
async function addText() { await loadFamily("Poppins"); const dark = brightness() < 128, r = { x: (stage.clientWidth / 2 - V.x) / V.k, y: (stage.clientHeight / 2 - V.y) / V.k }; const o = plainText({ text: "New words", family: "Poppins", weight: 700, size: base.width * 0.07, align: "center", color: dark ? "#ffffff" : "#1b2a49", x: Math.min(base.width * 0.9, Math.max(base.width * 0.1, r.x)), y: Math.min(base.height * 0.9, Math.max(base.height * 0.1, r.y)) }); push({ before: S, after: { ...S, objs: [...S.objs, o] } }); sel = o.id; renderPanel(true); draw(); }
function brightness() { const c = canvas(8, 8), q = ctx(c); q.drawImage(base, 0, 0, 8, 8); const d = q.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < 256; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1; return s / 64; }
async function useFace(f) { await loadFamily(f.name); const o = cur(); if (!o) return; const p = o.match && o.text === o.match.text ? o.match.place(f) : null; edit(p && !o.moved ? p : { family: f.name, weight: f.w, italic: f.s === "italic" }); renderPanel(); }

const READING = "Looking for words";
async function scan(quiet) {
  if (S.lines.scanning) return; const mine = epoch, src = base;
  await busy(READING, async () => { try { const l = (await readLines(src, opt.lang)).map((q, i) => (i < 40 ? tighten(src, q) : q)); if (mine !== epoch) return; const free = l.filter((q) => !S.objs.some((o) => o.type === "text" && hits(q, { x: o.x - 5, y: o.y - o.size, w: measure(o).w, h: o.size * 1.3 }))); S = { ...S, lines: free }; hint(free.length ? "Tap a yellow line to change it" : "No clear words found. Drag a box around any words.", 5000); } catch (e) { console.error(e); if (mine === epoch) hint("Words can’t be found by themselves right now. Drag a box around them.", 5000); } }); draw(); if (!sel) renderPanel(); void quiet;
}

// ---------------------------------------------------------------- picture
function preview() {
  if (!adj.src) { adj.src = flat(); adj.px = ctx(adj.src).getImageData(0, 0, adj.src.width, adj.src.height); live = canvas(adj.src.width, adj.src.height); }
  const s = adj.px.data, out = new ImageData(new Uint8ClampedArray(s), adj.src.width), d = out.data, c = adj.c >= 0 ? 1 + adj.c / 70 : 1 + adj.c / 130, b = adj.b * 1.1, sat = 1 + adj.s / 100, w = adj.w * 0.45;
  for (let i = 0; i < d.length; i += 4) { let r = (s[i] - 128) * c + 128 + b + w, gg = (s[i + 1] - 128) * c + 128 + b, bl = (s[i + 2] - 128) * c + 128 + b - w; const l = r * 0.299 + gg * 0.587 + bl * 0.114; d[i] = l + (r - l) * sat; d[i + 1] = l + (gg - l) * sat; d[i + 2] = l + (bl - l) * sat; }
  ctx(live).putImageData(out, 0, 0); sync();
}
function stopLive() { live = null; Object.assign(adj, { b: 0, c: 0, s: 0, w: 0, src: null, px: null }); renderPanel(); sync(); }
function turn(how) { const c = flat(), side = how !== "flip", n = canvas(side ? c.height : c.width, side ? c.width : c.height), q = ctx(n); if (how === "flip") { q.translate(c.width, 0); q.scale(-1, 1); } else { q.translate(n.width / 2, n.height / 2); q.rotate(how === "l" ? -Math.PI / 2 : Math.PI / 2); q.translate(-c.width / 2, -c.height / 2); } q.drawImage(c, 0, 0); setFull(n); fit(); }
function doCrop() { const c = { x: Math.round(crop.x), y: Math.round(crop.y), w: Math.round(crop.w), h: Math.round(crop.h) }, n = canvas(c.w, c.h); ctx(n).drawImage(base, -c.x, -c.y); const shift = (q) => ({ ...q, x: q.x - c.x, y: q.y - c.y, ...(q.words ? { words: q.words.map(shift) } : {}) }); crop = null; setFull(n, { objs: S.objs.map((o) => ({ ...shift(o), moved: true })), lines: S.lines.map(shift) }); fit(); renderPanel(); }

// ---------------------------------------------------------------- panel
const slider = (k, label, min, max, val, unit = "", step = 1) => `<div class="sl"><label for="s-${k}">${label}</label><output>${Math.round(val * 10) / 10}${unit}</output><input id="s-${k}" type="range" data-s="${k}" data-u="${unit}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
const seg = (k, items, val) => `<div class="seg">${items.map(([v, l, a]) => `<button data-g="${k}" data-v="${v}" aria-pressed="${String(v) === String(val)}"${a ? ` aria-label="${a}" title="${a}"` : ""}>${l}</button>`).join("")}</div>`;
function renderPanel(focus) {
  for (const b of document.querySelectorAll("#tools button")) b.setAttribute("aria-pressed", b.dataset.t === tool);
  const o = cur(); let h = "";
  if (o?.type === "text") {
    const ur = isUrdu(o.text), list = o.ranks ?? families(ur).slice(0, 8).map((n) => FACES.find((f) => f.name === n)), extraNames = extra.map((f) => f.name), show = esc((o.text.split("\n")[0] || "Abc").slice(0, 18));
    h = `<h2>${o.found ? "Change these words" : "Your words"}</h2><textarea id="words" aria-label="Words" dir="auto" rows="2" placeholder="Type here">${esc(o.text)}</textarea>
    <div class="row" style="margin-top:.75rem"><button class="btn main" data-a="done">Done</button><button class="btn bad" data-a="del">Remove words</button></div>
    <p class="lab" style="color:inherit">${o.ranks ? "Closest fonts" : "Font"}</p><div class="faces">${list.map((f, i) => `<button data-face="${i}" aria-pressed="${f.name === o.family}" style="font-family:'${esc(f.name)}';font-weight:${f.w};font-style:${f.s}"><b>${show}</b><small>${esc(f.name)}</small></button>`).join("")}</div>
    ${o.src ? `<button class="btn plain small" data-a="rematch" style="padding-left:0;text-decoration:underline;white-space:normal;text-align:left">Misread? Type the original, then match again</button>` : ""}<select data-c="family" aria-label="All fonts">${[...new Set([o.family, ...extraNames, ...families(ur), ...families(!ur)])].map((n) => `<option${n === o.family ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>
    <div class="row" style="margin-top:.75rem"><input type="color" data-c="color" value="${o.color}" aria-label="Colour"><button class="ic" data-a="pick" aria-label="Pick a colour from the picture" title="Pick a colour from the picture">${ico(Pipette)}</button><button class="ic ${o.weight >= 600 ? "on" : ""}" data-a="bold" aria-label="Bold" aria-pressed="${o.weight >= 600}">${ico(Bold)}</button><button class="ic ${o.italic ? "on" : ""}" data-a="italic" aria-label="Italic" aria-pressed="${o.italic}">${ico(Italic)}</button>${seg("align", [["left", ico(AlignLeft), "Align left"], ["center", ico(AlignCenter), "Align centre"], ["right", ico(AlignRight), "Align right"]], o.align)}</div>
    ${slider("size", "Size", 4, Math.max(200, Math.round(o.size * 2.5)), o.size, " px", 0.5)}
    <details${detail ? " open" : ""}><summary>Fine tuning</summary>${slider("spacing", "Space between letters", -Math.round(o.size * 0.15) - 1, Math.round(o.size * 0.5) + 2, o.spacing, " px", 0.1)}${slider("stretch", "Width", 50, 180, o.stretch * 100, "%")}${slider("angle", "Tilt", -180, 180, o.angle * 180 / Math.PI, "°", 0.5)}${slider("opacity", "Strength", 10, 100, o.opacity * 100, "%")}${"filter" in g ? slider("soft", "Softness", 0, 5, o.soft, " px", 0.1) : ""}${slider("outline", "Outline", 0, Math.max(6, Math.round(o.size * 0.15)), o.outline, " px", 0.5)}<div class="row" style="margin-top:.75rem"><input type="color" data-c="outlineColor" value="${o.outlineColor}" aria-label="Outline colour"><label class="check" style="margin:0"><input type="checkbox" data-c="shadow"${o.shadow ? " checked" : ""}>Shadow</label></div></details>
    <details><summary>Have the exact font?</summary><p>Add its file (TTF, OTF or WOFF) and it is used straight away.</p><button class="btn" data-a="font">Add a font file</button></details>`;
  } else if (o) {
    h = `<h2>Cut-out piece</h2><p>Drag to move it. White dot resizes, yellow dot turns.</p><div class="row"><button class="btn main" data-a="done">Done</button><button class="btn" data-a="dup">Make a copy</button><button class="btn" data-a="flipo">Mirror</button><button class="btn bad" data-a="del">Delete</button></div>${slider("scale", "Size", 10, 400, o.scale * 100, "%")}${slider("angle", "Tilt", -180, 180, o.angle * 180 / Math.PI, "°", 0.5)}${slider("opacity", "Strength", 10, 100, o.opacity * 100, "%")}`;
  } else if (tool === "text") {
    h = `<h2>${S.lines.length ? "Tap yellow words to change them" : "Change words"}</h2><p>${S.lines.length ? "Missed something? Drag a box around it." : "Drag a box around any words, or let me look for them."}</p><div class="row"><button class="btn main" data-a="add">Add new words</button><button class="btn" data-a="scan">${S.lines.length ? "Look again" : "Find the words"}</button></div>
    <p class="lab" style="color:inherit">Pick up</p>${seg("by", [["line", "Whole lines"], ["word", "Single words"]], opt.by)}<p class="lab" style="color:inherit">Words are in</p>${seg("lang", [["eng", "English"], ["urd", "Urdu"]], opt.lang)}`;
  } else if (tool === "erase") {
    h = `<h2>Remove something</h2><p>${opt.mode === "loop" ? "Draw a loop around it." : "Brush over it, including its shadow."} The space is filled from what is around it.</p>${seg("mode", [["brush", "Brush"], ["loop", "Loop"]], opt.mode)}${opt.mode === "brush" ? slider("bsize", "Brush size", 4, brushMax(), opt.size, " px") : ""}`;
  } else if (tool === "move") {
    h = `<h2>Move something</h2><p>Draw a loop around it, then drag it anywhere.</p><label class="check"><input type="checkbox" data-c="keep"${opt.keep ? " checked" : ""}>Leave the original in place</label>`;
  } else if (tool === "clone") {
    h = `<h2>Copy one part over another</h2><p>${opt.from ? "Paint where you want the copy." : "Tap the part you want to copy from."}</p><div class="row"><button class="btn" data-a="from"${opt.from ? "" : " disabled"}>Copy from somewhere else</button></div>${slider("bsize", "Brush size", 4, brushMax(), opt.size, " px")}${slider("bsoft", "Soft edge", 0, 100, opt.soft, "%")}`;
  } else if (tool === "paint") {
    h = `<h2>Paint</h2><div class="row"><input type="color" data-c="pcolor" value="${opt.color}" aria-label="Colour"><button class="btn" data-a="pick">Pick from picture</button></div>${slider("psize", "Brush size", 1, brushMax(), opt.brush, " px")}${slider("bsoft", "Soft edge", 0, 100, opt.soft, "%")}`;
  } else if (crop) {
    h = `<h2>Crop</h2><p>Drag the corners.</p>${seg("ratio", [[0, "Free"], [1, "1:1"], [0.8, "4:5"], [16 / 9, "16:9"], [9 / 16, "9:16"]], opt.ratio)}<div class="row" style="margin-top:.75rem"><button class="btn main" data-a="crop-ok">Crop</button><button class="btn" data-a="crop-no">Cancel</button></div>`;
  } else {
    h = `<h2>Whole picture</h2><div class="row"><button class="btn" data-a="crop">Crop</button><button class="ic" data-a="l" aria-label="Turn left" title="Turn left">${ico(RotateCcw)}</button><button class="ic" data-a="r" aria-label="Turn right" title="Turn right">${ico(RotateCw)}</button><button class="btn" data-a="flip">Mirror</button></div>${slider("b", "Brightness", -100, 100, adj.b)}${slider("c", "Contrast", -100, 100, adj.c)}${slider("s", "Colour", -100, 100, adj.s)}${slider("w", "Warmth", -100, 100, adj.w)}<div class="row" style="margin-top:.75rem"><button class="btn main" data-a="adj-ok"${live ? "" : " disabled"}>Keep changes</button><button class="btn" data-a="adj-no"${live ? "" : " disabled"}>Reset</button></div>`;
  }
  panel.innerHTML = h; if (focus) { const w = $("#words"); w?.focus({ preventScroll: true }); w?.select(); }
}
let detail = false; panel.addEventListener("toggle", (e) => { if (e.target.querySelector("[data-s=spacing]")) detail = e.target.open; }, true);
const brushMax = () => Math.round(Math.max(base.width, base.height) / 5);

panel.addEventListener("input", (e) => {
  const t = e.target, v = t.value;
  if (t.id === "words") { const o = cur(); if (isUrdu(v) && !FACES.find((f) => f.name === o.family)?.ur && !o.auto) { loadFamily("Noto Nastaliq Urdu").then(() => { edit({ family: "Noto Nastaliq Urdu", weight: 400, italic: false, spacing: 0, auto: true, ranks: undefined }); const at0 = $("#words")?.selectionStart; renderPanel(); const w = $("#words"); w?.focus({ preventScroll: true }); w?.setSelectionRange(at0, at0); }); } edit({ text: v }, "type"); return; }
  if (t.dataset.s) {
    const k = t.dataset.s, n = +v; t.parentElement.querySelector("output").textContent = Math.round(n * 10) / 10 + t.dataset.u;
    if (k === "bsize") opt.size = n; else if (k === "psize") opt.brush = n; else if (k === "bsoft") opt.soft = n;
    else if (tool === "picture" && !cur()) { adj[k] = n; preview(); for (const b of panel.querySelectorAll("[data-a^=adj]")) b.disabled = false; }
    else if (k === "size") { const o = cur(), f = n / o.size; edit({ size: n, spacing: o.spacing * f }, k); } else edit({ [k]: k === "angle" ? n * Math.PI / 180 : k === "opacity" || k === "stretch" || k === "scale" ? n / 100 : n }, k); draw(); return;
  }
  const c = t.dataset.c; if (!c) return;
  if (c === "pcolor") opt.color = v; else if (c === "keep") opt.keep = t.checked; else if (c === "shadow") edit({ shadow: t.checked }); else if (c === "color" || c === "outlineColor") edit({ [c]: v }, c);
  else if (c === "family") { const f = extra.find((q) => q.name === v); const s = f ? { w: f.w, s: f.s } : snap(v, cur().weight, cur().italic ? "italic" : "normal"); useFace({ name: v, ...s }); }
});
panel.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return; const o = cur(), a = b.dataset.a;
  if (b.dataset.face) { const list = o.ranks ?? families(isUrdu(o.text)).slice(0, 8).map((n) => FACES.find((f) => f.name === n)); return useFace(list[+b.dataset.face]); }
  if (b.dataset.g) { const k = b.dataset.g, v = b.dataset.v; if (k === "align") { const m = measure(o), n = { left: 0, center: 0.5, right: 1 }, d = m.w * (n[v] - n[o.align]); edit({ align: v, x: o.x + d * Math.cos(o.angle), y: o.y + d * Math.sin(o.angle) }); } else if (k === "ratio") { opt.ratio = +v; setRatio(); } else { opt[k] = v; if (k === "lang") scan(); } renderPanel(); draw(); return; }
  if (a === "rematch") { const s = o.src, t = o.text.trim(); if (!t || jobs) return; await busy("Matching the font", async () => { const m = await matchFont(s.a, t, s.angle, extra); if (m && cur()?.id === o.id) { edit({ ...m.place(m.list[0].f), text: t, match: m, ranks: ranks(m) }); fresh = null; hint("Matched. Now type your new words.", 4000); renderPanel(true); } else hint("Couldn’t match those words. Pick a font below.", 4000); }); return; }
  if (a === "done") select(null); else if (a === "del") { fresh = null; push({ before: S, after: { ...S, objs: S.objs.filter((q) => q !== o) } }); sel = null; renderPanel(); }
  else if (a === "pick") { opt.picking = true; hint("Tap a colour in the picture"); } else if (a === "bold" || a === "italic") { const w = a === "bold" ? (o.weight >= 600 ? 400 : 700) : o.weight, s = (a === "italic" ? !o.italic : o.italic) ? "italic" : "normal", own = FACES.some((f) => f.name === o.family); if (own) await loadFamily(o.family); edit({ weight: w, italic: s === "italic" }); renderPanel(); }
  else if (a === "font") $("#fontfile").click(); else if (a === "add") addText(); else if (a === "scan") scan(); else if (a === "from") { opt.from = opt.off = null; renderPanel(); draw(); }
  else if (a === "dup") { const n = { ...o, id: id(), x: o.x + o.img.width * o.scale * 0.25, y: o.y + o.img.height * o.scale * 0.15 }; push({ before: S, after: { ...S, objs: [...S.objs, n] } }); sel = n.id; renderPanel(); draw(); } else if (a === "flipo") edit({ flip: !o.flip });
  else if (a === "crop") { stopLive(); crop = { x: 0, y: 0, w: base.width, h: base.height }; setRatio(); renderPanel(); draw(); } else if (a === "crop-ok") doCrop(); else if (a === "crop-no") { crop = null; renderPanel(); draw(); }
  else if (a === "adj-ok" && live) { const c = live; live = null; setFull(c); stopLive(); } else if (a === "adj-no") stopLive(); else if (["l", "r", "flip"].includes(a)) { stopLive(); turn(a); }
});
function setRatio() { if (!opt.ratio) return; const w = Math.min(base.width, base.height * opt.ratio), h = w / opt.ratio; crop = { x: (base.width - w) / 2, y: (base.height - h) / 2, w, h }; }
function setTool(t) { if (jobs && $("#busy p").textContent !== READING) return; select(null); if (live) stopLive(); crop = null; opt.picking = false; if (tool !== t) opt.from = opt.off = null; tool = t; view.style.cursor = { erase: "none", paint: "none", clone: "none", move: "crosshair", text: "text", picture: "default" }[t]; hint({ text: "", erase: opt.mode === "loop" ? "Draw a loop around what should go" : "Brush over what should go", move: "Draw a loop around it", clone: "Tap the part you want to copy from", paint: "", picture: "" }[t], 3500); renderPanel(); draw(); }
$("#tools").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setTool(b.dataset.t); });

// ---------------------------------------------------------------- opening and saving
function load(c, file) { epoch++; base = c; first = canvas(c.width, c.height); ctx(first).drawImage(c, 0, 0); name = (file || "picture").replace(/\.[^.]+$/, ""); S = { objs: [], lines: [] }; sel = null; hist = []; at = 0; dirty = false; live = crop = draft = fresh = null; opt.from = opt.off = null; opt.size = Math.max(8, Math.round(Math.max(c.width, c.height) / 26)); opt.brush = Math.max(3, Math.round(opt.size / 3)); setTool("text"); fit(); sync(); }
async function openFile(file) {
  if (!file) return; if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|bmp|avif|heic)$/i.test(file.name)) return hint("That isn’t a picture. Try a JPG, PNG or WebP.", 5000);
  if (dirty && !confirm("Open a new picture? Your changes to this one will be lost.")) return;
  let bmp; try { bmp = await createImageBitmap(file); } catch { try { bmp = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }); } catch { return hint(/hei[cf]/i.test(file.name + file.type) ? "This browser can’t open HEIC photos. Save it as JPG first." : "This picture can’t be opened. The file may be damaged.", 7000); } }
  const max = coarse ? 8e6 : 16e6, k = Math.min(1, Math.sqrt(max / (bmp.width * bmp.height)), 5000 / Math.max(bmp.width, bmp.height)), c = canvas(bmp.width * k, bmp.height * k), q = ctx(c); q.imageSmoothingQuality = "high"; q.drawImage(bmp, 0, 0, c.width, c.height); load(c, file.name); scan();
}
$("#open").onclick = () => $("#file").click(); $("#file").onchange = (e) => { openFile(e.target.files[0]); e.target.value = ""; };
addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files ?? [])].find((q) => q.type.startsWith("image/")); if (f) { e.preventDefault(); openFile(f); } });
let drags = 0; addEventListener("dragenter", (e) => { e.preventDefault(); drags++; $("#drop").hidden = false; }); addEventListener("dragover", (e) => e.preventDefault()); addEventListener("dragleave", () => { if (--drags <= 0) { drags = 0; $("#drop").hidden = true; } }); addEventListener("drop", (e) => { e.preventDefault(); drags = 0; $("#drop").hidden = true; openFile(e.dataTransfer.files[0]); });
$("#fontfile").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; const n = f.name.replace(/\.[^.]+$/, "").replace(/[^\w -]/g, " ").trim() || "My font"; try { document.fonts.add(await new FontFace(n, await f.arrayBuffer()).load()); const face = { name: n, w: cur()?.weight ?? 400, s: "normal" }; extra.push(face); await useFace(face); } catch { hint("That font file can’t be used. Try a TTF or OTF.", 5000); } };
$("#save").onclick = () => { select(null); if (live) { const c = live; live = null; setFull(c); stopLive(); } $("#outinfo").textContent = `${base.width} by ${base.height} pixels.`; $("#out").showModal(); };
$("#out").onclick = (e) => { const f = e.target.closest("button")?.dataset.f; if (f === undefined) return; $("#out").close(); if (!f) return; let c = flat(); if (f === "jpeg") { const w = canvas(c.width, c.height), q = ctx(w); q.fillStyle = "#fff"; q.fillRect(0, 0, w.width, w.height); q.drawImage(c, 0, 0); c = w; } c.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${name}-edited.${f === "jpeg" ? "jpg" : "png"}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); dirty = false; hint("Downloaded", 2500); }, `image/${f}`, 0.94); };
$("#undo").onclick = undo; $("#redo").onclick = redo; { const c = $("#compare"), on = (v) => (e) => { e.preventDefault(); comparing = v; draw(); }; c.addEventListener("pointerdown", on(true)); for (const n of ["pointerup", "pointerleave", "pointercancel", "blur"]) c.addEventListener(n, on(false)); c.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") on(true)(e); }); c.addEventListener("keyup", on(false)); c.addEventListener("contextmenu", (e) => e.preventDefault()); }
$("#zoom").onclick = (e) => { const z = e.target.closest("button")?.dataset.z; if (z === "fit") fit(); else if (z) zoom(z === "in" ? 1.35 : 1 / 1.35); };
addEventListener("keydown", (e) => {
  const typing = /TEXTAREA|SELECT/.test(e.target.tagName) || (e.target.tagName === "INPUT" && e.target.type === "text"), m = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (m && k === "z" && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (m && k === "y" && !typing) { e.preventDefault(); redo(); } else if (e.key === "Escape") { if (sel) select(null); } else if (typing) return;
  else if (e.key === " " && !/BUTTON|INPUT|SUMMARY/.test(e.target.tagName)) { space = true; e.preventDefault(); } else if ((e.key === "Delete" || e.key === "Backspace") && sel) { fresh = null; push({ before: S, after: { ...S, objs: S.objs.filter((q) => q.id !== sel) } }); sel = null; renderPanel(); } else if (e.key.startsWith("Arrow") && sel && e.target === view) { e.preventDefault(); const o = cur(), d = e.shiftKey ? 10 : 1; edit({ x: o.x + (e.key === "ArrowRight" ? d : e.key === "ArrowLeft" ? -d : 0), y: o.y + (e.key === "ArrowDown" ? d : e.key === "ArrowUp" ? -d : 0) }, "nudge"); }
  else if (e.key === "[" || e.key === "]") { const f = e.key === "]" ? 1.2 : 1 / 1.2; opt.size = Math.min(brushMax(), Math.max(4, Math.round(opt.size * f))); renderPanel(); draw(); }
});
addEventListener("keyup", (e) => { if (e.key === " ") space = false; });
addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });

makeSample({ canvas, ctx, loadFace, FACES }).then((s) => { if (epoch) return; load(s.c, "sample"); epoch = 0; S = { objs: [], lines: s.lines }; hint(coarse ? "Tap the yellow words to try it" : "Try it: tap the yellow words. Or open your own picture."); renderPanel(); draw(); });
