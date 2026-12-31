import { createWorker } from "tesseract.js";
const ready = {};
function reader(lang) {
  return (ready[lang] ??= createWorker(lang === "urd" ? ["urd", "eng"] : "eng", 1, { workerPath: "/ocr/worker.min.js", corePath: "/ocr", langPath: "/ocr", gzip: true, workerBlobURL: false }).catch((e) => { delete ready[lang]; throw e; }));
}
/** Three looks at the picture: as it is, only its pale marks, only its dark marks. Photos often need the last two. */
function looks(src) {
  const w = src.width, h = src.height, d = src.getContext("2d").getImageData(0, 0, w, h).data, out = [src];
  for (const pale of [true, false]) {
    const v = new Float32Array(w * h), sum = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { const i = y * w + x, a = d[i * 4], b = d[i * 4 + 1], c = d[i * 4 + 2]; v[i] = pale ? (a + b + Math.min(a, b, c)) / 3 : 255 - Math.max(a, b, c); row += v[i]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d"), o = g.createImageData(w, h), r = Math.round(Math.max(w, h) / 28);
    for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1); for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), m = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)), i = y * w + x, q = 255 - Math.min(255, Math.max(0, (v[i] - m - 22) * 5)); o.data[i * 4] = o.data[i * 4 + 1] = o.data[i * 4 + 2] = q; o.data[i * 4 + 3] = 255; } }
    g.putImageData(o, 0, 0); out.push(c);
  }
  return out;
}
const overlap = (a, b) => { const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return x > 0 && y > 0 && x * y > 0.25 * Math.min(a.w * a.h, b.w * b.h); };
/** Finds lines of text. Boxes come back in picture pixels. */
export async function readLines(cv, lang) {
  const w = await reader(lang), k = Math.min(3, Math.max(0.4, 2000 / Math.max(cv.width, cv.height)));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(cv.width * k), height: Math.round(cv.height * k) }), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(cv, 0, 0, c.width, c.height);
  await w.setParameters({ tessedit_pageseg_mode: "11", user_defined_dpi: "150" });
  // A tilted page reads much better once it is straightened, so measure the tilt first.
  const lines = (d) => (d.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
  const seen = lines((await w.recognize(c, {}, { blocks: true })).data).filter((l) => l.confidence > 55 && l.baseline && l.baseline.x1 - l.baseline.x0 > 90 && l.words.length > 0).map((l) => ({ a: Math.atan2(l.baseline.y1 - l.baseline.y0, l.baseline.x1 - l.baseline.x0), n: l.baseline.x1 - l.baseline.x0 })).sort((p, q) => p.a - q.a);
  let turn = 0, half = seen.reduce((s, q) => s + q.n, 0) / 2; for (const q of seen) { half -= q.n; if (half <= 0) { turn = q.a; break; } }
  if (Math.abs(turn) < 0.025 || Math.abs(turn) > 0.4 || seen.length < 2) turn = 0;
  let page = c;
  if (turn) { const q = Math.abs(Math.cos(turn)), z = Math.abs(Math.sin(turn)); page = Object.assign(document.createElement("canvas"), { width: Math.ceil(c.width * q + c.height * z), height: Math.ceil(c.width * z + c.height * q) }); const t = page.getContext("2d", { willReadFrequently: true }), e = g.getImageData(0, 0, 1, 1).data; t.fillStyle = `rgb(${e[0]},${e[1]},${e[2]})`; t.fillRect(0, 0, page.width, page.height); t.translate(page.width / 2, page.height / 2); t.rotate(-turn); t.drawImage(c, -c.width / 2, -c.height / 2); }
  const back = (b) => { if (!turn) return b; const dx = (b.x + b.w / 2) * k - page.width / 2, dy = (b.y + b.h / 2) * k - page.height / 2, q = Math.cos(turn), z = Math.sin(turn); return { ...b, x: (dx * q - dy * z + c.width / 2) / k - b.w / 2, y: (dx * z + dy * q + c.height / 2) / k - b.h / 2 }; };
  const found = [];
  for (const look of looks(page)) {
    const { data } = await w.recognize(look, {}, { blocks: true });
    for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) {
      const sure = l.words.filter((x) => x.confidence > 45 && /[\p{L}\p{N}]/u.test(x.text)); if (!sure.length) continue;
      const words = l.words.filter((x) => sure.includes(x) || (x.confidence > 20 && (x.text.match(/[\p{L}\p{N}]/gu) ?? []).length > 1));
      const text = words.map((x) => x.text).join(" "), score = sure.reduce((s, x) => s + x.confidence * x.text.length, 0) / sure.reduce((s, x) => s + x.text.length, 0), solid = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
      // Wood grain and leaves often "read" as one or two letters.
      if (score < 62 || (solid < 3 && score < 93) || (solid < 5 && score < 78) || solid < text.replace(/\s/g, "").length * 0.6) continue;
      const box = (list) => { const x = Math.min(...list.map((q) => q.bbox.x0)), y = Math.min(...list.map((q) => q.bbox.y0)); return { x: x / k, y: y / k, w: (Math.max(...list.map((q) => q.bbox.x1)) - x) / k, h: (Math.max(...list.map((q) => q.bbox.y1)) - y) / k }; };
      const bl = l.baseline, angle = bl && bl.x1 - bl.x0 > 60 ? Math.atan2(bl.y1 - bl.y0, bl.x1 - bl.x0) : 0, tilt = Math.abs(angle) < 0.35 && solid > 5 && !(turn && Math.abs(angle) < 0.02) ? angle : 0;
      const lean = (b) => { const h = Math.max(b.h * 0.4, b.h - b.w * Math.abs(Math.sin(tilt))); return { ...b, y: b.y + (b.h - h) / 2, h }; };
      const all = lean(box(words)); if (all.h < 6 || all.w < 5) continue;
      found.push({ ...back(all), text, angle: tilt + turn, worth: (score - 45) * solid, words: words.map((x) => ({ ...back(lean(box([x]))), text: x.text, angle: tilt + turn })) });
    }
  }
  found.sort((a, b) => b.worth - a.worth);
  const out = []; for (const f of found) if (!out.some((o) => overlap(o, f))) out.push(f);
  return out.sort((a, b) => a.y - b.y);
}
/** Reads one cleaned-up line. */
export async function readOne(cv, lang) {
  const w = await reader(lang); await w.setParameters({ tessedit_pageseg_mode: "7" });
  const { data } = await w.recognize(cv); return data.confidence > 25 ? data.text.replace(/[_|~^]+/g, " ").replace(/\s+/g, " ").trim() : "";
}
