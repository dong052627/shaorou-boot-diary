// 畫質工具:發光貼圖、柔光、光束、浮塵、質感雜訊。所有場景與特效共用。
import { W, H } from './screen.js';

// 任意顏色字串 → 指定透明度的 rgba(支援 #rgb / #rrggbb / rgb() / rgba())
export function colorA(c, a) {
  if (c[0] === '#') {
    let h = c.slice(1); if (h.length === 3) h = [...h].map(x => x + x).join('');
    const n = parseInt(h, 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const m = c.match(/[\d.]+/g) || [255, 255, 255];
  const base = m.length > 3 ? +m[3] : 1;
  return `rgba(${m[0]},${m[1]},${m[2]},${a * base})`;
}

const cache = new Map();
const mk = (key, size, draw) => {
  let c = cache.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); cache.set(key, c); return c;
};
// 發光點:白色核心 + 彩色光暈(用 'lighter' 疊加最漂亮)
export const glowTex = color => mk('g' + color, 64, (x, s) => {
  const gr = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, colorA(color, 1)); gr.addColorStop(0.35, colorA(color, 0.45));
  gr.addColorStop(0.7, colorA(color, 0.1)); gr.addColorStop(1, colorA(color, 0)); x.fillStyle = gr; x.fillRect(0, 0, s, s);
});
// 柔邊圓(煙、霧、陰影)
export const softTex = color => mk('s' + color, 64, (x, s) => {
  const gr = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, colorA(color, 1)); gr.addColorStop(0.45, colorA(color, 0.7)); gr.addColorStop(1, colorA(color, 0));
  x.fillStyle = gr; x.fillRect(0, 0, s, s);
});
// 細雜訊(面板、地面質感)
export const noiseTex = () => mk('noise', 96, (x, s) => {
  const d = x.createImageData(s, s);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.random() * 60; }
  x.putImageData(d, 0, 0);
});
let noisePat = null;
export function noise(g, x, y, w, h, a = 0.06) {
  noisePat ??= g.createPattern(noiseTex(), 'repeat');
  g.save(); g.globalAlpha *= a; g.fillStyle = noisePat; g.fillRect(x, y, w, h); g.restore();
}

// 發光(疊加)。r = 光暈半徑
export function glow(g, x, y, r, color = '#ffd27a', a = 1) {
  if (r <= 0 || a <= 0) return;
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= a; g.imageSmoothingEnabled = true;
  g.drawImage(glowTex(color), x - r, y - r, r * 2, r * 2); g.restore();
}
export function soft(g, x, y, rx, ry, color, a = 1) {
  g.save(); g.globalAlpha *= a; g.imageSmoothingEnabled = true;
  g.drawImage(softTex(color), x - rx, y - ry, rx * 2, ry * 2); g.restore();
}

// 體積光束:從 (x,y) 往 ang 方向射出 n 道會緩慢擺動的光
export function rays(g, x, y, t, { n = 5, ang = Math.PI / 2, spread = 0.9, len = 520, width = 0.08, color = '#ffe8b0', a = 0.18, speed = 0.4 } = {}) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : i / (n - 1) - 0.5;
    const an = ang + k * spread + Math.sin(t * speed + i * 1.7) * 0.05, w = width * (0.6 + 0.4 * Math.sin(t * speed * 1.3 + i * 2.3) ** 2);
    const alpha = a * (0.55 + 0.45 * Math.sin(t * speed * 0.9 + i * 3.1) ** 2);
    const gr = g.createLinearGradient(x, y, x + Math.cos(an) * len, y + Math.sin(an) * len);
    gr.addColorStop(0, colorA(color, alpha)); gr.addColorStop(1, colorA(color, 0));
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + Math.cos(an - w) * len, y + Math.sin(an - w) * len); g.lineTo(x + Math.cos(an + w) * len, y + Math.sin(an + w) * len);
    g.closePath(); g.fill();
  }
  g.restore();
}

// 空氣中的浮塵 / 光點(不佔狀態,純粹由時間算出位置)
export function motes(g, t, { n = 24, x = 0, y = 0, w = W, h = H, color = '#ffe2a8', size = 2.2, a = 0.7, rise = 12, seed = 1 } = {}) {
  g.save(); g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = true;
  const tex = glowTex(color);
  for (let i = 0; i < n; i++) {
    const r1 = frac(Math.sin((i + 1) * 12.9898 * seed) * 43758.5), r2 = frac(Math.sin((i + 1) * 78.233 * seed) * 12345.7), r3 = frac(r1 * 7.13 + r2);
    const px = x + frac(r1 + Math.sin(t * 0.21 + i) * 0.03) * w;
    const py = y + frac(r2 - t * rise / h * (0.5 + r3)) * h;
    const tw = 0.5 + 0.5 * Math.sin(t * (1.5 + r3 * 2) + i * 2.1), s = size * (0.6 + r3 * 0.9) * 3;
    g.globalAlpha = a * tw * Math.min(1, Math.min(py - y, y + h - py) / 30);
    g.drawImage(tex, px - s, py - s, s * 2, s * 2);
  }
  g.restore();
}
const frac = v => v - Math.floor(v);

// 景深霧:讓遠處的東西被空氣淡化
export function fog(g, y0, y1, color, a0 = 0, a1 = 0.6, x = 0, w = W) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, colorA(color, a0)); gr.addColorStop(1, colorA(color, a1));
  g.fillStyle = gr; g.fillRect(x, y0, w, y1 - y0);
}

// 立體方塊(正面 + 頂面 + 側面),做建築、箱子用。d = 深度(往右上斜)
export function box3d(g, x, y, w, h, d, front, { top = null, side = null, dx = 0.55, dy = -0.45 } = {}) {
  const ox = d * dx, oy = d * dy;
  g.fillStyle = top ?? lighten(front, 0.25);
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + ox, y + oy); g.lineTo(x + w + ox, y + oy); g.lineTo(x + w, y); g.closePath(); g.fill();
  g.fillStyle = side ?? lighten(front, -0.3);
  g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w + ox, y + oy); g.lineTo(x + w + ox, y + h + oy); g.lineTo(x + w, y + h); g.closePath(); g.fill();
  g.fillStyle = front; g.fillRect(x, y, w, h);
}
export function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16), f = c => Math.round(Math.max(0, Math.min(255, amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
