/* Paint-by-numbers engine (runs in a Web Worker).
   Photo -> smoothed -> k-means colours -> (optional) snap to paint mixes -> clean regions -> numbers. */
importScripts('../vendor/mixbox/mixbox.js');

const post = (type, data) => self.postMessage(Object.assign({ type }, data));
const progress = (step, pct) => post('progress', { step, pct });

/* ---------- colour maths ---------- */
function srgbToLin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) LIN[i] = srgbToLin(i);
function fLab(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
function rgbToLab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = (R * 0.2126 + G * 0.7152 + B * 0.0722);
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const fx = fLab(x), fy = fLab(y), fz = fLab(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function labToRgb(L, a, b) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = t => (t * t * t > 0.008856 ? t * t * t : (t - 16 / 116) / 7.787);
  const x = inv(fx) * 0.95047, y = inv(fy), z = inv(fz) * 1.08883;
  const R = x * 3.2406 + y * -1.5372 + z * -0.4986, G = x * -0.9689 + y * 1.8758 + z * 0.0415, B = x * 0.0557 + y * -0.2040 + z * 1.0570;
  const g = c => { c = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(c * 255))); };
  return [g(R), g(G), g(B)];
}
function deltaE2000(l1, l2) {
  const [L1, a1, b1] = l1, [L2, a2, b2] = l2, rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + Math.pow(25, 7))));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G);
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  let h1p = Math.atan2(b1, a1p) / rad; if (h1p < 0) h1p += 360;
  let h2p = Math.atan2(b2, a2p) / rad; if (h2p < 0) h2p += 360;
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * rad / 2);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) { if (Math.abs(h1p - h2p) > 180) hbp += (h1p + h2p < 360 ? 360 : -360); hbp /= 2; }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.20 * Math.cos((4 * hbp - 63) * rad);
  const dTh = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
  const Rc = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + Math.pow(25, 7)));
  const Sl = 1 + 0.015 * Math.pow(Lbp - 50, 2) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
  const Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T, Rt = -Math.sin(2 * dTh * rad) * Rc;
  return Math.sqrt(Math.pow(dLp / Sl, 2) + Math.pow(dCp / Sc, 2) + Math.pow(dHp / Sh, 2) + Rt * (dCp / Sc) * (dHp / Sh));
}

/* ---------- paint recipes (Mixbox) ---------- */
function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }
function buildRecipes(paints) {
  const lat = paints.map(p => mixbox.rgbToLatent(p.rgb[0], p.rgb[1], p.rgb[2]));
  const N = paints.length, out = [];
  const mixOf = (idx, parts) => {
    const tot = parts.reduce((s, v) => s + v, 0), z = new Array(mixbox.LATENT_SIZE).fill(0);
    for (let k = 0; k < idx.length; k++) { const l = lat[idx[k]], w = parts[k] / tot; for (let i = 0; i < z.length; i++) z[i] += l[i] * w; }
    return mixbox.latentToRgb(z);
  };
  const add = (idx, parts) => { const m = idx.length === 1 ? paints[idx[0]].rgb : mixOf(idx, parts); const rgb = [m[0] | 0, m[1] | 0, m[2] | 0]; out.push({ idx, parts, rgb, lab: rgbToLab(rgb[0], rgb[1], rgb[2]), n: idx.length, tot: parts.reduce((s, v) => s + v, 0) }); };
  for (let a = 0; a < N; a++) add([a], [1]);
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++)
    for (let p = 1; p <= 8; p++) for (let q = 1; q <= 8; q++) if (gcd(p, q) === 1) add([a, b], [p, q]);
  const maxT = N > 16 ? 3 : 5;
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) for (let c = b + 1; c < N; c++)
    for (let p = 1; p <= maxT; p++) for (let q = 1; q <= maxT; q++) for (let r = 1; r <= maxT; r++)
      if (gcd(gcd(p, q), r) === 1) add([a, b, c], [p, q, r]);
  return out;
}
function snapToRecipe(lab, recipes) {
  let best76 = Infinity;
  const d76 = new Float32Array(recipes.length);
  for (let i = 0; i < recipes.length; i++) { const l = recipes[i].lab; const d = Math.hypot(l[0] - lab[0], l[1] - lab[1], l[2] - lab[2]); d76[i] = d; if (d < best76) best76 = d; }
  let bi = -1, bc = Infinity, bde = 0;
  for (let i = 0; i < recipes.length; i++) {
    if (d76[i] > best76 + 18) continue;
    const r = recipes[i], de = deltaE2000(lab, r.lab);
    const cost = de + 2.5 * (r.n - 1) + (r.n === 3 ? 1.5 : 0) + 0.08 * r.tot;
    if (cost < bc) { bc = cost; bi = i; bde = de; }
  }
  return { i: bi, de: bde };
}

/* ---------- image ops ---------- */
function kuwahara(rgb, w, h, rad) {
  // edge-preserving smoothing using integral images
  const n = w * h, W1 = w + 1;
  const I = [0, 1, 2].map(() => new Float64Array(W1 * (h + 1)));
  const S = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let r0 = 0, r1 = 0, r2 = 0, rs = 0;
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 3, R = rgb[k], G = rgb[k + 1], B = rgb[k + 2], L = 0.299 * R + 0.587 * G + 0.114 * B;
      r0 += R; r1 += G; r2 += B; rs += L * L;
      const o = (y + 1) * W1 + x + 1, u = y * W1 + x + 1;
      I[0][o] = I[0][u] + r0; I[1][o] = I[1][u] + r1; I[2][o] = I[2][u] + r2;
      S[o] = S[u] + rs;
    }
  }
  const out = new Uint8ClampedArray(n * 3);
  const box = (A, x0, y0, x1, y1) => A[y1 * W1 + x1] - A[y0 * W1 + x1] - A[y1 * W1 + x0] + A[y0 * W1 + x0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let bestV = Infinity, bm0 = 0, bm1 = 0, bm2 = 0;
    for (let q = 0; q < 4; q++) {
      const x0 = Math.max(0, q & 1 ? x : x - rad), x1 = Math.min(w, q & 1 ? x + rad + 1 : x + 1);
      const y0 = Math.max(0, q & 2 ? y : y - rad), y1 = Math.min(h, q & 2 ? y + rad + 1 : y + 1);
      const cnt = (x1 - x0) * (y1 - y0);
      const m0 = box(I[0], x0, y0, x1, y1) / cnt, m1 = box(I[1], x0, y0, x1, y1) / cnt, m2 = box(I[2], x0, y0, x1, y1) / cnt;
      const ml = 0.299 * m0 + 0.587 * m1 + 0.114 * m2;
      const v = box(S, x0, y0, x1, y1) / cnt - ml * ml;
      if (v < bestV) { bestV = v; bm0 = m0; bm1 = m1; bm2 = m2; }
    }
    const k = (y * w + x) * 3; out[k] = bm0; out[k + 1] = bm1; out[k + 2] = bm2;
  }
  return out;
}
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function kmeans(L, A, B, n, K) {
  const rnd = mulberry32(12345), step = Math.max(1, Math.floor(n / 40000));
  const sL = [], sA = [], sB = [], sw = [];
  for (let i = 0; i < n; i += step) { sL.push(L[i]); sA.push(A[i]); sB.push(B[i]); const c = Math.hypot(A[i], B[i]); sw.push(1 + 3 * (c / 40) * (c / 40)); }
  const m = sL.length, C = [];
  // k-means++ init (weighted)
  let first = Math.floor(rnd() * m); C.push([sL[first], sA[first], sB[first]]);
  const D = new Float64Array(m).fill(Infinity);
  while (C.length < K) {
    const c = C[C.length - 1]; let tot = 0;
    for (let i = 0; i < m; i++) { const d = (sL[i] - c[0]) ** 2 + (sA[i] - c[1]) ** 2 + (sB[i] - c[2]) ** 2; if (d < D[i]) D[i] = d; tot += D[i] * sw[i]; }
    let r = rnd() * tot, j = 0; for (; j < m - 1; j++) { r -= D[j] * sw[j]; if (r <= 0) break; }
    C.push([sL[j], sA[j], sB[j]]);
  }
  const asg = new Int32Array(m);
  for (let it = 0; it < 25; it++) {
    const acc = C.map(() => [0, 0, 0, 0]); let moved = 0;
    for (let i = 0; i < m; i++) {
      let bd = Infinity, bk = 0;
      for (let k = 0; k < K; k++) { const c = C[k]; const d = (sL[i] - c[0]) ** 2 + (sA[i] - c[1]) ** 2 + (sB[i] - c[2]) ** 2; if (d < bd) { bd = d; bk = k; } }
      if (asg[i] !== bk) moved++; asg[i] = bk;
      const a = acc[bk], w = sw[i]; a[0] += sL[i] * w; a[1] += sA[i] * w; a[2] += sB[i] * w; a[3] += w;
    }
    for (let k = 0; k < K; k++) if (acc[k][3] > 0) C[k] = [acc[k][0] / acc[k][3], acc[k][1] / acc[k][3], acc[k][2] / acc[k][3]];
    if (it > 2 && moved < m * 0.002) break;
  }
  return C;
}
function modeFilter(lab, w, h, K, rad) {
  const out = new Uint8Array(w * h), cnt = new Int32Array(K + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const y0 = Math.max(0, y - rad), y1 = Math.min(h - 1, y + rad), x0 = Math.max(0, x - rad), x1 = Math.min(w - 1, x + rad);
    let best = lab[y * w + x], bc = 0;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { const v = lab[yy * w + xx]; const c = ++cnt[v]; if (c > bc) { bc = c; best = v; } }
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) cnt[lab[yy * w + xx]] = 0;
    out[y * w + x] = best;
  }
  return out;
}
function components(lab, w, h) {
  const n = w * h, comp = new Int32Array(n).fill(-1), stack = new Int32Array(n);
  const color = [], area = [];
  let nc = 0;
  for (let s = 0; s < n; s++) {
    if (comp[s] !== -1) continue;
    const v = lab[s]; let sp = 0, a = 0; stack[sp++] = s; comp[s] = nc;
    while (sp) {
      const k = stack[--sp]; a++;
      const x = k % w;
      if (x > 0 && comp[k - 1] === -1 && lab[k - 1] === v) { comp[k - 1] = nc; stack[sp++] = k - 1; }
      if (x < w - 1 && comp[k + 1] === -1 && lab[k + 1] === v) { comp[k + 1] = nc; stack[sp++] = k + 1; }
      if (k >= w && comp[k - w] === -1 && lab[k - w] === v) { comp[k - w] = nc; stack[sp++] = k - w; }
      if (k < n - w && comp[k + w] === -1 && lab[k + w] === v) { comp[k + w] = nc; stack[sp++] = k + w; }
    }
    color.push(v); area.push(a); nc++;
  }
  return { comp, color, area, nc };
}
function innerDistance(comp, w, h) {
  // chamfer (3,4) distance to the nearest region border, in pixels
  const n = w * h, d = new Float32Array(n), INF = 1e9;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, c = comp[k];
    const border = x === 0 || y === 0 || x === w - 1 || y === h - 1 || comp[k - 1] !== c || comp[k + 1] !== c || comp[k - w] !== c || comp[k + w] !== c;
    d[k] = border ? 1 : INF;
  }
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x; if (d[k] === 1) continue;
    d[k] = Math.min(d[k], d[k - 1] + 1, d[k - w] + 1, d[k - w - 1] + 1.414, d[k - w + 1] + 1.414);
  }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x >= 1; x--) {
    const k = y * w + x; if (d[k] === 1) continue;
    d[k] = Math.min(d[k], d[k + 1] + 1, d[k + w] + 1, d[k + w + 1] + 1.414, d[k + w - 1] + 1.414);
  }
  return d;
}
function mergeSmall(lab, w, h, rmin, amin) {
  for (let it = 0; it < 30; it++) {
    const { comp, color, area, nc } = components(lab, w, h);
    const dist = innerDistance(comp, w, h);
    const maxr = new Float32Array(nc);
    for (let k = 0; k < w * h; k++) if (dist[k] > maxr[comp[k]]) maxr[comp[k]] = dist[k];
    const bad = new Uint8Array(nc); let nbad = 0;
    for (let c = 0; c < nc; c++) if (area[c] < amin || maxr[c] < rmin) { bad[c] = 1; nbad++; }
    if (!nbad) return lab;
    const tally = new Map();
    const note = (c, nb) => {
      const v = color[nb], good = bad[nb] ? 1 : 1000; let t = tally.get(c); if (!t) tally.set(c, t = new Map());
      t.set(v, (t.get(v) || 0) + good);
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x, c = comp[k]; if (!bad[c]) continue;
      if (x > 0 && comp[k - 1] !== c) note(c, comp[k - 1]);
      if (x < w - 1 && comp[k + 1] !== c) note(c, comp[k + 1]);
      if (y > 0 && comp[k - w] !== c) note(c, comp[k - w]);
      if (y < h - 1 && comp[k + w] !== c) note(c, comp[k + w]);
    }
    const target = new Int16Array(nc).fill(-1);
    for (const [c, t] of tally) { let bv = -1, bn = -1; for (const [v, s] of t) if (s > bn) { bn = s; bv = v; } target[c] = bv; }
    for (let k = 0; k < w * h; k++) { const t = target[comp[k]]; if (t >= 0) lab[k] = t; }
    progress('Cleaning small areas', 70 + Math.min(20, it * 2));
  }
  return lab;
}

/* ---------- main ---------- */
// number positions for an edited label map (values are the colour numbers)
function regionsFor(lab, w, h) {
  const n = w * h, { comp, color, nc } = components(lab, w, h);
  const dist = innerDistance(comp, w, h);
  const best = new Float32Array(nc), bpos = new Int32Array(nc);
  for (let k = 0; k < n; k++) { const c = comp[k]; if (dist[k] > best[c]) { best[c] = dist[k]; bpos[c] = k; } }
  const regions = []; for (let c = 0; c < nc; c++) regions.push([bpos[c] % w, Math.floor(bpos[c] / w), color[c], Math.round(best[c] * 10) / 10]);
  return regions;
}

self.onmessage = (ev) => {
  const m = ev.data;
  if (m.type === 'regions') {
    try { self.postMessage({ type: 'regions', id: m.id, regions: regionsFor(m.labels, m.w, m.h) }); }
    catch (e) { post('error', { id: m.id, message: e && e.message ? e.message : String(e) }); }
    return;
  }
  if (m.type === 'recipe') {
    try {
      const lab = rgbToLab(m.rgb[0], m.rgb[1], m.rgb[2]);
      if (!m.paints || m.paints.length < 2) { self.postMessage({ type: 'recipe', id: m.id, rgb: m.rgb, recipe: null, de: 0 }); return; }
      const recipes = buildRecipes(m.paints), s = snapToRecipe(lab, recipes), r = recipes[s.i];
      self.postMessage({ type: 'recipe', id: m.id, rgb: r.rgb, de: Math.round(s.de * 10) / 10, recipe: r.idx.map((pi, k) => ({ name: m.paints[pi].name, parts: r.parts[k] })) });
    } catch (e) { post('error', { id: m.id, message: e && e.message ? e.message : String(e) }); }
    return;
  }
  if (m.type !== 'process') return;
  try {
    const { w, h, rgba, settings, paints } = m, n = w * h;
    progress('Smoothing the photo', 5);
    const rgb = new Uint8ClampedArray(n * 3);
    for (let i = 0; i < n; i++) { rgb[i * 3] = rgba[i * 4]; rgb[i * 3 + 1] = rgba[i * 4 + 1]; rgb[i * 3 + 2] = rgba[i * 4 + 2]; }
    let sm = kuwahara(rgb, w, h, settings.smooth);
    if (settings.smooth2) sm = kuwahara(sm, w, h, settings.smooth2);
    progress('Finding colours', 25);
    const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
    for (let i = 0; i < n; i++) { const l = rgbToLab(sm[i * 3], sm[i * 3 + 1], sm[i * 3 + 2]); L[i] = l[0]; A[i] = l[1]; B[i] = l[2]; }
    const centres = kmeans(L, A, B, n, settings.colours);
    let palette; // [{lab, rgb, recipe|null, de}]
    if (paints && paints.length) {
      progress('Matching your paints', 40);
      const recipes = buildRecipes(paints), seen = new Map();
      for (const c of centres) {
        const s = snapToRecipe(c, recipes);
        if (!seen.has(s.i)) seen.set(s.i, s.de);
      }
      palette = [...seen].map(([i, de]) => { const r = recipes[i]; return { lab: r.lab, rgb: r.rgb, de, recipe: r.idx.map((pi, k) => ({ name: paints[pi].name, parts: r.parts[k] })) }; });
    } else {
      palette = centres.map(c => ({ lab: c, rgb: labToRgb(c[0], c[1], c[2]), recipe: null, de: 0 }));
    }
    progress('Drawing areas', 55);
    const K = palette.length; let lab = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      let bd = Infinity, bk = 0;
      for (let k = 0; k < K; k++) { const p = palette[k].lab; const d = (L[i] - p[0]) ** 2 + (A[i] - p[1]) ** 2 + (B[i] - p[2]) ** 2; if (d < bd) { bd = d; bk = k; } }
      lab[i] = bk;
    }
    lab = modeFilter(lab, w, h, K, 2);
    lab = modeFilter(lab, w, h, K, 2);
    progress('Cleaning small areas', 70);
    lab = mergeSmall(lab, w, h, settings.rmin, settings.amin);
    progress('Placing numbers', 92);
    const { comp, color, area, nc } = components(lab, w, h);
    const dist = innerDistance(comp, w, h);
    const best = new Float32Array(nc), bpos = new Int32Array(nc);
    for (let k = 0; k < n; k++) { const c = comp[k]; if (dist[k] > best[c]) { best[c] = dist[k]; bpos[c] = k; } }
    // number colours dark -> light, drop unused
    const used = [...new Set(color)].sort((a, b) => palette[a].lab[0] - palette[b].lab[0]);
    const num = new Uint8Array(K); used.forEach((k, j) => num[k] = j + 1);
    const counts = new Array(K).fill(0); for (let k = 0; k < n; k++) counts[lab[k]]++;
    const out = new Uint8Array(n); for (let k = 0; k < n; k++) out[k] = num[lab[k]];
    const colours = used.map(k => ({ n: num[k], rgb: palette[k].rgb, recipe: palette[k].recipe, de: Math.round(palette[k].de * 10) / 10, area: Math.round(1000 * counts[k] / n) / 10 }));
    const regions = []; for (let c = 0; c < nc; c++) regions.push([bpos[c] % w, Math.floor(bpos[c] / w), num[color[c]], Math.round(best[c] * 10) / 10]);
    progress('Done', 100);
    self.postMessage({ type: 'result', w, h, labels: out, colours, regions }, [out.buffer]);
  } catch (e) {
    post('error', { message: e && e.message ? e.message : String(e) });
  }
};
