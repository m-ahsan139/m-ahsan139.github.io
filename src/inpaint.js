/**
 * Fills a hole in a picture using only what is already around it.
 * Smooth surroundings are continued smoothly. Textured ones are rebuilt from
 * matching patches elsewhere in the same picture (PatchMatch).
 *
 * rgba: Uint8ClampedArray, mask: Uint8Array (1 = fill), both w*h.
 * Returns a new rgba array.
 */
export function inpaint(rgba, w, h, mask, onProgress = () => {}) {
  const smooth = harmonic(rgba, w, h, mask);
  const rough = roughness(rgba, w, h, mask);
  if (rough.wideOdd < 0.01 && rough.wide < rough.fine * 1.5 + 0.9 && rough.fine < 5) return grain(smooth, w, h, mask, rough.fine);
  return patchFill(rgba, w, h, mask, smooth, onProgress);
}

/** Smooth continuation from the edges of the hole. Coarse to fine, so big holes settle quickly. */
export function harmonic(rgba, w, h, mask) {
  const levels = [];
  let img = new Float32Array(w * h * 3), known = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) if (!mask[i]) { known[i] = 1; for (let c = 0; c < 3; c++) img[i * 3 + c] = rgba[i * 4 + c]; }
  levels.push({ img, known, w, h });
  while (Math.min(levels.at(-1).w, levels.at(-1).h) > 2 && levels.at(-1).known.some((k) => !k)) {
    const a = levels.at(-1), nw = (a.w + 1) >> 1, nh = (a.h + 1) >> 1;
    const ni = new Float32Array(nw * nh * 3), nk = new Float32Array(nw * nh);
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const i = y * a.w + x; if (!a.known[i]) continue;
      const j = (y >> 1) * nw + (x >> 1); nk[j]++;
      for (let c = 0; c < 3; c++) ni[j * 3 + c] += a.img[i * 3 + c];
    }
    for (let j = 0; j < nw * nh; j++) if (nk[j]) { for (let c = 0; c < 3; c++) ni[j * 3 + c] /= nk[j]; nk[j] = 1; }
    levels.push({ img: ni, known: nk, w: nw, h: nh });
  }
  for (let l = levels.length - 1; l >= 0; l--) {
    const a = levels[l], up = levels[l + 1], holes = [];
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const i = y * a.w + x; if (a.known[i]) continue;
      holes.push(i);
      if (up) { const j = (y >> 1) * up.w + (x >> 1); for (let c = 0; c < 3; c++) a.img[i * 3 + c] = up.img[j * 3 + c]; }
    }
    for (let it = 0; it < (l ? 60 : 40); it++) for (const i of holes) {
      const x = i % a.w, y = (i / a.w) | 0; let n = 0, r = 0, g = 0, b = 0;
      const add = (j) => { n++; r += a.img[j * 3]; g += a.img[j * 3 + 1]; b += a.img[j * 3 + 2]; };
      if (x) add(i - 1); if (x < a.w - 1) add(i + 1); if (y) add(i - a.w); if (y < a.h - 1) add(i + a.w);
      a.img[i * 3] = r / n; a.img[i * 3 + 1] = g / n; a.img[i * 3 + 2] = b / n;
    }
  }
  const out = new Uint8ClampedArray(rgba);
  for (let i = 0; i < w * h; i++) if (mask[i]) { for (let c = 0; c < 3; c++) out[i * 4 + c] = levels[0].img[i * 3 + c]; out[i * 4 + 3] = 255; }
  return out;
}

/** How busy the picture is close to the hole, for fine grain and for wider marks such as wood lines. */
function roughness(rgba, w, h, mask) {
  const near = grow(mask, w, h, 14), res = {};
  for (const [name, s] of [["fine", 2], ["wide", 7]]) {
    let sum = 0, n = 0, odd = 0;
    for (let y = s; y < h - s; y++) for (let x = s; x < w - s; x++) {
      const i = y * w + x; if (!near[i] || mask[i]) continue;
      let m = 0, k = 0;
      for (let dy = -s; dy <= s; dy += s) for (let dx = -s; dx <= s; dx += s) { const j = i + dy * w + dx; if (mask[j]) continue; m += lum(rgba, j); k++; }
      if (k < 5) continue;
      const v = Math.abs(lum(rgba, i) - m / k); sum += v; n++; if (v > 18) odd++;
    }
    res[name] = n ? sum / n : 0; res[name + "Odd"] = n ? odd / n : 0;
  }
  return res;
}
const lum = (d, i) => d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;

function grain(out, w, h, mask, level) {
  if (level < 0.6) return out;
  for (let i = 0; i < w * h; i++) if (mask[i]) { const g = (Math.random() + Math.random() + Math.random() - 1.5) * level * 1.7; for (let c = 0; c < 3; c++) out[i * 4 + c] += g; }
  return out;
}

export function grow(mask, w, h, r) {
  const a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let last = -1e9; const o = y * w;
    for (let x = 0; x < w; x++) { if (mask[o + x]) last = x; if (x - last <= r) a[o + x] = 1; }
    last = 1e9; for (let x = w - 1; x >= 0; x--) { if (mask[o + x]) last = x; if (last - x <= r) a[o + x] = 1; } }
  for (let x = 0; x < w; x++) { let last = -1e9;
    for (let y = 0; y < h; y++) { if (a[y * w + x]) last = y; if (y - last <= r) b[y * w + x] = 1; }
    last = 1e9; for (let y = h - 1; y >= 0; y--) { if (a[y * w + x]) last = y; if (last - y <= r) b[y * w + x] = 1; } }
  return b;
}

const R = 3; // 7x7 patches
function patchFill(rgba, w, h, mask, guess, onProgress) {
  // Pyramid
  const pyr = [{ w, h, mask, img: rgb(rgba, w * h) }];
  let holes = 0; for (const m of mask) holes += m;
  while (holes > 0 && Math.min(pyr.at(-1).w, pyr.at(-1).h) > 44 && pyr.length < 7) {
    const a = pyr.at(-1), nw = a.w >> 1, nh = a.h >> 1, m = new Uint8Array(nw * nh), im = new Float32Array(nw * nh * 3);
    let left = 0;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let n = 0; const j = y * nw + x, acc = [0, 0, 0];
      for (let d = 0; d < 4; d++) { const i = (y * 2 + (d >> 1)) * a.w + x * 2 + (d & 1); if (a.mask[i]) continue; n++; for (let c = 0; c < 3; c++) acc[c] += a.img[i * 3 + c]; }
      if (n < 4) { m[j] = 1; left++; }
      if (n) for (let c = 0; c < 3; c++) im[j * 3 + c] = acc[c] / n;
    }
    if (nw * nh - left < 400) break;
    pyr.push({ w: nw, h: nh, mask: m, img: im });
    if (left < 40) break;
  }
  let nnf = null;
  for (let l = pyr.length - 1; l >= 0; l--) {
    const L = pyr[l], { w: W, h: H, mask: M, img: I } = L;
    const near = grow(M, W, H, R), inner = [], targets = [], valid = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (M[i]) inner.push(i);
      const fits = x >= R && y >= R && x < W - R && y < H - R;
      if (near[i]) targets.push(i); else if (fits) valid.push(i);
    }
    if (valid.length < 20) continue;
    const ok = new Uint8Array(W * H); for (const v of valid) ok[v] = 1;
    const f = new Int32Array(W * H).fill(-1), dist = new Float32Array(W * H).fill(1e12);
    const pick = () => valid[(Math.random() * valid.length) | 0];
    if (nnf) { // Carry the match over from the coarser picture
      for (const t of targets) {
        const x = t % W, y = (t / W) | 0, cx = Math.min(nnf.w - 1, x >> 1), cy = Math.min(nnf.h - 1, y >> 1), s = nnf.f[cy * nnf.w + cx];
        if (s < 0) { f[t] = pick(); continue; }
        const j = ((s / nnf.w) | 0) * 2 * W + (y & 1) * W + (s % nnf.w) * 2 + (x & 1);
        f[t] = j < W * H && ok[j] ? j : pick();
      }
      vote(I, W, H, inner, f, dist, true);
    } else {
      const g = rgb(shrink(guess, w, h, W, H), W * H);
      for (const i of inner) for (let c = 0; c < 3; c++) I[i * 3 + c] = g[i * 3 + c];
      for (const t of targets) f[t] = pick();
    }
    const rounds = l === 0 ? (inner.length > 60000 ? 1 : 2) : l === pyr.length - 1 ? 14 : 5;
    for (let em = 0; em < rounds; em++) {
      for (const t of targets) dist[t] = cost(I, W, H, t, f[t], 1e12);
      search(I, W, H, targets, f, dist, ok, inner.length > 60000 && l === 0 ? 2 : 4);
      vote(I, W, H, inner, f, dist, false, l === 0 && em === rounds - 1);
      onProgress(((pyr.length - 1 - l) + (em + 1) / rounds) / pyr.length);
    }
    nnf = { f, w: W, h: H };
  }
  const out = new Uint8ClampedArray(rgba), F = pyr[0].img;
  for (let i = 0; i < w * h; i++) if (mask[i]) { for (let c = 0; c < 3; c++) out[i * 4 + c] = F[i * 3 + c]; out[i * 4 + 3] = 255; }
  return seam(rgba, out, w, h, mask);
}

function cost(I, W, H, a, b, stop) {
  const ax = a % W, ay = (a / W) | 0; let s = 0, n = 0;
  for (let dy = -R; dy <= R; dy++) {
    const y = ay + dy; if (y < 0 || y >= H) continue;
    for (let dx = -R; dx <= R; dx++) {
      const x = ax + dx; if (x < 0 || x >= W) continue;
      const p = (y * W + x) * 3, q = (b + dy * W + dx) * 3;
      const r = I[p] - I[q], g = I[p + 1] - I[q + 1], l = I[p + 2] - I[q + 2];
      s += r * r + g * g + l * l; n++;
    }
    if (s > stop * 49) return 1e12;
  }
  return s / n;
}

function search(I, W, H, targets, f, dist, ok, passes) {
  const span = Math.max(W, H), at = new Uint8Array(W * H); for (const t of targets) at[t] = 1;
  const attempt = (t, b) => { if (b < 0 || b >= W * H || !ok[b] || b === f[t]) return; const d = cost(I, W, H, t, b, dist[t]); if (d < dist[t]) { dist[t] = d; f[t] = b; } };
  for (let p = 0; p < passes; p++) {
    const back = p & 1, s = back ? 1 : -1;
    for (let k = 0; k < targets.length; k++) {
      const t = targets[back ? targets.length - 1 - k : k], x = t % W;
      if (x + s >= 0 && x + s < W && at[t + s]) attempt(t, f[t + s] - s);
      const v = t + s * W; if (v >= 0 && v < W * H && at[v]) attempt(t, f[v] - s * W);
      const bx = f[t] % W, by = (f[t] / W) | 0;
      for (let r = span; r >= 1; r *= 0.45) {
        const nx = (bx + (Math.random() * 2 - 1) * r) | 0, ny = (by + (Math.random() * 2 - 1) * r) | 0;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) attempt(t, ny * W + nx);
      }
    }
  }
}

function vote(I, W, H, inner, f, dist, first, sharp) {
  let sigma = 1;
  if (!first) { const s = []; for (let k = 0; k < inner.length; k += Math.max(1, (inner.length / 500) | 0)) s.push(dist[inner[k]]); s.sort((a, b) => a - b); sigma = Math.max(4, s[(s.length * 0.6) | 0] || 1); }
  const next = new Float32Array(inner.length * 3), reach = sharp ? 1 : R;
  for (let k = 0; k < inner.length; k++) {
    const i = inner[k], x = i % W, y = (i / W) | 0; let sum = 0, r = 0, g = 0, b = 0;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const t = ny * W + nx; if (f[t] < 0) continue;
      const q = (f[t] - dy * W - dx) * 3; if (q < 0) continue;
      const wgt = first ? (dx || dy ? 0.0001 : 1) : Math.exp(-dist[t] / (2 * sigma) * (sharp ? 4 : 1)) * (dx || dy ? 1 : 2) + 1e-9;
      sum += wgt; r += I[q] * wgt; g += I[q + 1] * wgt; b += I[q + 2] * wgt;
    }
    if (sum) { next[k * 3] = r / sum; next[k * 3 + 1] = g / sum; next[k * 3 + 2] = b / sum; } else for (let c = 0; c < 3; c++) next[k * 3 + c] = I[i * 3 + c];
  }
  for (let k = 0; k < inner.length; k++) for (let c = 0; c < 3; c++) I[inner[k] * 3 + c] = next[k * 3 + c];
}

/** Spreads any small brightness step at the hole's edge across the fill, so no outline shows. */
function seam(src, out, w, h, mask) {
  const ring = new Uint8ClampedArray(w * h * 4), hole = new Uint8Array(w * h).fill(1); let any = false;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (mask[i]) continue;
    let n = 0; const d = [0, 0, 0];
    for (const j of [i - 1, i + 1, i - w, i + w]) if (mask[j]) { n++; for (let c = 0; c < 3; c++) d[c] += src[i * 4 + c] - out[j * 4 + c]; }
    if (!n) { hole[i] = 0; for (let c = 0; c < 3; c++) ring[i * 4 + c] = 128; continue; }
    any = true; hole[i] = 0; for (let c = 0; c < 3; c++) ring[i * 4 + c] = 128 + Math.max(-24, Math.min(24, d[c] / n));
  }
  if (!any) return out;
  for (let i = 0; i < w * h; i++) hole[i] = mask[i];
  const fix = harmonic(ring, w, h, hole);
  for (let i = 0; i < w * h; i++) if (mask[i]) for (let c = 0; c < 3; c++) out[i * 4 + c] += fix[i * 4 + c] - 128;
  return out;
}

const rgb = (d, n) => { const f = new Float32Array(n * 3); for (let i = 0; i < n; i++) { f[i * 3] = d[i * 4]; f[i * 3 + 1] = d[i * 4 + 1]; f[i * 3 + 2] = d[i * 4 + 2]; } return f; };
function shrink(d, w, h, W, H) { const o = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = Math.min(h - 1, ((y + 0.5) * h / H) | 0) * w + Math.min(w - 1, ((x + 0.5) * w / W) | 0); for (let c = 0; c < 4; c++) o[(y * W + x) * 4 + c] = d[i * 4 + c]; } return o; }
