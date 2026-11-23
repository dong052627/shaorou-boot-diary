// 營區背景(白天 / 黃昏 / 夜晚):天空、遠山空氣透視、營舍、司令台、國旗、透視集合場。
// 靜態部分依解析度快取成一張圖,每幀只畫會動的東西(雲、旗、光束、浮塵)→ 手機也順。
import { W, H } from './screen.js';
import { glow, soft, rays, motes, fog, box3d, lighten, noise } from './gfx.js';
import { text } from './ui.js';

const V = {
  day: {
    sky: ['#2f7fcf', '#8fc4ea', '#e2f1ef'], far: '#86a9b9', near: '#557f5f', haze: '#d9edf0', hazeA: 0.55,
    wall: '#e6dec6', wallSide: '#b9ae92', roof: '#56724a', trim: '#47623d', win: '#33475a', lit: 0,
    ground: ['#7a7c80', '#4c4e52'], line: 'rgba(255,255,255,0.55)', tree: ['#6f9a4a', '#2f4f2a'],
    sun: { x: 292, y: 78, r: 26, c: '#fff4c8' }, light: '#fff1c8', mote: '#fff6d8', cloud: 'rgba(255,255,255,0.85)',
  },
  dusk: {
    sky: ['#1d2250', '#9a4a72', '#ffab62'], far: '#7a4c6c', near: '#3e3048', haze: '#ff9e72', hazeA: 0.45,
    wall: '#d4ab8e', wallSide: '#8a6a5a', roof: '#3d3a34', trim: '#2f2a26', win: '#3a2e34', lit: 0.6,
    ground: ['#6a4e4c', '#2c2226'], line: 'rgba(255,220,190,0.4)', tree: ['#4a4a36', '#1e1e1a'],
    sun: { x: 250, y: 214, r: 34, c: '#ffcf7a' }, light: '#ffb070', mote: '#ffcf8a', cloud: 'rgba(255,170,140,0.6)',
  },
  night: {
    sky: ['#03060f', '#0b1733', '#20335a'], far: '#18253c', near: '#0b1420', haze: '#30507a', hazeA: 0.3,
    wall: '#56607a', wallSide: '#353c50', roof: '#1a2430', trim: '#141c26', win: '#1a2230', lit: 0.75,
    ground: ['#30353f', '#121418'], line: 'rgba(170,200,255,0.25)', tree: ['#1e3040', '#0a121a'],
    sun: { x: 74, y: 86, r: 16, c: '#eef4ff' }, light: '#b8d0ff', mote: '#bcd4ff', cloud: 'rgba(120,150,200,0.25)',
  },
};

const cache = new Map();
const rng = seed => {                                   // 固定種子的亂數(先打散種子,避免前幾個值都很小)
  let s = (Math.imul(seed + 1, 2654435761) >>> 0) % 2147483646 + 1;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647; r(); r(); return r;
};

export function drawCamp(g, t, { time = 'day', hz = 300, motes: nm = 18 } = {}) {
  // 快取解析度最高 2.5 倍(背景在霧和光後面,不需要更高;省手機記憶體),最多留 3 張
  const v = V[time] ?? V.day, S = Math.min(2.5, (g.getTransform ? g.getTransform().a : 2.5) || 1), key = `${time}|${hz}|${S.toFixed(3)}`;
  let img = cache.get(key);
  if (!img) { img = buildStatic(v, S, hz, time); if (cache.size >= 3) cache.delete(cache.keys().next().value); }
  else cache.delete(key);
  cache.set(key, img);
  g.save(); g.imageSmoothingEnabled = true; g.drawImage(img, 0, 0, W, H); g.restore();

  // 天體 + 光
  const s = v.sun;
  if (time === 'night') {
    for (let i = 0; i < 40; i++) { const r = rng(i + 7), x = r() * W, y = r() * (hz - 90), tw = 0.5 + 0.5 * Math.sin(t * (1 + r() * 3) + i); g.fillStyle = `rgba(230,240,255,${0.25 + 0.6 * tw})`; g.fillRect(x, y, 1.4, 1.4); }
    glow(g, s.x, s.y, s.r * 5, '#8fb0ff', 0.5);
    for (const [bx, ph] of [[60, 0], [310, 2.2]]) rays(g, bx, hz - 40, t, { n: 1, ang: -Math.PI / 2 + Math.sin(t * 0.45 + ph) * 0.55, len: 420, width: 0.07, color: '#d8e8ff', a: 0.2, speed: 0.6 });
  } else {
    glow(g, s.x, s.y, s.r * (5 + Math.sin(t * 1.5) * 0.3), v.light, time === 'dusk' ? 0.75 : 0.4);
    rays(g, s.x, s.y, t, { n: 6, ang: time === 'dusk' ? Math.PI * 0.62 : Math.PI * 0.72, spread: 1.1, len: 640, width: 0.05, color: v.light, a: time === 'dusk' ? 0.14 : 0.07, speed: 0.35 });
  }
  // 雲(三層視差)
  for (let i = 0; i < 6; i++) {
    const r = rng(i * 31 + 3), sp = 3 + r() * 6, w = 60 + r() * 70, y = 30 + r() * (hz - 150);
    const x = ((r() * (W + 200) + t * sp) % (W + 200)) - 100;
    soft(g, x, y, w, w * 0.28, v.cloud, 0.7); soft(g, x + w * 0.35, y - 6, w * 0.6, w * 0.24, v.cloud, 0.8);
  }
  // 國旗(布料用分段明暗做出 3D 波浪)
  flag(g, 312, hz - 150, t, time);
  if (nm) motes(g, t, { n: nm, y: 40, h: H - 120, color: v.mote, a: time === 'day' ? 0.45 : 0.75, size: 1.8 });
}

function buildStatic(v, S, hz, time) {
  const c = document.createElement('canvas'); c.width = Math.round(W * S); c.height = Math.round(H * S);
  const g = c.getContext('2d'); g.setTransform(S, 0, 0, S, 0, 0);
  // 天空
  const sk = g.createLinearGradient(0, 0, 0, hz);
  sk.addColorStop(0, v.sky[0]); sk.addColorStop(0.6, v.sky[1]); sk.addColorStop(1, v.sky[2]);
  g.fillStyle = sk; g.fillRect(0, 0, W, hz + 2);
  const s = v.sun;
  if (time === 'night') { g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill(); g.fillStyle = v.sky[0]; g.beginPath(); g.arc(s.x + 7, s.y - 4, s.r * 0.85, 0, Math.PI * 2); g.fill(); }
  else { glow(g, s.x, s.y, s.r * 2.2, s.c, 1); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill(); }
  // 遠山兩層(越遠越淡、越模糊)
  const blur = px => { if ('filter' in g) g.filter = px ? `blur(${px}px)` : 'none'; };
  blur(1.2); ridge(g, hz - 70, 46, v.far, 11, 0.018); blur(0);
  fog(g, hz - 120, hz, v.haze, 0, v.hazeA * 0.7);
  blur(0.6); ridge(g, hz - 34, 30, v.near, 29, 0.03); blur(0);
  fog(g, hz - 60, hz + 4, v.haze, 0, v.hazeA);
  // 圍牆
  g.fillStyle = lighten(v.wallSide, -0.2); g.fillRect(0, hz - 16, W, 16);
  g.fillStyle = v.wallSide; g.fillRect(0, hz - 16, W, 3);
  for (let x = 4; x < W; x += 22) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, hz - 13, 1, 13); }
  // 樹(球狀,有亮面與暗面)
  for (const [x, y, r] of [[18, hz - 22, 22], [128, hz - 30, 20], [226, hz - 26, 18], [352, hz - 20, 20], [150, hz - 18, 14]]) tree(g, x, y, r, v.tree);
  // 營舍(立體方塊 + 屋頂 + 窗戶)
  barracks(g, -24, hz - 66, 132, 58, v, time);
  barracks(g, 244, hz - 58, 120, 50, v, time);
  // 司令台
  stage(g, 112, hz - 52, 136, v, time);
  // 地面:透視集合場
  const gr = g.createLinearGradient(0, hz, 0, H);
  gr.addColorStop(0, v.ground[0]); gr.addColorStop(1, v.ground[1]);
  g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);
  noise(g, 0, hz, W, H - hz, 0.1);
  g.save(); g.beginPath(); g.rect(0, hz + 2, W, H - hz); g.clip();
  const vx = W / 2, vy = hz - 60;
  g.strokeStyle = v.line; g.lineWidth = 1.5;
  for (let i = -6; i <= 6; i++) { const bx = vx + i * 120; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(vx + (bx - vx) * ((hz + 2 - vy) / (H - vy)), hz + 2); g.lineTo(bx, H); g.stroke(); }
  for (let k = 1; k < 9; k++) { const y = hz + Math.pow(k / 8, 2.2) * (H - hz); g.globalAlpha = 0.12 + k * 0.03; g.lineWidth = 0.6 + k * 0.25; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.restore();
  // 地面反光(靠近地平線比較亮)+ 物件接地陰影
  const sh = g.createLinearGradient(0, hz, 0, hz + 90); sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(0.08, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(0, hz, W, 90);
  const rf = g.createRadialGradient(s.x, hz, 0, s.x, hz, 220); rf.addColorStop(0, colorish(v.light, time === 'night' ? 0.08 : 0.22)); rf.addColorStop(1, colorish(v.light, 0));
  g.fillStyle = rf; g.fillRect(0, hz, W, 220);
  fog(g, hz, hz + 40, v.haze, v.hazeA * 0.5, 0);
  return c;
}
const colorish = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

function ridge(g, base, amp, color, seed, f) {
  g.fillStyle = color; g.beginPath(); g.moveTo(0, base + 40);
  for (let x = 0; x <= W; x += 4) {
    const y = base - amp * (0.55 + 0.25 * Math.sin(x * f + seed) + 0.15 * Math.sin(x * f * 2.7 + seed * 2) + 0.06 * Math.sin(x * f * 7.3 + seed));
    g.lineTo(x, y);
  }
  g.lineTo(W, base + 40); g.closePath(); g.fill();
  // 山的受光面
  const gr = g.createLinearGradient(0, base - amp, 0, base + 10); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = gr; g.fill();
}
function tree(g, x, y, r, [c1, c2]) {
  g.fillStyle = 'rgba(40,30,20,0.9)'; g.fillRect(x - 2, y, 4, r * 0.8);
  for (const [dx, dy, k] of [[-r * 0.45, r * 0.1, 0.7], [r * 0.45, r * 0.15, 0.68], [0, -r * 0.25, 0.85]]) {
    const cx = x + dx, cy = y + dy, rr = r * k;
    const gr = g.createRadialGradient(cx - rr * 0.4, cy - rr * 0.5, rr * 0.1, cx, cy, rr);
    gr.addColorStop(0, lighten(c1, 0.25)); gr.addColorStop(0.5, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
  }
}
function barracks(g, x, y, w, h, v, time) {
  box3d(g, x, y, w, h, 22, v.wall, { side: v.wallSide });
  // 屋頂(厚屋簷)
  box3d(g, x - 4, y - 7, w + 8, 7, 24, v.roof, { top: lighten(v.roof, 0.18) });
  g.fillStyle = v.trim; g.fillRect(x, y + h - 6, w, 6);                     // 牆裙
  const rows = 2, cols = Math.floor(w / 22), r = rng(Math.round(x * 13 + 999));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const wx = x + 8 + i * 22, wy = y + 9 + j * 22, lit = r() < v.lit;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(wx - 1, wy - 1, 14, 14);
    if (lit) { g.fillStyle = '#ffd88a'; g.fillRect(wx, wy, 12, 12); glow(g, wx + 6, wy + 6, 20, '#ffb050', 0.55); }
    else {
      const gr = g.createLinearGradient(wx, wy, wx + 12, wy + 12); gr.addColorStop(0, lighten(v.win, 0.45)); gr.addColorStop(0.5, v.win); gr.addColorStop(1, lighten(v.win, -0.3));
      g.fillStyle = gr; g.fillRect(wx, wy, 12, 12);
    }
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(wx + 5.5, wy, 1, 12); g.fillRect(wx, wy + 5.5, 12, 1);
  }
}
function stage(g, x, y, w, v, time) {
  // 背牆 + 標語「親愛精誠」
  box3d(g, x + 10, y - 22, w - 20, 50, 10, lighten(v.wall, 0.08), { side: v.wallSide });
  box3d(g, x, y - 32, w, 10, 14, v.roof, { top: lighten(v.roof, 0.2) });
  g.fillStyle = time === 'night' ? '#6a2a2a' : '#b8322a';
  text(g, '親 愛 精 誠', x + w / 2, y - 3, { size: 14, align: 'center', base: 'middle', color: g.fillStyle, weight: 'bold' });
  // 台座(兩層階梯)
  box3d(g, x - 6, y + 28, w + 12, 14, 12, lighten(v.wallSide, 0.1), { top: lighten(v.wall, 0.15) });
  box3d(g, x - 16, y + 42, w + 32, 10, 12, v.wallSide, { top: lighten(v.wall, 0.05) });
  // 柱子
  for (const px of [x + 4, x + w - 12]) box3d(g, px, y - 22, 8, 50, 6, lighten(v.wall, 0.2));
}

function flag(g, x, y, t, time) {
  const pole = g.createLinearGradient(x - 2, 0, x + 2, 0); pole.addColorStop(0, '#f0f0f0'); pole.addColorStop(1, '#808890');
  g.fillStyle = pole; g.fillRect(x - 1.5, y - 4, 3, 160);
  g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(x, y - 5, 3, 0, Math.PI * 2); g.fill();
  const fw = 46, fh = 30, N = 12, dark = time === 'night' ? 0.45 : time === 'dusk' ? 0.25 : 0;
  const wave = i => Math.sin(t * 4.2 - i * 0.55) * 3.2 * (i / N);
  for (let i = 0; i < N; i++) {
    const x0 = x + 1.5 + i * fw / N, x1 = x0 + fw / N + 0.6, y0 = y + wave(i), y1 = y + wave(i + 1);
    const slope = (y1 - y0), k = Math.max(-0.35, Math.min(0.35, slope * 0.22)) - dark;
    for (const [c, a, b] of [['#c8102e', 0, 1]]) { g.fillStyle = shadeRGB(c, k); g.beginPath(); g.moveTo(x0, y0 + fh * a); g.lineTo(x1, y1 + fh * a); g.lineTo(x1, y1 + fh * b); g.lineTo(x0, y0 + fh * b); g.fill(); }
    if (i < N / 2) {                                                      // 左上藍底
      g.fillStyle = shadeRGB('#1a3a8f', k); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x1, y1 + fh / 2); g.lineTo(x0, y0 + fh / 2); g.fill();
    }
  }
  const cy = y + wave(3) + fh / 4; g.fillStyle = shadeRGB('#ffffff', -dark); g.beginPath(); g.arc(x + 1.5 + fw / 4, cy, 4.5, 0, Math.PI * 2); g.fill();
}
const shadeRGB = (hex, amt) => lighten(hex, amt);
