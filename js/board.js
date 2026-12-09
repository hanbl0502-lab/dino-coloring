// 그림판: 배경 → 색칠 → 외곽선 3개 레이어.
// - 색칠 레이어는 공룡 좌표(1000×750)의 PAINT_SCALE 배 고정 해상도라서
//   화면 회전/크기 변경에도 그림이 그대로 남는다.
// - 배경·외곽선 레이어는 벡터라서 크기가 바뀔 때마다 devicePixelRatio 로 다시 그린다.

import { VIEW_W, VIEW_H, compileDino } from './dinos.js';

const PAINT_SCALE = 2;                 // 2000×1500 (갤럭시 탭 화면에서 1:1 에 가깝다)
const OUTLINE = '#2b2540';
const OUTLINE_W = 8;
const PAPER = '#fffdf6';

export class Board {
  constructor(stage) {
    this.stage = stage;
    this.area = stage.parentElement;
    this.bg = stage.querySelector('#layer-bg');
    this.paint = stage.querySelector('#layer-paint');
    this.line = stage.querySelector('#layer-line');

    this.paint.width = VIEW_W * PAINT_SCALE;
    this.paint.height = VIEW_H * PAINT_SCALE;
    this.pctx = this.paint.getContext('2d');
    this.pctx.setTransform(PAINT_SCALE, 0, 0, PAINT_SCALE, 0, 0);

    // 톡 채우기용 임시 캔버스 (필요할 때 만든다)
    this.mask = null;
    this.tmp = null;
    this.fillAnim = null;

    // isPointInPath 판정 전용 (변환 없음)
    this.hitCtx = document.createElement('canvas').getContext('2d');

    this.strokes = new Map();
    this.dino = null;
    this.rect = null;

    new ResizeObserver(() => this.layout()).observe(this.area);
    window.addEventListener('orientationchange', () => setTimeout(() => this.layout(), 250));
  }

  setDino(def) {
    this.finishFill();
    this.strokes.clear();
    this.dino = compileDino(def);
    this.buildSilhouetteMask();
    this.clear();
    this.renderStatic();
  }

  // ── 크기 ──
  layout() {
    const w = this.area.clientWidth, h = this.area.clientHeight;
    if (!w || !h) return;
    const s = Math.min(w / VIEW_W, h / VIEW_H);
    const cw = Math.floor(VIEW_W * s), ch = Math.floor(VIEW_H * s);
    this.stage.style.width = cw + 'px';
    this.stage.style.height = ch + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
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
    const s = { color: opt.color, erase: !!opt.erase, clip: !!opt.clip, last: pt, mid: pt };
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
    m.setTransform(PAINT_SCALE, 0, 0, PAINT_SCALE, 0, 0);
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
    const px0 = Math.max(0, Math.floor(x0 * PAINT_SCALE)), py0 = Math.max(0, Math.floor(y0 * PAINT_SCALE));
    const px1 = Math.min(W, Math.ceil(x1 * PAINT_SCALE)), py1 = Math.min(H, Math.ceil(y1 * PAINT_SCALE));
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
    t.setTransform(PAINT_SCALE, 0, 0, PAINT_SCALE, -px0, -py0);
    t.fillStyle = s.color;
    t.beginPath();
    for (const p of samples) {
      const rr = Math.max(1, p.w / 2);
      t.moveTo(p.x + rr, p.y);
      t.arc(p.x, p.y, rr, 0, Math.PI * 2);
    }
    t.fill();
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(this.silMask, px0, py0, w, h, 0, 0, w, h);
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

  // 부위 하나를 채운다(톡 누른 곳에서 퍼져 나가는 애니메이션). 채운 부위 번호를 돌려준다.
  fillAt(pt, opt) {
    const idx = this.hitPart(pt);
    if (idx < 0) return -1;
    this.finishFill();
    const W = this.paint.width, H = this.paint.height;
    if (!this.mask) {
      this.mask = document.createElement('canvas');
      this.mask.width = W; this.mask.height = H;
      this.tmp = document.createElement('canvas');
      this.tmp.width = W; this.tmp.height = H;
    }
    // 보이는 영역 마스크 = 이 부위 − 앞에 있는 부위들
    const m = this.mask.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, W, H);
    m.setTransform(PAINT_SCALE, 0, 0, PAINT_SCALE, 0, 0);
    m.fillStyle = '#000';
    m.fill(this.dino.parts[idx].path);
    m.globalCompositeOperation = 'destination-out';
    for (let i = idx + 1; i < this.dino.parts.length; i++) m.fill(this.dino.parts[i].path);
    m.globalCompositeOperation = 'source-over';

    const start = performance.now();
    const dur = 280;
    const anim = { pt, opt, done: false, radius: 0 };
    const step = () => {
      if (anim.done) return;
      const t = Math.min(1, (performance.now() - start) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      this.drawFill(anim, t >= 1 ? 2000 : 40 + e * 1000);
      if (t >= 1) { anim.done = true; this.fillAnim = null; return; }
      requestAnimationFrame(step);
    };
    this.fillAnim = anim;
    step();
    return idx;
  }

  drawFill(anim, radius) {
    const W = this.paint.width, H = this.paint.height;
    const t = this.tmp.getContext('2d');
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, W, H);
    t.setTransform(PAINT_SCALE, 0, 0, PAINT_SCALE, 0, 0);
    t.fillStyle = anim.opt.erase ? '#000' : anim.opt.color;
    t.beginPath();
    t.arc(anim.pt.x, anim.pt.y, radius, 0, Math.PI * 2);
    t.fill();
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
    if (a && !a.done) { a.done = true; this.drawFill(a, 2000); }
    this.fillAnim = null;
  }

  // 공룡 안쪽이 얼마나 칠해졌는지 (0~1). 작은 해상도로 줄여서 빠르게 센다.
  coverage() {
    if (!this.dino || !this.silMask) return 0;
    const w = 200, h = 150;
    if (!this.covCanvas) {
      this.covCanvas = document.createElement('canvas');
      this.covCanvas.width = w; this.covCanvas.height = h;
      this.covCtx = this.covCanvas.getContext('2d', { willReadFrequently: true });
    }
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
    x.setTransform(PAINT_SCALE, 0, 0, PAINT_SCALE, 0, 0);
    drawBackground(x, this.dino);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(this.paint, 0, 0);
    // 외곽선은 지우기 합성을 쓰므로 따로 그려서 얹는다
    const o = document.createElement('canvas');
    o.width = c.width; o.height = c.height;
    const ox = o.getContext('2d');
    ox.setTransform(PAINT_SCALE, 0, 0, PAINT_SCALE, 0, 0);
    drawOutlines(ox, this.dino);
    x.drawImage(o, 0, 0);
    return new Promise((res) => c.toBlob(res, 'image/png'));
  }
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
