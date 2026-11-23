// 像素精靈圖:用字串畫像素,啟動時轉成小畫布,放大時保持銳利。
// def = { rows:[...], pal:{字元:顏色}, mirror:true(只寫左半邊,自動左右對稱), flat:true(不打光) }
// 之後要換成自己畫的 png:用 Assets.get('名稱') 拿到 Image,一樣用 g.drawImage 畫即可(也可以用 litImage 自動打光)。
//
// 畫質升級:
//   1. Scale2x:把像素邊緣細分一倍,斜線不再鋸齒,但仍保留像素風
//   2. 自動打光:從輪廓算出「厚度」與法線,左上主光 + 右側冷色輪廓光 + 腳底環境光遮蔽 → 有立體感
const UP = 2;                                   // 細分倍數(1 = 原始, 2 = Scale2x)
const L = norm([-0.5, -0.7, 0.62]);             // 主光方向(左上前方)

export function makeSprite(def, flip = false) {
  const key = flip ? '_cf' : '_c';
  if (def[key]) return def[key];
  let rows = def.mirror ? def.rows.map(r => r + [...r].reverse().join('')) : def.rows;
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  if (flip) rows = rows.map(r => [...r.padEnd(w, '.')].reverse().join(''));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  rows.forEach((r, j) => [...r].forEach((ch, i) => { const col = def.pal[ch]; if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } }));
  const out = def.flat ? c : litCanvas(c, UP);
  out._f = out.width / w;
  def[key] = out; return out;
}

// 把任何小圖(canvas / 已載入的 Image)細分 + 打光,回傳新畫布
export function litImage(src, up = UP) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0); return litCanvas(c, up);
}

function litCanvas(c, up) {
  let w = c.width, h = c.height;
  let px = new Uint32Array(c.getContext('2d').getImageData(0, 0, w, h).data.buffer.slice(0));
  for (let k = 1; k < up; k *= 2) { px = scale2x(px, w, h); w *= 2; h *= 2; }
  const n = w * h, A = new Float32Array(n);
  for (let i = 0; i < n; i++) A[i] = (px[i] >>> 24) > 8 ? 1 : 0;
  // 到輪廓的距離(兩次掃描的 chamfer distance)→ 圓弧厚度
  const D = new Float32Array(n), BIG = 1e6;
  for (let i = 0; i < n; i++) D[i] = A[i] ? BIG : 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : D[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!D[i]) continue; D[i] = Math.min(D[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!D[i]) continue; D[i] = Math.min(D[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414); }
  const R = 4 * up, Hm = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!A[i]) continue;
    const d = Math.min(1, D[i] / R), lum = luma(px[i]);
    Hm[i] = Math.sqrt(1 - (1 - d) * (1 - d)) * R * 0.9 + lum * up * 1.1;   // 輪廓圓弧 + 亮色凸起、暗線凹下
  }
  const hv = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : Hm[y * w + x];
  const img = new ImageData(w, h), o = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, p = px[i], a = p >>> 24;
    if (!A[i]) continue;
    const nx = (hv(x - 1, y) - hv(x + 1, y)) * 0.5, ny = (hv(x, y - 1) - hv(x, y + 1)) * 0.5, nv = norm([nx, ny, 1.4]);
    const lam = Math.max(0, nv[0] * L[0] + nv[1] * L[1] + nv[2] * L[2]);
    const spec = Math.pow(Math.max(0, 2 * lam * nv[2] - L[2]), 18) * 0.22;      // 小高光
    const rim = Math.max(0, nv[0]) * Math.max(0, 1 - D[i] / (1.6 * up)) * 0.55;  // 右側輪廓光(冷色)
    const ao = 1 - 0.22 * Math.pow(y / h, 3);                                    // 越靠近腳越暗
    const f = (0.5 + 0.74 * lam) * ao;
    const r = p & 255, gg = (p >> 8) & 255, b = (p >> 16) & 255;
    o[i * 4] = clamp8(r * f + 255 * spec + 90 * rim);
    o[i * 4 + 1] = clamp8(gg * f + 255 * spec + 130 * rim);
    o[i * 4 + 2] = clamp8(b * f + 245 * spec + 190 * rim);
    o[i * 4 + 3] = a;
  }
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  out.getContext('2d').putImageData(img, 0, 0); return out;
}

function scale2x(s, w, h) {
  const o = new Uint32Array(w * h * 4), W2 = w * 2;
  const P = (x, y) => s[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const E = P(x, y), B = P(x, y - 1), D = P(x - 1, y), F = P(x + 1, y), Hh = P(x, y + 1);
    let e0 = E, e1 = E, e2 = E, e3 = E;
    if (B !== Hh && D !== F) { if (D === B) e0 = D; if (B === F) e1 = F; if (D === Hh) e2 = D; if (Hh === F) e3 = F; }
    const i = y * 2 * W2 + x * 2; o[i] = e0; o[i + 1] = e1; o[i + W2] = e2; o[i + W2 + 1] = e3;
  }
  return o;
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function luma(p) { return ((p & 255) * 0.3 + ((p >> 8) & 255) * 0.59 + ((p >> 16) & 255) * 0.11) / 255; }
const clamp8 = v => v < 0 ? 0 : v > 255 ? 255 : v;

export function drawSprite(g, def, x, y, s = 3, { flip = false, anchor = 'bottom', alpha = 1, rot = 0, sx = 1, sy = 1 } = {}) {
  const c = makeSprite(def, flip), f = c._f || 1, w = c.width / f * s, h = c.height / f * s;
  g.save(); g.imageSmoothingEnabled = false; g.globalAlpha *= alpha;
  g.translate(x, y); if (rot) g.rotate(rot); g.scale(sx, sy);
  g.drawImage(c, -w / 2, anchor === 'bottom' ? -h : -h / 2, w, h);
  g.restore();
}
// 柔邊落地陰影(中心較深,邊緣漸淡)
export function shadow(g, x, y, rx, ry = rx * 0.3, a = 0.3) {
  g.save(); g.translate(x, y); g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx * 1.15);
  gr.addColorStop(0, `rgba(0,0,0,${a * 1.5})`); gr.addColorStop(0.55, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx * 1.15, 0, Math.PI * 2); g.fill(); g.restore();
}
