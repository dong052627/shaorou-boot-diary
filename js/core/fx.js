// 特效系統:粒子、飄字、衝擊波、光源、畫面震動、閃光、命中停頓(hitstop)
// 畫質版:發光粒子用柔光貼圖疊加、火花有動態拖尾、彩帶/碎片會 3D 翻面、爆炸會照亮周圍
import { W, H } from './screen.js';
import { text, COLOR } from './ui.js';
import { glowTex, softTex } from './gfx.js';
const rnd = (r, d) => { const [a, b] = r ?? d; return a + Math.random() * (b - a); };

export const FX = {
  parts: [], texts: [], rings: [], lights: [],
  shakeT: 0, shakeDur: 1, shakeMag: 0, flashT: 0, flashDur: 1, flashC: '#fff', flashA: 0.6, stopT: 0,

  clear() { this.parts = []; this.texts = []; this.rings = []; this.lights = []; this.shakeT = this.flashT = this.stopT = 0; },

  // 通用粒子爆發。o: n, colors, speed[a,b], life[a,b], size[a,b], gravity, drag, shape('sq'|'circ'|'conf'), glow, streak, angle, spread, grow
  burst(x, y, o = {}) {
    const n = o.n ?? 14, colors = o.colors ?? ['#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = o.spread != null ? (o.angle ?? -Math.PI / 2) + (Math.random() - 0.5) * o.spread : Math.random() * Math.PI * 2;
      const sp = rnd(o.speed, [60, 220]), life = rnd(o.life, [0.4, 0.8]);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, size: rnd(o.size, [2, 5]),
        color: colors[(Math.random() * colors.length) | 0], grav: o.gravity ?? 400, drag: o.drag ?? 2,
        shape: o.shape ?? 'sq', glow: !!o.glow, streak: !!o.streak, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 20,
        flip: Math.random() * 6, flipV: 4 + Math.random() * 10, grow: o.grow ?? 0 });
    }
  },
  sparks(x, y, colors = ['#fff6c2', '#ffd24a', '#ff9a3d'], n = 18) {
    this.burst(x, y, { n, colors, speed: [140, 380], life: [0.25, 0.6], size: [2, 4], gravity: 300, glow: true, streak: true });
    this.burst(x, y, { n: Math.ceil(n / 3), colors, speed: [30, 120], life: [0.4, 0.8], size: [2, 4], gravity: 60, glow: true });
    this.light(x, y, { r: 70, color: colors[1] ?? colors[0], dur: 0.3 });
  },
  confetti(x, y) { this.burst(x, y, { n: 70, colors: ['#ff7a3d', '#ffd24a', '#7ee35a', '#5ec8ff', '#ff5ea8', '#ffffff'], speed: [180, 480], life: [1.2, 2.2], size: [6, 10], gravity: 460, drag: 1.4, shape: 'conf', spread: Math.PI * 0.95, angle: -Math.PI / 2 }); this.light(x, y, { r: 160, color: '#ffe8a0', dur: 0.5 }); },
  smoke(x, y, n = 8, color = 'rgba(210,210,210,0.45)') { this.burst(x, y, { n, colors: [color], speed: [10, 60], life: [0.8, 1.6], size: [6, 12], gravity: -50, drag: 1.2, shape: 'puff', grow: 18 }); },
  dust(x, y, n = 8) { this.burst(x, y, { n, colors: ['rgba(230,220,200,0.6)'], speed: [30, 110], life: [0.4, 0.8], size: [4, 8], gravity: -20, drag: 3, shape: 'puff', grow: 16, spread: Math.PI, angle: -Math.PI / 2 }); },
  debris(x, y, colors, n = 10) { this.burst(x, y, { n, colors, speed: [80, 260], life: [0.5, 1.0], size: [3, 7], gravity: 800, drag: 0.6, shape: 'conf', spread: Math.PI * 1.1, angle: -Math.PI / 2 }); },
  // 爆炸:火球 + 火花 + 煙 + 強光(丟手榴彈等)
  explode(x, y, s = 1) {
    this.light(x, y, { r: 240 * s, color: '#ffb060', dur: 0.7 });
    this.burst(x, y, { n: 16, colors: ['#fff3c0', '#ffd24a', '#ff9a3d', '#ff6a2a'], speed: [20, 140 * s], life: [0.45, 0.9], size: [12 * s, 22 * s], gravity: -140, drag: 3, shape: 'fire', grow: 34 });
    this.burst(x, y, { n: 30, colors: ['#fff6c2', '#ffd24a', '#ff9a3d'], speed: [200, 520 * s], life: [0.3, 0.7], size: [2, 4], gravity: 500, glow: true, streak: true, spread: Math.PI * 1.2, angle: -Math.PI / 2 });
  },
  float(x, y, str, o = {}) { const d = o.dur ?? 0.9; this.texts.push({ x, y, str, color: o.color ?? '#fff', size: o.size ?? 22, life: d, max: d, rise: o.rise ?? 50 }); },
  ring(x, y, o = {}) { const d = o.dur ?? 0.4; this.rings.push({ x, y, r0: o.r0 ?? 4, r1: o.r1 ?? 60, life: d, max: d, color: o.color ?? '#fff', w: o.width ?? 5 }); },
  // 短暫光源:照亮周圍(疊加柔光)
  light(x, y, o = {}) { const d = o.dur ?? 0.35; this.lights.push({ x, y, r: o.r ?? 90, color: o.color ?? '#ffe0a0', life: d, max: d, a: o.a ?? 0.9 }); },
  shake(mag = 6, dur = 0.25) { const cur = this.shakeT > 0 ? this.shakeMag * this.shakeT / this.shakeDur : 0; if (mag >= cur) { this.shakeMag = mag; this.shakeT = this.shakeDur = dur; } },
  flash(color = '#ffffff', dur = 0.15, alpha = 0.6) { this.flashC = color; this.flashT = this.flashDur = dur; this.flashA = alpha; },
  hitstop(d = 0.05) { this.stopT = Math.max(this.stopT, d); },
  scaleDt(dt) { if (this.stopT > 0) { this.stopT -= dt; return 0; } return dt; },

  update(dt) {
    for (const p of this.parts) {
      p.life -= dt; const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt; p.flip += p.flipV * dt; p.size += p.grow * dt;
    }
    this.parts = this.parts.filter(p => p.life > 0 && p.y < H + 60 && p.y > -200);
    for (const o of this.texts) o.life -= dt; this.texts = this.texts.filter(o => o.life > 0);
    for (const o of this.rings) o.life -= dt; this.rings = this.rings.filter(o => o.life > 0);
    for (const o of this.lights) o.life -= dt; this.lights = this.lights.filter(o => o.life > 0);
    this.shakeT = Math.max(0, this.shakeT - dt); this.flashT = Math.max(0, this.flashT - dt);
  },
  offset() {
    if (this.shakeT <= 0) return [0, 0];
    const m = this.shakeMag * this.shakeT / this.shakeDur;
    return [(Math.random() * 2 - 1) * m, (Math.random() * 2 - 1) * m];
  },
  render(g) {
    g.save(); g.imageSmoothingEnabled = true;
    // 光源(最底層,照亮場景)
    g.globalCompositeOperation = 'lighter';
    for (const l of this.lights) {
      const k = l.life / l.max; g.globalAlpha = l.a * k * k; const r = l.r * (0.8 + 0.2 * k);
      g.drawImage(glowTex(l.color), l.x - r, l.y - r, r * 2, r * 2);
    }
    // 煙先畫(在最底下),火球和火花才不會被煙蓋住
    const smoky = p => p.shape === 'puff' || (p.shape === 'circ' && !p.glow);
    const order = [...this.parts.filter(smoky), ...this.parts.filter(p => !smoky(p))];
    for (const p of order) {
      const k = p.life / p.max, a = Math.min(1, k * 1.6);
      g.globalAlpha = a;
      if (p.shape === 'fire') {                                  // 火球:由亮黃 → 橘 → 冷卻成黑煙
        g.globalCompositeOperation = 'source-over';
        const sz = Math.max(0.5, p.size) * 1.4;
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot * 0.1);
        g.globalAlpha = Math.min(1, k * 1.3); g.drawImage(softTex(p.color), -sz, -sz, sz * 2, sz * 2);
        g.globalAlpha = Math.max(0, Math.min(0.85, (0.65 - k) * 2)) * Math.min(1, k * 4); g.drawImage(softTex('#3a3430'), -sz * 1.1, -sz * 1.1, sz * 2.2, sz * 2.2);
        if (k > 0.4) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = (k - 0.4) * 1.3; g.drawImage(glowTex(p.color), -sz * 1.3, -sz * 1.3, sz * 2.6, sz * 2.6); }
        g.restore(); continue;
      }
      if (smoky(p)) {                                  // 柔邊煙霧,慢慢旋轉散開
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.9;
        const s = Math.max(0.5, p.size) * 1.5;
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot * 0.1); g.drawImage(softTex(p.color), -s, -s * 0.85, s * 2, s * 1.7); g.restore();
        continue;
      }
      if (p.shape === 'conf') {                                  // 3D 翻面:寬度隨翻轉縮放,背面較暗
        g.globalCompositeOperation = 'source-over';
        const fl = Math.cos(p.flip);
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.max(0.08, Math.abs(fl)));
        g.fillStyle = p.color; g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        if (fl < 0) { g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); }
        else if (fl > 0.85) { g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); }
        g.restore(); continue;
      }
      if (p.glow) {
        g.globalCompositeOperation = 'lighter';
        if (p.streak) {                                          // 動態拖尾
          const sp = Math.hypot(p.vx, p.vy), len = Math.min(34, sp * 0.045) + 1, ux = p.vx / (sp || 1), uy = p.vy / (sp || 1);
          g.lineCap = 'round'; g.strokeStyle = p.color; g.lineWidth = p.size * (0.4 + 0.6 * k);
          g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - ux * len, p.y - uy * len); g.stroke();
          g.strokeStyle = '#ffffff'; g.lineWidth *= 0.45; g.stroke();
        }
        const s = (p.shape === 'circ' ? p.size * 1.6 : p.size * 2.6) * (0.5 + 0.5 * k);
        g.drawImage(glowTex(p.color), p.x - s, p.y - s, s * 2, s * 2);
        continue;
      }
      g.globalCompositeOperation = 'source-over'; g.fillStyle = p.color;
      if (p.shape === 'circ') { g.beginPath(); g.arc(p.x, p.y, Math.max(0.1, p.size), 0, Math.PI * 2); g.fill(); }
      else { const s = p.size * (0.35 + 0.65 * k); g.fillRect(p.x - s / 2, p.y - s / 2, s, s); }
    }
    // 衝擊波:外圈柔光 + 內圈亮線
    g.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      const k = 1 - r.life / r.max, e = 1 - Math.pow(1 - k, 3), rad = r.r0 + (r.r1 - r.r0) * e;
      g.strokeStyle = r.color;
      g.globalAlpha = (1 - k) * 0.35; g.lineWidth = Math.max(1, r.w * 3 * (1 - k)); g.beginPath(); g.arc(r.x, r.y, rad, 0, Math.PI * 2); g.stroke();
      g.globalAlpha = 1 - k; g.lineWidth = Math.max(0.5, r.w * (1 - k)); g.stroke();
      g.strokeStyle = '#ffffff'; g.globalAlpha = (1 - k) * 0.8; g.lineWidth = Math.max(0.5, r.w * 0.35 * (1 - k)); g.stroke();
    }
    g.restore();
    for (const o of this.texts) {
      const k = 1 - o.life / o.max;
      const pop = k < 0.12 ? 0.5 + (k / 0.12) * 0.75 : 1.25 - Math.min(0.25, (k - 0.12) * 2.5);
      text(g, o.str, o.x, o.y - o.rise * (1 - Math.pow(1 - k, 2)), { size: o.size * pop, align: 'center', base: 'middle', color: o.color, outline: COLOR.ink, ow: 5, depth: 3, shine: true, alpha: Math.min(1, (o.life / o.max) * 3) });
    }
  },
  renderOverlay(g, h = H) {
    if (this.flashT <= 0) return;
    g.save(); g.globalAlpha = this.flashA * (this.flashT / this.flashDur); g.fillStyle = this.flashC; g.fillRect(0, 0, W, h); g.restore();
  },
};
