// 後製(整個畫面畫完後套用):泛光 bloom、電影調色、方向光。
// 做法全部用 drawImage 縮放 + 混合模式,手機 GPU 也跑得動;太慢時會自動降低畫質。
const cv = () => document.createElement('canvas');
const size = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c.getContext('2d'); };

export const Post = {
  a: cv(), b: cv(), c: cv(), d: cv(), e: cv(),
  // 畫質分級(自動偵測,太慢就往下降):3 = 泛光 + 調色 + 最高解析度、2 = 調色 + 最高解析度、1 = 調色 + 2 倍解析度、0 = 全關 + 2 倍解析度
  quality: (() => { try { const q = +localStorage.getItem('shaorou_quality'); return q >= 0 && q <= 3 && localStorage.getItem('shaorou_quality') !== null ? q : 3; } catch { return 3; } })(),
  get dprCap() { return this.quality >= 2 ? 3 : 2; },
  _ft: 0, _fn: 0, _cool: 0, _slow: 0, _ceil: 3, _pending: null, _locked: false,

  // 每幀記錄時間,太慢就降級(很慢就馬上降),穩定很久再升回來;結果記在手機裡,下次開就直接用。
  // 省電模式會把畫面鎖在 30fps:降級後如果沒有變快,代表不是畫質的問題 → 恢復原本畫質並停止調整。
  track(dt) {
    this._ft += dt; this._fn++;
    if (this._ft < 2) return;
    const avg = this._ft / this._fn; this._ft = this._fn = 0;
    const pend = this._pending; this._pending = null;
    if (avg > 1 / 38) {
      this._cool = 0;
      if (pend && avg > pend.avg * 0.87) { this.set(pend.q); this._locked = true; return; }
      if (this._locked) return;
      if (++this._slow >= (avg > 1 / 25 ? 1 : 2) && this.quality > 0) {
        this._pending = { q: this.quality, avg }; this._ceil = this.quality - 1; this.set(this.quality - 1); this._slow = 0;
      }
      return;
    }
    this._slow = 0;
    if (avg < 1 / 55 && this.quality < this._ceil && ++this._cool >= 5) { this.set(this.quality + 1); this._cool = 0; }
  },
  set(q) { this.quality = q; try { localStorage.setItem('shaorou_quality', q); } catch {} },

  // 場景可設定 this.post = { bloom 強度(0~1), thresh 取亮部門檻(1~3,越大越只有最亮的會發光), grade 調色強度 }
  // 泛光:只在「場景世界」畫完後套用,之後才畫 UI → 文字不會糊
  bloom(g, canvas, o = {}) {
    const bloom = o?.bloom ?? 0.45;
    if (this.quality < 3 || bloom <= 0) return;
    const cw = canvas.width, ch = canvas.height;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    {
      // 1) 縮小到「每格約 3 個遊戲像素」(跟手機解析度無關):細字在這一步就被平均掉,不會發光;大塊亮光(太陽、火、爆炸)才會留下
      const aw = 120, ah = Math.max(2, Math.round(ch * aw / cw));
      const A = size(this.a, aw, ah), B = size(this.b, aw, ah);
      A.globalCompositeOperation = 'copy'; A.imageSmoothingEnabled = true; A.drawImage(canvas, 0, 0, aw, ah);
      // 2) 取亮部:顏色自乘(v→v²→v⁴→v⁸),暗的地方幾乎歸零,亮的保留
      for (let i = 0; i < (o?.thresh ?? 3); i++) {
        B.globalCompositeOperation = 'copy'; B.drawImage(this.a, 0, 0);
        A.globalCompositeOperation = 'multiply'; A.drawImage(this.b, 0, 0);
      }
      // 3) 連續縮小 = 模糊(1/8、1/16),再放大疊回
      const cw2 = Math.max(2, aw >> 1), ch2 = Math.max(2, ah >> 1), cw3 = Math.max(2, cw2 >> 1), ch3 = Math.max(2, ch2 >> 1);
      const C = size(this.c, cw2, ch2), D = size(this.d, cw3, ch3), E = size(this.e, aw, ah);
      C.globalCompositeOperation = 'copy'; C.imageSmoothingEnabled = true; C.drawImage(this.a, 0, 0, cw2, ch2);
      D.globalCompositeOperation = 'copy'; D.imageSmoothingEnabled = true; D.drawImage(this.c, 0, 0, cw3, ch3);
      // 4) 三層光暈先在小圖上合併好,整個畫面只需要疊一次(省效能)
      E.imageSmoothingEnabled = true;
      E.globalCompositeOperation = 'copy'; E.globalAlpha = 1; E.drawImage(this.d, 0, 0, aw, ah);
      E.globalCompositeOperation = 'lighter'; E.drawImage(this.c, 0, 0, aw, ah);
      E.globalAlpha = 0.3; E.drawImage(this.a, 0, 0); E.globalAlpha = 1;
      g.imageSmoothingEnabled = true; g.globalCompositeOperation = 'lighter';
      g.globalAlpha = bloom; g.drawImage(this.e, 0, 0, cw, ch);
    }
    g.restore();
  },
  // 調色:整個畫面(含 UI)最後套用
  grade(g, canvas, o = {}) {
    if (this.quality <= 0) return;
    const cw = canvas.width, ch = canvas.height;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    // 左上暖光 → 中間不變 → 右下冷色(電影感的 teal & orange + 方向光),一次畫完
    const k = o?.grade ?? 1;
    if (k > 0) {
      g.globalAlpha = 1; g.globalCompositeOperation = 'soft-light';
      const rg = g.createRadialGradient(cw * 0.25, ch * 0.1, 0, cw * 0.25, ch * 0.1, ch * 1.05);
      rg.addColorStop(0, `rgba(255,220,170,${0.6 * k})`); rg.addColorStop(0.45, 'rgba(255,220,170,0)');
      rg.addColorStop(0.62, 'rgba(40,80,140,0)'); rg.addColorStop(1, `rgba(40,80,140,${0.55 * k})`);
      g.fillStyle = rg; g.fillRect(0, 0, cw, ch);
    }
    g.restore();
  },
};
