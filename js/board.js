// 그림판: 배경 → 색칠 → 외곽선 3개 레이어.
// - 색칠 레이어는 공룡 좌표(1000×750)의 this.ps 배(보통 2, 가벼운 모드 1) 고정 해상도라서
//   화면 회전/크기 변경에도 그림이 그대로 남는다.
// - 배경·외곽선 레이어는 벡터라서 크기가 바뀔 때마다 devicePixelRatio 로 다시 그린다.

import { VIEW_W, VIEW_H, compileDino } from './dinos.js';
import { partial } from './guide.js';

const PAINT_SCALE_FULL = 2;            // 2000×1500 (갤럭시 탭 화면에서 1:1 에 가깝다)
const PAINT_SCALE_LITE = 1;            // 1000×750 (가벼운 모드: 메모리 1/4)
const OUTLINE = '#2b2540';
const OUTLINE_W = 8;
const PAPER = '#fffdf6';
export const BG = -2; // fillAt 이 배경을 채웠을 때 돌려주는 값

export class Board {
  constructor(stage, { lite = false } = {}) {
    this.stage = stage;
    this.lite = lite;
    this.ps = lite ? PAINT_SCALE_LITE : PAINT_SCALE_FULL;
    this.area = stage.parentElement;
    this.bg = stage.querySelector('#layer-bg');
    this.paint = stage.querySelector('#layer-paint');
    this.line = stage.querySelector('#layer-line');

    this.paint.width = VIEW_W * this.ps;
    this.paint.height = VIEW_H * this.ps;
    this.pctx = this.paint.getContext('2d');
    this.pctx.setTransform(this.ps, 0, 0, this.ps, 0, 0);

    // 톡 채우기용 임시 캔버스 (필요할 때 만든다)
    this.mask = null;
    this.tmp = null;
    this.fillAnim = null;

    // isPointInPath 판정 전용 (변환 없음)
    this.hitCtx = document.createElement('canvas').getContext('2d');

    this.strokes = new Map();
    this.dino = null;
    this.rect = null;

    // 획순 쓰기(한글): ordered 그림이면 지금 써야 할 획(cur)만 칠해진다. null 이면 꺼짐.
    this.order = null;            // { cur, total }
    this.orderEnabled = true;
    this.onOrderChange = null;    // (order) => void
    this.onFillDone = null;       // 톡 채우기 애니메이션이 끝났을 때

    new ResizeObserver(() => this.layout()).observe(this.area);
    window.addEventListener('orientationchange', () => setTimeout(() => this.layout(), 250));
  }

  setDino(def) {
    this.finishFill();
    this.strokes.clear();
    this.dino = compileDino(def);
    this.buildSilhouetteMask();
    this.clear();
    this.resetOrder();
    this.renderStatic();
  }

  // ── 획순 쓰기 ──
  resetOrder() {
    this.partCov = {};
    this.order = this.dino?.ordered && this.orderEnabled ? { cur: 0, total: this.dino.parts.length } : null;
    if (this.order) this.buildPartMask(0);
    this.onOrderChange?.(this.order);
  }

  setOrderEnabled(on) {
    this.orderEnabled = on;
    this.resetOrder();
  }

  // 지금 획을 다 칠했으면 남은 곳을 채우고 다음 획으로. 넘어갔으면 true
  checkOrder(color) {
    const o = this.order;
    if (!o || o.cur >= o.total) return false;
    if (this.partCoverage(o.cur) < 0.6) return false; // 60% 넘게 칠하면 나머지는 채워 준다
    const g = this.dino.parts[o.cur].guide;
    const end = g ? { x: g[g.length - 1][0], y: g[g.length - 1][1] } : null;
    this.fillPart(o.cur, end || { x: VIEW_W / 2, y: VIEW_H / 2 }, { color }, true);
    o.cur++;
    if (o.cur < o.total) this.buildPartMask(o.cur);
    this.onOrderChange?.(o);
    return true;
  }

  // 획 하나만 칠할 수 있는 마스크 (획 모양 그대로, 다른 획과 겹친 곳도 포함)
  buildPartMask(idx) {
    if (!this.partMask) {
      this.partMask = document.createElement('canvas');
      this.partMask.width = this.paint.width;
      this.partMask.height = this.paint.height;
    }
    const m = this.partMask.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, this.partMask.width, this.partMask.height);
    m.setTransform(this.ps, 0, 0, this.ps, 0, 0);
    m.fillStyle = '#000';
    m.fill(this.dino.parts[idx].path);
  }

  // 획 하나가 얼마나 칠해졌는지 (0~1, 그 획의 안쪽만, 외곽선 근처 제외)
  partCoverage(idx) {
    const w = 200, h = 150;
    this.ensureCovCanvas();
    const c = this.covCtx;
    let mask = this.partCov[idx];
    if (!mask) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, w, h);
      c.setTransform(w / VIEW_W, 0, 0, h / VIEW_H, 0, 0);
      c.fillStyle = '#000';
      c.fill(this.dino.parts[idx].path);
      c.globalCompositeOperation = 'destination-out';
      c.strokeStyle = '#000';
      c.lineJoin = 'round';
      c.lineWidth = OUTLINE_W + 6;
      c.stroke(this.dino.parts[idx].path);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      const d = c.getImageData(0, 0, w, h).data;
      mask = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) mask[i] = d[i * 4 + 3] > 250 ? 1 : 0;
      this.partCov[idx] = mask;
    }
    c.clearRect(0, 0, w, h);
    c.drawImage(this.paint, 0, 0, w, h);
    const d = c.getImageData(0, 0, w, h).data;
    let inside = 0, painted = 0;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue;
      inside++;
      if (d[i * 4 + 3] > 128) painted++;
    }
    return inside ? painted / inside : 1;
  }

  ensureCovCanvas() {
    if (this.covCanvas) return;
    this.covCanvas = document.createElement('canvas');
    this.covCanvas.width = 200; this.covCanvas.height = 150;
    this.covCtx = this.covCanvas.getContext('2d', { willReadFrequently: true });
  }

  // ── 크기 ──
  layout() {
    const w = this.area.clientWidth, h = this.area.clientHeight;
    if (!w || !h) return;
    const s = Math.min(w / VIEW_W, h / VIEW_H);
    const cw = Math.floor(VIEW_W * s), ch = Math.floor(VIEW_H * s);
    this.stage.style.width = cw + 'px';
    this.stage.style.height = ch + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, this.lite ? 1.5 : 3);
    for (const c of [this.bg, this.line]) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    this.rect = null;
    this.renderStatic();
  }

  renderStatic() {
    if (!this.dino) return;
    const b = this.bg.getContext('2d');
    b.setTransform(this.bg.width / VIEW_W, 0, 0, this.bg.height / VIEW_H, 0, 0);
    drawBackground(b, this.dino);
    const l = this.line.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, this.line.width, this.line.height);
    l.setTransform(this.line.width / VIEW_W, 0, 0, this.line.height / VIEW_H, 0, 0);
    drawOutlines(l, this.dino);
  }

  // 화면 좌표 → 공룡 좌표
  toView(clientX, clientY) {
    if (!this.rect) this.rect = this.stage.getBoundingClientRect();
    const r = this.rect;
    return { x: ((clientX - r.left) / r.width) * VIEW_W, y: ((clientY - r.top) / r.height) * VIEW_H };
  }
  // 공룡 좌표 → 화면 좌표
  toClient(x, y) {
    if (!this.rect) this.rect = this.stage.getBoundingClientRect();
    const r = this.rect;
    return { x: r.left + (x / VIEW_W) * r.width, y: r.top + (y / VIEW_H) * r.height };
  }
  invalidateRect() { this.rect = null; }

  // ── 브러시 ──
  // pt: {x, y, w} (공룡 좌표, w = 붓 지름)
  beginStroke(id, pt, opt) {
    // 그림 안에서 시작하면 그림 안쪽만, 밖(배경)에서 시작하면 배경만 칠한다
    const region = this.dino && this.hitPart(pt) < 0 ? 'bg' : 'pic';
    const s = { color: opt.color, erase: !!opt.erase, clip: !!opt.clip, region, last: pt, mid: pt };
    this.strokes.set(id, s);
    this.stamp(s, [pt]);
  }

  extendStroke(id, pts) {
    const s = this.strokes.get(id);
    if (!s) return;
    const samples = [];
    for (const p of pts) {
      const L = s.last;
      if (Math.hypot(p.x - L.x, p.y - L.y) < 0.6) continue;
      const M2 = { x: (L.x + p.x) / 2, y: (L.y + p.y) / 2, w: (L.w + p.w) / 2 };
      sampleQuad(s.mid, L, M2, samples);
      s.mid = M2;
      s.last = p;
    }
    if (samples.length) this.stamp(s, samples);
  }

  endStroke(id) {
    const s = this.strokes.get(id);
    if (!s) return;
    const samples = [];
    sampleQuad(s.mid, s.mid, s.last, samples);
    if (samples.length) this.stamp(s, samples);
    this.strokes.delete(id);
  }

  hasStroke(id) { return this.strokes.has(id); }

  // 공룡 실루엣 마스크: 부위를 하나씩 채워서 합친다.
  // (Path2D 를 합쳐 clip 하면 경로 방향이 반대인 부위가 겹치는 곳이 구멍이 된다)
  buildSilhouetteMask() {
    if (!this.silMask) {
      this.silMask = document.createElement('canvas');
      this.silMask.width = this.paint.width;
      this.silMask.height = this.paint.height;
    }
    this.silSmall = null; // 칠한 정도 계산용 작은 마스크는 다음 계산 때 다시 만든다
    const m = this.silMask.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, this.silMask.width, this.silMask.height);
    m.setTransform(this.ps, 0, 0, this.ps, 0, 0);
    m.fillStyle = '#000';
    for (const p of this.dino.parts) m.fill(p.path);
  }

  stamp(s, samples) {
    if (s.clip && this.dino && !s.erase) { this.stampClipped(s, samples); return; }
    const c = this.pctx;
    c.save();
    c.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    c.fillStyle = s.erase ? '#000' : s.color;
    c.beginPath();
    for (const p of samples) {
      const rr = Math.max(1, p.w / 2);
      c.moveTo(p.x + rr, p.y);
      c.arc(p.x, p.y, rr, 0, Math.PI * 2);
    }
    c.fill();
    c.restore();
  }

  // 실루엣 안쪽만: 획이 닿는 작은 사각형만 임시 캔버스에 그리고 마스크로 잘라 붙인다
  stampClipped(s, samples) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of samples) {
      const rr = Math.max(1, p.w / 2) + 2;
      x0 = Math.min(x0, p.x - rr); y0 = Math.min(y0, p.y - rr);
      x1 = Math.max(x1, p.x + rr); y1 = Math.max(y1, p.y + rr);
    }
    const W = this.paint.width, H = this.paint.height;
    const px0 = Math.max(0, Math.floor(x0 * this.ps)), py0 = Math.max(0, Math.floor(y0 * this.ps));
    const px1 = Math.min(W, Math.ceil(x1 * this.ps)), py1 = Math.min(H, Math.ceil(y1 * this.ps));
    const w = px1 - px0, h = py1 - py0;
    if (w <= 0 || h <= 0) return;
    if (!this.scratch || this.scratch.width < w || this.scratch.height < h) {
      this.scratch = document.createElement('canvas');
      this.scratch.width = Math.max(w, this.scratch?.width || 0, 256);
      this.scratch.height = Math.max(h, this.scratch?.height || 0, 256);
    }
    const t = this.scratch.getContext('2d');
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, w, h);
    t.setTransform(this.ps, 0, 0, this.ps, -px0, -py0);
    t.fillStyle = s.color;
    t.beginPath();
    for (const p of samples) {
      const rr = Math.max(1, p.w / 2);
      t.moveTo(p.x + rr, p.y);
      t.arc(p.x, p.y, rr, 0, Math.PI * 2);
    }
    t.fill();
    t.setTransform(1, 0, 0, 1, 0, 0);
    // 배경: 실루엣을 빼고 / 그림: 실루엣(획순 쓰기 중이면 지금 획)만 남긴다
    const mask = s.region === 'bg' ? this.silMask : (this.order && this.order.cur < this.order.total ? this.partMask : this.silMask);
    t.globalCompositeOperation = s.region === 'bg' ? 'destination-out' : 'destination-in';
    t.drawImage(mask, px0, py0, w, h, 0, 0, w, h);
    const c = this.pctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.drawImage(this.scratch, 0, 0, w, h, px0, py0, w, h);
    c.restore();
  }

  // ── 톡 채우기 ──
  hitPart(pt) {
    if (!this.dino) return -1;
    const parts = this.dino.parts;
    for (let i = parts.length - 1; i >= 0; i--) {
      if (this.hitCtx.isPointInPath(parts[i].path, pt.x, pt.y)) return i;
    }
    return -1;
  }

  // 톡 누른 곳을 채운다(누른 곳에서 퍼져 나가는 애니메이션).
  // 부위 번호를 돌려준다. 배경이면 BG(-2), 획순 쓰기에서 아직 차례가 아닌 획이면 -1.
  fillAt(pt, opt) {
    if (!this.dino) return -1;
    this.finishFill(); // 앞 채우기를 끝내야 획순(지금 획)이 최신이 된다
    let idx = this.hitPart(pt);
    if (idx < 0) {
      if (pt.x < 0 || pt.y < 0 || pt.x > VIEW_W || pt.y > VIEW_H) return -1;
      this.fillBackground(pt, opt);
      return BG;
    }
    const o = this.order;
    if (o && o.cur < o.total) {
      // 지금 획과 겹친 곳을 눌렀으면 지금 획으로 본다
      if (idx !== o.cur) {
        if (this.hitCtx.isPointInPath(this.dino.parts[o.cur].path, pt.x, pt.y)) idx = o.cur;
        else return -1;
      }
    }
    this.fillPart(idx, pt, opt);
    return idx;
  }

  // 배경 = 종이 전체 − 그림
  fillBackground(pt, opt) {
    this.prepareFillMask();
    const m = this.mask.getContext('2d');
    m.fillStyle = '#000';
    m.fillRect(0, 0, VIEW_W, VIEW_H);
    m.globalCompositeOperation = 'destination-out';
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.drawImage(this.silMask, 0, 0);
    m.globalCompositeOperation = 'source-over';
    this.animateFill(pt, opt, 380);
  }

  prepareFillMask() {
    this.finishFill();
    const W = this.paint.width, H = this.paint.height;
    if (!this.mask) {
      this.mask = document.createElement('canvas');
      this.mask.width = W; this.mask.height = H;
      this.tmp = document.createElement('canvas');
      this.tmp.width = W; this.tmp.height = H;
    }
    const m = this.mask.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, W, H);
    m.setTransform(this.ps, 0, 0, this.ps, 0, 0);
  }

  // 부위 하나 채우기. keepOther: 획순 쓰기에서 남은 곳만 채울 때 이미 칠한 색은 그대로 둔다
  fillPart(idx, pt, opt, keepOther = false) {
    this.prepareFillMask();
    // 보이는 영역 마스크 = 이 부위 − 앞에 있는 부위들
    // (획순 쓰기에서 지금 획은 획 모양 전체: 다음 획들은 아직 안 썼으니 겹친 곳도 이 획이다)
    const m = this.mask.getContext('2d');
    m.fillStyle = '#000';
    m.fill(this.dino.parts[idx].path);
    m.globalCompositeOperation = 'destination-out';
    const whole = this.order && idx === this.order.cur;
    if (!whole) for (let i = idx + 1; i < this.dino.parts.length; i++) m.fill(this.dino.parts[i].path);
    if (keepOther) {
      // 이미 칠한 곳은 빼고 빈 곳만
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.drawImage(this.paint, 0, 0);
    }
    m.globalCompositeOperation = 'source-over';
    // 획순 쓰기: 퍼지는 대신 쓰는 방향대로 붓이 지나가며 채운다
    const g = whole && this.dino.parts[idx].guide;
    if (g) this.animateFill(pt, opt, Math.min(1100, Math.max(450, pathLen(g) * 1.4)), g);
    else this.animateFill(pt, opt, 280);
  }

  animateFill(pt, opt, dur, write = null) {
    const start = performance.now();
    const anim = { pt, opt, done: false, radius: 0, write, f: 0 };
    const step = () => {
      if (anim.done) return;
      const t = Math.min(1, (performance.now() - start) / dur);
      const e = anim.write ? t * t * (3 - 2 * t) : 1 - Math.pow(1 - t, 3);
      anim.f = t >= 1 ? 1 : e;
      this.drawFill(anim, t >= 1 ? 2000 : 40 + e * 1000);
      if (t >= 1) { anim.done = true; this.fillAnim = null; this.onFillDone?.(); return; }
      requestAnimationFrame(step);
    };
    this.fillAnim = anim;
    step();
  }

  drawFill(anim, radius) {
    const W = this.paint.width, H = this.paint.height;
    const t = this.tmp.getContext('2d');
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, W, H);
    t.setTransform(this.ps, 0, 0, this.ps, 0, 0);
    t.fillStyle = anim.opt.erase ? '#000' : anim.opt.color;
    if (anim.write && radius < 2000) {
      // 획 굵기(92)와 둥근 끝을 다 덮는 굵은 붓으로 중심선을 따라간다
      const pts = partial(anim.write, anim.f);
      t.strokeStyle = t.fillStyle;
      t.lineWidth = 150;
      t.lineCap = 'round';
      t.lineJoin = 'round';
      t.beginPath();
      t.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) t.lineTo(pts[i][0], pts[i][1]);
      t.stroke();
    } else {
      t.beginPath();
      t.arc(anim.pt.x, anim.pt.y, radius, 0, Math.PI * 2);
      t.fill();
    }
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(this.mask, 0, 0);
    const c = this.pctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = anim.opt.erase ? 'destination-out' : 'source-over';
    c.drawImage(this.tmp, 0, 0);
    c.restore();
  }

  finishFill() {
    const a = this.fillAnim;
    this.fillAnim = null;
    if (a && !a.done) { a.done = true; a.f = 1; this.drawFill(a, 2000); this.onFillDone?.(); }
  }

  // 공룡 안쪽이 얼마나 칠해졌는지 (0~1). 작은 해상도로 줄여서 빠르게 센다.
  coverage() {
    if (!this.dino || !this.silMask) return 0;
    const w = 200, h = 150;
    this.ensureCovCanvas();
    const c = this.covCtx;
    if (!this.silSmall) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, w, h);
      c.drawImage(this.silMask, 0, 0, w, h);
      // 검은 외곽선·눈 밑은 칠해도 안 보이므로 세지 않는다
      c.setTransform(w / VIEW_W, 0, 0, h / VIEW_H, 0, 0);
      c.globalCompositeOperation = 'destination-out';
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.strokeStyle = '#000';
      c.fillStyle = '#000';
      c.lineWidth = OUTLINE_W + 4;
      for (const p of this.dino.parts) c.stroke(p.path);
      for (const d of this.dino.deco) {
        if (d.kind === 'fill') c.fill(d.path);
        else { c.lineWidth = d.width + 4; c.stroke(d.path); }
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      const d = c.getImageData(0, 0, w, h).data;
      // 테두리에 걸친 칸은 빼고, 확실히 안쪽인 칸만 센다
      this.silSmall = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) this.silSmall[i] = d[i * 4 + 3] > 250 ? 1 : 0;
    }
    c.clearRect(0, 0, w, h);
    c.drawImage(this.paint, 0, 0, w, h);
    const d = c.getImageData(0, 0, w, h).data;
    let inside = 0, painted = 0;
    for (let i = 0; i < w * h; i++) {
      if (!this.silSmall[i]) continue;
      inside++;
      if (d[i * 4 + 3] > 128) painted++;
    }
    return inside ? painted / inside : 0;
  }

  // ── 기타 ──
  clear() {
    const c = this.pctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.paint.width, this.paint.height);
    c.restore();
  }

  // 배경+색칠+외곽선을 합친 PNG Blob
  async exportPNG() {
    this.finishFill();
    const c = document.createElement('canvas');
    c.width = this.paint.width; c.height = this.paint.height;
    const x = c.getContext('2d');
    x.setTransform(this.ps, 0, 0, this.ps, 0, 0);
    drawBackground(x, this.dino);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(this.paint, 0, 0);
    // 외곽선은 지우기 합성을 쓰므로 따로 그려서 얹는다
    const o = document.createElement('canvas');
    o.width = c.width; o.height = c.height;
    const ox = o.getContext('2d');
    ox.setTransform(this.ps, 0, 0, this.ps, 0, 0);
    drawOutlines(ox, this.dino);
    x.drawImage(o, 0, 0);
    return new Promise((res) => c.toBlob(res, 'image/png'));
  }
}

function pathLen(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return s;
}

// 이차 베지어(a→c, 제어점 b)를 붓 지름에 맞춘 간격으로 샘플링
function sampleQuad(a, b, c, out) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y);
  const w = Math.min(a.w, c.w);
  const step = Math.max(0.8, w * 0.18);
  const n = Math.max(1, Math.ceil(len / step));
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push({
      x: u * u * a.x + 2 * u * t * b.x + t * t * c.x,
      y: u * u * a.y + 2 * u * t * b.y + t * t * c.y,
      w: a.w + (c.w - a.w) * t,
    });
  }
}

function drawBackground(ctx, dino) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 땅
  ctx.fillStyle = '#e9f6dc';
  ctx.beginPath();
  ctx.ellipse(VIEW_W / 2, VIEW_H + 260, VIEW_W * 0.8, 330, 0, 0, Math.PI * 2);
  ctx.fill();
  // 그림자
  ctx.fillStyle = 'rgba(80, 110, 60, 0.12)';
  ctx.beginPath();
  ctx.ellipse(470, 700, 340, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  // 작은 점 무늬
  ctx.fillStyle = 'rgba(160, 200, 230, 0.35)';
  for (let y = 40; y < 420; y += 70) {
    for (let x = 40 + ((y / 70) % 2) * 35; x < VIEW_W; x += 70) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (dino) {
    ctx.fillStyle = '#ffffff';
    for (const p of dino.parts) ctx.fill(p.path); // 부위별로 채워야 겹친 곳에 구멍이 안 생긴다
  }
}

function drawOutlines(ctx, dino) {
  if (!dino) return;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = OUTLINE_W;
  // 뒤 → 앞 순서로, 앞 부위가 뒤 부위의 선을 가리게 한다.
  for (const p of dino.parts) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.fill(p.path);
    ctx.globalCompositeOperation = 'source-over';
    ctx.stroke(p.path);
  }
  for (const d of dino.deco) {
    if (d.kind === 'fill') {
      ctx.fillStyle = d.color;
      ctx.fill(d.path);
    } else {
      ctx.lineWidth = d.width;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke(d.path);
    }
  }
}
