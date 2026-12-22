// 共用繪圖 / UI 工具
import { W, H } from './screen.js';
import { noise } from './gfx.js';

export const FONT = '"Zpix","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
export const COLOR = {
  bg: '#16221a', fg: '#f4f6ea', accent: '#ff7a3d', accent2: '#ffb347', dim: '#9aae94',
  panel: '#1e3226', panelEdge: '#c9d8ad', bad: '#ff5a4d', good: '#7ee35a', gold: '#ffd24a', ink: '#0d130f', sky: '#5ec8ff',
};
export const pointer = { x: -999, y: -999, down: false };   // 由 engine 更新,按鈕用來顯示按下效果

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const easeOut = k => 1 - Math.pow(1 - clamp(k), 3);
export const easeBack = k => { k = clamp(k); const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
export const rand = (a, b) => a + Math.random() * (b - a);

const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function shade(hex, amt) {   // amt>0 變亮, <0 變暗
  const f = c => Math.round(clamp(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt), 0, 255));
  const [r, g, b] = rgb(hex); return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export function mix(h1, h2, k) {
  const a = rgb(h1), b = rgb(h2); k = clamp(k);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
}

// o.depth = 立體厚度(px,往下擠出)、o.shine = 上亮下暗的金屬光澤、o.grad = [上色, 下色]
export function text(g, s, x, y, o = {}) {
  const { size = 16, color = COLOR.fg, align = 'left', base = 'top', weight = 'bold', outline = null, ow = 4, alpha = 1, glow = null, depth = 0, shine = false, grad = null } = o;
  g.save(); g.globalAlpha *= alpha;
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = base; g.lineJoin = 'round';
  if (depth > 0) {
    const dc = o.depthColor ?? outline ?? 'rgba(0,0,0,0.6)';
    g.fillStyle = dc; g.strokeStyle = dc; g.lineWidth = outline ? ow : 1;
    for (let i = depth; i >= 1; i -= 1) { if (outline) g.strokeText(s, x, y + i); g.fillText(s, x, y + i); }
  }
  if (outline) { g.lineWidth = ow; g.strokeStyle = outline; g.strokeText(s, x, y); }
  if (glow) { g.shadowColor = glow; g.shadowBlur = 14; }
  let fill = color;
  if ((shine || grad) && (grad || color[0] === '#')) {
    const top = base === 'middle' ? y - size * 0.55 : base === 'top' ? y : y - size, bot = top + size * 1.1;
    const gr = g.createLinearGradient(0, top, 0, bot);
    if (grad) { gr.addColorStop(0, grad[0]); gr.addColorStop(1, grad[1]); }
    else { gr.addColorStop(0, shade(color, 0.6)); gr.addColorStop(0.45, color); gr.addColorStop(1, shade(color, -0.22)); }
    fill = gr;
  }
  g.fillStyle = fill; g.fillText(s, x, y);
  g.restore();
}
const NOSTART = ',。、!?;:)」』…,.!?)%';
// 自動換行;o.limit = 只顯示前 N 個字(打字機效果用,排版不會跳動)
export function wrapText(g, s, x, y, maxW, lh, o = {}) {
  g.save(); g.font = `${o.weight ?? 'bold'} ${o.size ?? 16}px ${FONT}`;
  const lines = []; let line = '';
  for (const ch of s) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    if (line && g.measureText(line + ch).width > maxW && !NOSTART.includes(ch)) { lines.push(line); line = ch; } else line += ch;
  }
  lines.push(line); g.restore();
  let left = o.limit ?? Infinity;
  lines.forEach((l, i) => { if (left <= 0) return; const part = [...l].slice(0, left).join(''); left -= [...l].length; text(g, part, x, y + i * lh, o); });
  return y + lines.length * lh;
}

export function rect(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
export function rrect(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
  if (Array.isArray(r)) r = r[0];
  r = Math.min(r, w / 2, h / 2);
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export function fillRR(g, x, y, w, h, r, c) { rrect(g, x, y, w, h, r); g.fillStyle = c; g.fill(); }
export function vgrad(g, x, y, w, h, c1, c2) { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(x, y, w, h); }
export function circle(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2); g.fill(); }
export function ellipse(g, x, y, rx, ry, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2); g.fill(); }
export function hit(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

export function vignette(g, a = 0.5, color = '0,0,0') {
  const gr = g.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.72);
  gr.addColorStop(0, `rgba(${color},0)`); gr.addColorStop(1, `rgba(${color},${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}

// 立體面板:有厚度、落地陰影、斜面高光、材質雜訊、四角鉚釘
export function panel(g, x, y, w, h, { fill = COLOR.panel, edge = COLOR.panelEdge, r = 14, alpha = 0.97, rivets = true } = {}) {
  const hex = fill[0] === '#';
  g.save(); g.globalAlpha *= alpha;
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 26; g.shadowOffsetY = 12;
  fillRR(g, x, y + 5, w, h, r, hex ? shade(fill, -0.55) : 'rgba(0,0,0,0.6)');          // 厚度
  g.shadowColor = 'transparent';
  fillRR(g, x, y, w, h, r, fill);
  g.save(); rrect(g, x, y, w, h, r); g.clip();
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, 'rgba(255,255,255,0.14)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.02)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  noise(g, x, y, w, h, 0.07);
  const rg = g.createRadialGradient(x + w * 0.3, y, 0, x + w * 0.3, y, w * 0.8);           // 左上的光
  rg.addColorStop(0, 'rgba(255,240,210,0.12)'); rg.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = rg; g.fillRect(x, y, w, h);
  g.restore();
  rrect(g, x, y, w, h, r); g.lineWidth = 4.5; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.stroke();
  g.lineWidth = 2.5; g.strokeStyle = edge; g.stroke();
  const bev = g.createLinearGradient(0, y, 0, y + h);                                       // 斜面:上緣亮、下緣暗
  bev.addColorStop(0, 'rgba(255,255,255,0.45)'); bev.addColorStop(0.12, 'rgba(255,255,255,0.06)'); bev.addColorStop(0.9, 'rgba(0,0,0,0)'); bev.addColorStop(1, 'rgba(0,0,0,0.35)');
  rrect(g, x + 3, y + 3, w - 6, h - 6, Math.max(2, r - 3)); g.lineWidth = 1.5; g.strokeStyle = bev; g.stroke();
  if (rivets && w >= 120 && h >= 90) for (const [px, py] of [[x + 10, y + 10], [x + w - 10, y + 10], [x + 10, y + h - 10], [x + w - 10, y + h - 10]]) rivet(g, px, py, 2.6, edge);
  g.restore();
}
export function rivet(g, x, y, r, c = COLOR.panelEdge) {
  circle(g, x, y + 1, r, 'rgba(0,0,0,0.5)');
  const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, c[0] === '#' ? c : '#c9d8ad'); gr.addColorStop(1, c[0] === '#' ? shade(c, -0.6) : '#3a4030');
  circle(g, x, y, r, gr);
}

// 立體按鈕(有厚度,按下會整個沉下去),pulse=發光呼吸
export function button(g, r, label, { color = COLOR.accent, disabled = false, size = 19, textColor = '#2a1408', t = 0, pulse = false } = {}) {
  const base = disabled ? '#59605a' : color, D = 6, rad = Math.min(12, r.h / 2);
  const pressed = !disabled && pointer.down && hit(pointer, r);
  const dy = pressed ? D - 1 : 0;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  if (pulse && !disabled) { g.shadowColor = color; g.shadowBlur = 16 + Math.sin(t * 6) * 9; g.shadowOffsetY = 0; }
  fillRR(g, r.x, r.y + D, r.w, r.h, rad, shade(base, -0.55));                                 // 側面
  g.restore();
  const sg = g.createLinearGradient(r.x, 0, r.x + r.w, 0);                                    // 側面反光
  sg.addColorStop(0, 'rgba(255,255,255,0.12)'); sg.addColorStop(0.5, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.2)');
  fillRR(g, r.x, r.y + D, r.w, r.h, rad, sg);
  const y = r.y + dy;
  const gr = g.createLinearGradient(0, y, 0, y + r.h);
  gr.addColorStop(0, shade(base, 0.42)); gr.addColorStop(0.5, base); gr.addColorStop(1, shade(base, -0.18));
  rrect(g, r.x, y, r.w, r.h, rad); g.fillStyle = gr; g.fill();
  g.save(); rrect(g, r.x, y, r.w, r.h, rad); g.clip();
  const gl = g.createLinearGradient(0, y, 0, y + r.h * 0.5);                                   // 上半部玻璃光澤
  gl.addColorStop(0, 'rgba(255,255,255,0.45)'); gl.addColorStop(1, 'rgba(255,255,255,0.04)');
  g.fillStyle = gl; g.beginPath(); g.ellipse(r.x + r.w / 2, y - r.h * 0.1, r.w * 0.62, r.h * 0.55, 0, 0, Math.PI * 2); g.fill();
  if (pulse && !disabled) {                                                                     // 掃光
    const sx = r.x - 40 + ((t * 0.6) % 1.6) * (r.w + 80);
    const sh = g.createLinearGradient(sx - 20, 0, sx + 20, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.35)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(r.x, y, r.w, r.h);
  }
  g.restore();
  rrect(g, r.x, y, r.w, r.h, rad); g.lineWidth = 2; g.strokeStyle = shade(base, -0.6); g.stroke();
  rrect(g, r.x + 2, y + 2, r.w - 4, r.h - 4, Math.max(2, rad - 2)); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke();
  const tc = disabled ? '#2e322f' : textColor;
  text(g, label, r.x + r.w / 2, y + r.h / 2 + 2, { size, align: 'center', base: 'middle', color: 'rgba(255,255,255,0.35)' });   // 壓印效果
  text(g, label, r.x + r.w / 2, y + r.h / 2 + 1, { size, align: 'center', base: 'middle', color: tc });
}

export function star(g, cx, cy, r, fill, stroke = null) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath();
  if (stroke) { g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = stroke; g.stroke(); }
  if (typeof fill === 'string' && fill[0] === '#') {                 // 立體星星:左上亮、右下暗
    const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r * 1.1);
    gr.addColorStop(0, shade(fill, 0.75)); gr.addColorStop(0.45, fill); gr.addColorStop(1, shade(fill, -0.35)); g.fillStyle = gr;
  } else g.fillStyle = fill;
  g.fill();
}

export function drawFlame(g, cx, cy, s, t = 0, lit = true) {
  const f = lit ? 1 + Math.sin(t * 13 + cx) * 0.07 + Math.sin(t * 7.1) * 0.04 : 1;
  const layers = lit ? [['#ff3d1f', 1], ['#ff8f3d', 0.72], ['#ffe27a', 0.42]] : [['#363b34', 1], ['#474d44', 0.6]];
  g.save();
  if (lit) { g.shadowColor = '#ff6a2a'; g.shadowBlur = s * 0.6; }
  for (const [c, k] of layers) {
    const w = s * 0.42 * k, h = s * k * f;
    g.fillStyle = c; g.beginPath(); g.moveTo(cx, cy - h);
    g.quadraticCurveTo(cx + w * 1.4, cy - h * 0.35, cx + w, cy - w * 0.2);
    g.quadraticCurveTo(cx, cy + w * 0.9, cx - w, cy - w * 0.2);
    g.quadraticCurveTo(cx - w * 1.4, cy - h * 0.35, cx, cy - h); g.fill();
    g.shadowBlur = 0;
  }
  g.restore();
}
export function energyBar(g, energy, max, x, y, t) {
  text(g, '燒肉能量', x, y, { size: 12, color: COLOR.accent2, outline: COLOR.ink, ow: 3 });
  for (let i = 0; i < max; i++) drawFlame(g, x + 11 + i * 26, y + 46, 22, t + i * 0.7, i < energy);
}

// 方向箭頭('up'|'down'|'left'|'right'),'tap' 畫成「壓」字圓鈕
export function drawArrow(g, dir, cx, cy, s, color = COLOR.gold) {
  if (dir === 'tap') {
    g.save(); g.shadowColor = color; g.shadowBlur = 12;
    circle(g, cx, cy, s * 0.46, COLOR.ink); circle(g, cx, cy, s * 0.4, color); g.restore();
    text(g, '壓', cx, cy + 2, { size: s * 0.42, align: 'center', base: 'middle', color: COLOR.ink }); return;
  }
  const ang = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir];
  g.save(); g.translate(cx, cy); g.rotate(ang);
  g.beginPath(); g.moveTo(s * 0.5, 0); g.lineTo(0, -s * 0.45); g.lineTo(0, -s * 0.18); g.lineTo(-s * 0.48, -s * 0.18);
  g.lineTo(-s * 0.48, s * 0.18); g.lineTo(0, s * 0.18); g.lineTo(0, s * 0.45); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = COLOR.ink; g.stroke();
  g.shadowColor = color; g.shadowBlur = 12; g.fillStyle = color; g.fill(); g.restore();
}

export function bubble(g, x, y, w, h, tailX, tailDown = true, fill = '#fffdf2') {
  g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  fillRR(g, x, y, w, h, 14, fill);
  g.beginPath(); const ty = tailDown ? y + h : y;
  g.moveTo(tailX - 10, ty); g.lineTo(tailX, ty + (tailDown ? 16 : -16)); g.lineTo(tailX + 10, ty); g.fill();
  g.restore();
  rrect(g, x, y, w, h, 14); g.lineWidth = 2.5; g.strokeStyle = COLOR.ink; g.stroke();
}
