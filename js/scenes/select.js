// 關卡選擇:新訓日程表。全部關卡可自由選,過關會記錄打勾和星數。
import { W, H } from '../core/screen.js';
import { State, CONFIG } from '../core/state.js';
import { NODES } from '../data/levels.js';
import { MINIGAMES } from '../minigames/index.js';
import { FX } from '../core/fx.js';
import { Sound } from '../core/audio.js';
import { text, button, hit, rect, fillRR, rrect, vgrad, vignette, energyBar, star, easeBack, clamp, shade, COLOR } from '../core/ui.js';
import { playNode } from './flow.js';
import { drawCamp } from '../core/bg.js';
import { glow, noise } from '../core/gfx.js';
import { TitleScene } from './title.js';

const TYPE_ICON = { weekend: '🍖', ending: '🎓' };
const TYPE_SUB = { weekend: '放假補能量', ending: '新訓結束' };

export class LevelSelectScene {
  constructor({ dev = false, unlockedNow = -1 } = {}) { this.dev = dev; this.unlockedNow = unlockedNow; this.reloadSafe = true; }
  enter() {
    State.dev = this.dev;
    this.t = 0; this.ut = 0;
    this.cards = NODES.map((n, i) => ({ n, i, x: 72, y: 104 + i * 56, w: 274, h: 48, shake: 0 }));
    this.back = { x: 10, y: 16, w: 52, h: 38 };
  }
  isOpen(i) { return true; }   // 全部解鎖,同袍可自由選關
  shown(i) { return this.isOpen(i) && !(i === this.unlockedNow && this.ut < 0.5); }       // 剛解鎖的關卡先上鎖再解開
  info(n) {
    const m = n.main;
    if (m.type === 'minigame') { const mod = MINIGAMES[m.game]; return { icon: mod.icon ?? '🎮', title: m.title ?? mod.title, sub: n.subtitle }; }
    return { icon: TYPE_ICON[m.type] ?? '⭐', title: m.title, sub: n.subtitle || TYPE_SUB[m.type] || '' };
  }
  update(dt) {
    this.t += dt;
    for (const c of this.cards) c.shake = Math.max(0, c.shake - dt * 3);
    if (this.unlockedNow >= 0 && this.ut < 1) {
      const before = this.ut; this.ut += dt;
      if (before < 0.5 && this.ut >= 0.5) {
        const c = this.cards[this.unlockedNow];
        FX.sparks(44, c.y + c.h / 2, undefined, 26); FX.ring(44, c.y + c.h / 2, { r1: 50, color: COLOR.gold });
        FX.float(c.x + c.w / 2, c.y + 6, '解鎖!', { color: COLOR.gold, size: 24 }); Sound.win();
      }
    }
  }
  onPointerDown(p) {
    if (hit(p, this.back)) { Sound.tap(); State.dev = false; this.engine.goto(new TitleScene()); return; }
    for (const c of this.cards) if (hit(p, c)) {
      if (!this.shown(c.i)) { Sound.bad(); c.shake = 1; FX.float(c.x + c.w / 2, c.y + 14, '先通過前一關!', { color: '#c8d0c0', size: 16 }); return; }
      Sound.good(); FX.sparks(44, c.y + c.h / 2, undefined, 10);
      playNode(this.engine, c.i, { dev: this.dev }); return;
    }
  }
  render(g) {
    const t = this.t;
    drawCamp(g, t, { time: 'dusk', hz: 250, motes: 14 });
    vgrad(g, 0, 0, W, H, 'rgba(10,16,12,0.55)', 'rgba(6,10,8,0.88)');
    vignette(g, 0.4);
  }
  renderUI(g) {
    const t = this.t;
    // 標題列
    button(g, this.back, '◀', { color: '#9aa4ad', size: 18 });
    text(g, '新訓日程', 74, 20, { size: 22, color: COLOR.accent2, outline: COLOR.ink, ow: 5, depth: 3, shine: true });
    energyBar(g, State.energy, CONFIG.maxEnergy, 222, 8, t);
    const done = NODES.filter(n => State.cleared[n.id]).length, maxStars = NODES.filter(n => n.main.type === 'minigame').length * 3;
    text(g, `進度 ${done}/${NODES.length}   ★ ${State.totalStars()}/${maxStars}`, 74, 52, { size: 13, color: COLOR.dim });
    if (this.dev) { fillRR(g, 256, 66, 92, 22, 6, COLOR.sky); text(g, '開發:全解鎖', 302, 77, { size: 12, align: 'center', base: 'middle', color: COLOR.ink }); }
    // 時間軸
    const cy = c => c.y + c.h / 2;
    for (let i = 0; i < this.cards.length - 1; i++) {
      const a = this.cards[i], b = this.cards[i + 1], on = this.shown(i + 1);
      if (on) { const lit = State.cleared[a.n.id]; rect(g, 41, cy(a), 6, cy(b) - cy(a), 'rgba(0,0,0,0.45)'); rect(g, 42, cy(a), 4, cy(b) - cy(a), lit ? COLOR.accent : '#5a6e5c'); rect(g, 42, cy(a), 1.5, cy(b) - cy(a), 'rgba(255,255,255,0.35)'); if (lit) glow(g, 44, (cy(a) + cy(b)) / 2, 30, '#ff7a3d', 0.35); }
      else for (let y = cy(a) + 18; y < cy(b) - 16; y += 8) rect(g, 43, y, 2, 4, '#3a463c');
    }
    const cur = this.cards.find(c => this.shown(c.i) && !State.cleared[c.n.id]);
    for (const c of this.cards) {
      const open = this.shown(c.i), clr = !!State.cleared[c.n.id], isCur = c === cur, { icon, title, sub } = this.info(c.n);
      const pop = c.i === this.unlockedNow && this.ut >= 0.5 ? easeBack((this.ut - 0.5) / 0.4) : 1;
      g.save(); g.translate(Math.sin(t * 50) * 6 * c.shake, 0);
      // 節點圓圈
      g.save(); g.translate(44, cy(c)); g.scale(pop, pop);
      if (isCur) { g.shadowColor = COLOR.gold; g.shadowBlur = 14 + Math.sin(t * 5) * 6; }
      const base = clr ? COLOR.accent : open ? '#e8f0d8' : '#2a332c', sg = g.createRadialGradient(-5, -6, 1, 0, 0, 16);
      sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.3, base); sg.addColorStop(1, shade(base, -0.45));
      g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 15, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0; g.lineWidth = 3; g.strokeStyle = isCur ? COLOR.gold : COLOR.ink; g.stroke();
      text(g, clr ? '✓' : open ? `${c.i + 1}` : '🔒', 0, 1, { size: open ? 15 : 13, align: 'center', base: 'middle', color: clr ? '#fff' : COLOR.ink });
      g.restore();
      // 卡片
      const fill = isCur ? '#35553e' : open ? '#26402f' : '#161e19';
      g.save();
      if (isCur) { g.shadowColor = COLOR.gold; g.shadowBlur = 12 + Math.sin(t * 5) * 5; }
      fillRR(g, c.x, c.y + 4, c.w, c.h, 10, shade(fill, -0.55));                 // 卡片厚度
      g.restore();
      fillRR(g, c.x, c.y, c.w, c.h, 10, fill);
      g.save(); rrect(g, c.x, c.y, c.w, c.h, 10); g.clip();
      const cg = g.createLinearGradient(0, c.y, 0, c.y + c.h); cg.addColorStop(0, 'rgba(255,255,255,0.16)'); cg.addColorStop(0.5, 'rgba(255,255,255,0.02)'); cg.addColorStop(1, 'rgba(0,0,0,0.2)');
      g.fillStyle = cg; g.fillRect(c.x, c.y, c.w, c.h); noise(g, c.x, c.y, c.w, c.h, 0.06);
      g.restore();
      rrect(g, c.x, c.y, c.w, c.h, 10); g.lineWidth = isCur ? 2.5 : 1.5; g.strokeStyle = isCur ? COLOR.gold : open ? 'rgba(201,216,173,0.35)' : 'rgba(255,255,255,0.08)'; g.stroke();
      rrect(g, c.x + 2, c.y + 2, c.w - 4, c.h - 4, 8); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.12)'; g.stroke();
      text(g, icon, c.x + 24, c.y + c.h / 2 + 1, { size: 22, align: 'center', base: 'middle', alpha: open ? 1 : 0.25 });
      text(g, open ? title : '???', c.x + 46, c.y + 8, { size: 17, color: open ? COLOR.fg : '#56605a' });
      text(g, open ? sub : '尚未解鎖', c.x + 46, c.y + 30, { size: 11, color: open ? COLOR.dim : '#46504a', weight: 'normal' });
      const rx = c.x + c.w - 12;
      if (!open) text(g, '🔒', rx, c.y + c.h / 2, { size: 16, align: 'right', base: 'middle', alpha: 0.5 });
      else if (c.n.main.type === 'minigame' && clr) {
        const s = State.stars[c.n.main.id] ?? 0;
        for (let k = 0; k < 3; k++) star(g, rx - 50 + k * 22, c.y + c.h / 2, 9, k < s ? COLOR.gold : '#3a4038', COLOR.ink);
      } else if (clr) text(g, '✓ 完成', rx, c.y + c.h / 2, { size: 14, align: 'right', base: 'middle', color: COLOR.good });
      else if (isCur) { fillRR(g, rx - 54, c.y + 12, 54, 24, 12, COLOR.accent); text(g, '出發 ▶', rx - 27, c.y + 24, { size: 13, align: 'center', base: 'middle', color: '#2a1408' }); }
      g.restore();
    }
    text(g, this.dev ? '開發模式:全部解鎖、不扣能量、不存檔' : '點任何一關都能玩;過關會記錄打勾和星數', W / 2, 616, { size: 11, align: 'center', color: COLOR.dim, weight: 'normal' });
  }
}
