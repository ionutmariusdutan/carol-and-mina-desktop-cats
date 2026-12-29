// Sprite-sheet slicing for "Create your own cat" (v4).
// Pure logic on {width,height,data:Uint8ClampedArray RGBA} so it can be unit-tested in Node.
// Mirrors breeds/slice.py: bg = median of corners, connected components (dist>25),
// row clustering, edge flood-fill background removal with feather+despill, speck cleanup,
// one scale per sheet (idle+sit median height -> 143), 200x160 canvas, feet 2px from bottom.
(function (root) {
'use strict';
const ANIMS = ['idle', 'walk', 'run', 'sit', 'sleep', 'jump', 'play', 'stretch'];
const CW = 200, CH = 160, TARGET_H = 143, BOTTOM = CH - 2;

function median(a) { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; }
function bgColor(img) {
  const { width: w, height: h, data } = img, rs = [], gs = [], bs = [];
  const corners = [[0, 0], [w - 20, 0], [0, h - 20], [w - 20, h - 20]];
  for (const [cx, cy] of corners) for (let y = Math.max(0, cy); y < Math.min(h, cy + 20); y++)
    for (let x = Math.max(0, cx); x < Math.min(w, cx + 20); x++) {
      const i = (y * w + x) * 4; rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
    }
  return [median(rs), median(gs), median(bs)];
}
function distAt(data, i, bg) {
  const dr = data[i] - bg[0], dg = data[i + 1] - bg[1], db = data[i + 2] - bg[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}
// Label connected components of a boolean mask (4-connectivity, iterative flood fill).
function label(mask, w, h) {
  const lab = new Int32Array(w * h), boxes = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || lab[s]) continue;
    const id = boxes.length + 1;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0;
    stack.length = 0; stack.push(s); lab[s] = id;
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0;
      n++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x + 1 > x1) x1 = x + 1; if (y + 1 > y1) y1 = y + 1;
      if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = id; stack.push(p - 1); }
      if (x < w - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = id; stack.push(p + 1); }
      if (y > 0 && mask[p - w] && !lab[p - w]) { lab[p - w] = id; stack.push(p - w); }
      if (y < h - 1 && mask[p + w] && !lab[p + w]) { lab[p + w] = id; stack.push(p + w); }
    }
    boxes.push({ x0, y0, x1, y1, n });
  }
  return { lab, boxes };
}
function findBoxes(img, bg) {
  const { width: w, height: h, data } = img;
  const mask = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) mask[p] = distAt(data, p * 4, bg) > 25 ? 1 : 0;
  let comps = label(mask, w, h).boxes.filter(b => b.n > 400);
  if (comps.length !== 32) {
    // Fallback: plain 4 rows x 8 cols grid.
    const boxes = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++)
      boxes.push({ x0: Math.round(c * w / 8), y0: Math.round(r * h / 4), x1: Math.round((c + 1) * w / 8), y1: Math.round((r + 1) * h / 4), n: 0 });
    return { boxes, fallback: true };
  }
  comps.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
  const rows = [];
  for (const c of comps) {
    const cy = (c.y0 + c.y1) / 2;
    const row = rows.find(r => Math.abs(r.reduce((s, x) => s + (x.y0 + x.y1) / 2, 0) / r.length - cy) < 40);
    if (row) row.push(c); else rows.push([c]);
  }
  const ordered = [];
  for (const r of rows) ordered.push(...r.sort((a, b) => a.x0 - b.x0));
  return { boxes: ordered, fallback: false };
}
// Cut one pose out: returns {width,height,data} trimmed RGBA with transparent background.
function cutout(img, box, bg, pad) {
  pad = pad == null ? 8 : pad;
  const W = img.width, H = img.height;
  const x0 = Math.max(0, box.x0 - pad), y0 = Math.max(0, box.y0 - pad);
  const x1 = Math.min(W, box.x1 + pad), y1 = Math.min(H, box.y1 + pad);
  const w = x1 - x0, h = y1 - y0;
  const data = new Uint8ClampedArray(w * h * 4), dist = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y + y0) * W + x + x0) * 4, di = (y * w + x) * 4;
    data[di] = img.data[si]; data[di + 1] = img.data[si + 1]; data[di + 2] = img.data[si + 2]; data[di + 3] = 255;
    dist[y * w + x] = distAt(img.data, si, bg);
  }
  // Background = near-bg pixels connected to the crop edge.
  const cand = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) cand[p] = dist[p] < 45 ? 1 : 0;
  const { lab, boxes } = label(cand, w, h);
  const border = new Set();
  for (let x = 0; x < w; x++) { border.add(lab[x]); border.add(lab[(h - 1) * w + x]); }
  for (let y = 0; y < h; y++) { border.add(lab[y * w]); border.add(lab[y * w + w - 1]); }
  border.delete(0);
  for (let p = 0; p < w * h; p++) {
    if (!border.has(lab[p])) continue;
    const a = Math.max(0, Math.min(1, (dist[p] - 10) / 30));
    data[p * 4 + 3] = Math.round(a * 255);
    if (a > 0.05 && a < 0.95) for (let c = 0; c < 3; c++)
      data[p * 4 + c] = Math.max(0, Math.min(255, (data[p * 4 + c] - (1 - a) * bg[c]) / a));
  }
  // Drop small disconnected specks (motion marks).
  const solid = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) solid[p] = data[p * 4 + 3] > 40 ? 1 : 0;
  const s2 = label(solid, w, h);
  if (s2.boxes.length > 1) {
    const maxN = Math.max(...s2.boxes.map(b => b.n));
    const keep = new Set(s2.boxes.map((b, i) => b.n >= Math.max(60, maxN * 0.02) ? i + 1 : 0));
    for (let p = 0; p < w * h; p++) if (solid[p] && !keep.has(s2.lab[p])) data[p * 4 + 3] = 0;
  }
  // Trim to alpha bbox.
  let tx0 = w, ty0 = h, tx1 = 0, ty1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (data[(y * w + x) * 4 + 3] > 20) { if (x < tx0) tx0 = x; if (y < ty0) ty0 = y; if (x + 1 > tx1) tx1 = x + 1; if (y + 1 > ty1) ty1 = y + 1; }
  if (tx1 <= tx0 || ty1 <= ty0) return { width: 1, height: 1, data: new Uint8ClampedArray(4) };
  const tw = tx1 - tx0, th = ty1 - ty0, out = new Uint8ClampedArray(tw * th * 4);
  for (let y = 0; y < th; y++) out.set(data.subarray(((y + ty0) * w + tx0) * 4, ((y + ty0) * w + tx1) * 4), y * tw * 4);
  return { width: tw, height: th, data: out };
}
// Slice a sheet into 32 normalized 200x160 RGBA frames in reading order.
// onProgress(done,total) optional. Returns {frames:[{name,width,height,data}], fallback, scale}
function sliceSheet(img, onProgress, anims) {
  anims = anims && anims.length ? anims : ANIMS;
  const bg = bgColor(img);
  const { boxes, fallback } = findBoxes(img, bg);
  const cuts = boxes.map((b, i) => { const c = cutout(img, b, bg); if (onProgress) onProgress(i + 1, 32); return c; });
  const ref = cuts.slice(0, 8).map(c => c.height);
  let scale = TARGET_H / median(ref);
  const maxw = Math.max(...cuts.map(c => c.width)) * scale;
  if (maxw > CW - 6) scale *= (CW - 6) / maxw;
  const frames = cuts.map((cut, idx) => ({
    name: anims[(idx / 8) | 0] + '_' + (idx % 8),
    width: cut.width, height: cut.height, data: cut.data,
    scaledW: Math.max(1, Math.round(cut.width * scale)),
    scaledH: Math.max(1, Math.round(cut.height * scale)),
  }));
  return { frames, fallback, scale, bg };
}
const api = { ANIMS, CW, CH, TARGET_H, BOTTOM, bgColor, findBoxes, cutout, sliceSheet };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.PET_SLICE = api;
})(typeof window !== 'undefined' ? window : globalThis);
