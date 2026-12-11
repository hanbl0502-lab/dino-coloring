// 비눗방울을 잡아라!
// 비눗방울이 아래에서 둥실둥실 올라온다. 손가락으로 톡(또는 쓱) 대거나,
// 카메라 앞에서 손을 가져다 대면(손가락·주먹·손바닥 어디든) 퐁 터진다.
// 실패·시간 제한 없음. 20개 터뜨릴 때마다 "잘했어요!"

import { CamClap } from './clap.js';

const MAX_BUBBLES = 7;
const SPAWN_MS = 650;
const CHEER_EVERY = 20;
const HAND_DOT = 14;      // 손 마디 하나가 차지하는 반지름(px): 이만큼 겹쳐도 닿은 것으로 본다

export class BubbleGame {
  constructor({ root, canvas, video, sound, fx, getSettings, onStatus }) {
    this.o = { root, canvas, video, sound, fx, getSettings, onStatus };
    this.x = canvas.getContext('2d');
    this.bubbles = [];
    this.pops = [];
    this.handPts = [];
    this.popped = 0;
    this.active = false;
    this.paused = false;
    this.lastSpawn = 0;
    this.camStatus = '';
    this.cam = new CamClap({
      video,
      getSettings,
      onPoints: (hands) => { this.handPts = hands; this.handSeen = performance.now(); },
      onStatus: (t) => { this.camStatus = t; this.o.onStatus?.(this.statusText()); },
    });
    this.frame = this.frame.bind(this);
    const touch = (e) => {
      e.preventDefault();
      if (!this.active || this.paused) return;
      if (e.type === 'pointermove' && e.pointerType === 'mouse' && !e.buttons) return;
      sound.unlock();
      const list = e.getCoalescedEvents?.() || [e];
      for (const q of list) this.popAt(q.clientX, q.clientY, 0);
    };
    canvas.addEventListener('pointerdown', touch);
    canvas.addEventListener('pointermove', touch);
    window.addEventListener('resize', () => this.resize());
  }

  statusText() {
    if (!this.o.getSettings().bubbleCamera) return '카메라 꺼짐 (터치로만 터뜨려요)';
    return this.cam.running ? `${this.camStatus} · 손 ${this.handPts.length}개` : this.camStatus;
  }

  enter() {
    this.active = true;
    this.o.root.hidden = false;
    this.resize();
    this.bubbles = [];
    this.pops = [];
    this.popped = 0;
    this.lastSpawn = 0;
    this.syncInputs();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    setTimeout(() => this.o.sound.say('비눗방울을 터뜨려 봐요!'), 250);
  }

  exit() {
    this.active = false;
    this.o.root.hidden = true;
    cancelAnimationFrame(this.raf);
    this.cam.stop();
    this.handPts = [];
  }

  syncInputs() {
    if (this.active && this.o.getSettings().bubbleCamera) this.cam.start();
    else { this.cam.stop(); this.handPts = []; }
  }

  updateView() { if (this.cam.stream) this.cam.updateView(); }
  setPaused(p) { this.paused = p; }

  resize() {
    const c = this.o.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    c.width = Math.round(this.W * dpr);
    c.height = Math.round(this.H * dpr);
    this.base = Math.max(48, Math.min(this.W, this.H) * 0.1);
  }

  spawn(now) {
    const r = this.base * (0.75 + Math.random() * 0.55);
    // 다른 방울과 너무 겹치지 않는 x 고르기
    let best = null;
    for (let k = 0; k < 12; k++) {
      const x = r + 10 + Math.random() * Math.max(1, this.W - 2 * r - 20);
      const d = Math.min(Infinity, ...this.bubbles.filter((b) => b.y > this.H - 3 * r).map((b) => Math.abs(b.x - x)));
      if (!best || d > best.d) best = { x, d };
    }
    this.bubbles.push({
      x: best.x, y: this.H + r, r,
      vy: -(38 + Math.random() * 42),
      sway: 18 + Math.random() * 26, phase: Math.random() * 6, freq: 0.8 + Math.random() * 0.8,
      hue: Math.random() * 360, born: now,
    });
  }

  // (x, y)에서 반지름 pad 만큼 닿은 방울을 터뜨린다
  popAt(x, y, pad) {
    let hit = false;
    for (const b of this.bubbles) {
      if (b.dead) continue;
      if (Math.hypot((b.drawX ?? b.x) - x, b.y - y) < b.r + pad) { this.pop(b); hit = true; }
    }
    return hit;
  }

  pop(b) {
    b.dead = true;
    const bx = b.drawX ?? b.x;
    this.pops.push({ x: bx, y: b.y, r: b.r, hue: b.hue, t: performance.now() });
    this.o.fx.puff(bx, b.y, `hsl(${b.hue}, 90%, 75%)`);
    this.o.sound.bubblePop?.(b.r / this.base);
    this.popped += 1;
    this.o.root.dataset.popped = String(this.popped);
    if (this.popped % CHEER_EVERY === 0) {
      setTimeout(() => {
        if (!this.active) return;
        this.o.fx.celebrate({ left: 0, top: 0, width: this.W, height: this.H });
        this.o.sound.fanfare();
        setTimeout(() => this.o.sound.say('와! 잘했어요!'), 450);
      }, 300);
    }
  }

  frame(now) {
    if (!this.active) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused && this.bubbles.length < MAX_BUBBLES && now - this.lastSpawn > (this.lastSpawn ? SPAWN_MS : 200)) {
      this.lastSpawn = now;
      this.spawn(now);
    }
    if (this.paused && ((now / 300) | 0) !== this.stTick) {
      this.stTick = (now / 300) | 0;
      this.o.onStatus?.(this.statusText());
    }
    for (const b of this.bubbles) {
      b.y += b.vy * dt;
      b.drawX = b.x + Math.sin((now - b.born) / 1000 * b.freq + b.phase) * b.sway; // 흔들리는 위치 (그리기·닿기 모두)
    }
    // 카메라 손이 닿으면 터진다 (손가락·주먹·손바닥 상관없이 손 마디 어디든)
    const hands = now - (this.handSeen || 0) < 300 ? this.handPts : [];
    if (!this.paused) {
      for (const pts of hands) for (const p of pts) this.popAt(p.x, p.y, HAND_DOT);
    }
    this.bubbles = this.bubbles.filter((b) => !b.dead && b.y > -b.r - 10);

    const x = this.x;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, this.o.canvas.width, this.o.canvas.height);
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const b of this.bubbles) drawBubble(x, b.drawX, b.y, b.r, b.hue, (now - b.born) / 1000);

    // 터지는 모양: 퍼지는 고리 + 물방울
    this.pops = this.pops.filter((p) => now - p.t < 450);
    for (const p of this.pops) {
      const k = (now - p.t) / 450;
      x.save();
      x.globalAlpha = 1 - k;
      x.strokeStyle = `hsl(${p.hue}, 90%, 80%)`;
      x.lineWidth = 6 * (1 - k) + 1;
      x.beginPath();
      x.arc(p.x, p.y, p.r * (1 + k * 0.6), 0, Math.PI * 2);
      x.stroke();
      x.fillStyle = '#ffffff';
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + p.hue;
        const d = p.r * (0.9 + k * 0.9);
        x.beginPath();
        x.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 5 * (1 - k) + 1, 0, Math.PI * 2);
        x.fill();
      }
      x.restore();
    }

    // 카메라 손 보여 주기 (마디마다 하얀 점)
    for (const pts of hands) {
      x.save();
      x.fillStyle = 'rgba(255,255,255,0.55)';
      x.strokeStyle = 'rgba(90,120,200,0.55)';
      x.lineWidth = 3;
      for (const p of pts) {
        x.beginPath();
        x.arc(p.x, p.y, HAND_DOT, 0, Math.PI * 2);
        x.fill();
        x.stroke();
      }
      x.restore();
    }
  }
}

// 무지갯빛 비눗방울
function drawBubble(x, cx, cy, r, hue, t) {
  x.save();
  // 몸통: 가운데는 거의 투명, 가장자리로 갈수록 빛깔
  const g = x.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, 'rgba(255,255,255,0.10)');
  g.addColorStop(0.7, `hsla(${hue}, 90%, 85%, 0.18)`);
  g.addColorStop(0.92, `hsla(${hue + 60}, 90%, 75%, 0.45)`);
  g.addColorStop(1, `hsla(${hue + 120}, 90%, 70%, 0.7)`);
  x.fillStyle = g;
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.fill();
  // 무지개 테두리
  let rim;
  if (x.createConicGradient) {
    rim = x.createConicGradient(t * 0.8 + hue / 57, cx, cy);
    ['#ff8fb1', '#ffd36e', '#8fe3a0', '#86c8ff', '#c9a2ff', '#ff8fb1'].forEach((c, i, a) => rim.addColorStop(i / (a.length - 1), c));
  } else {
    rim = `hsl(${hue}, 90%, 70%)`;
  }
  x.strokeStyle = rim;
  x.globalAlpha = 0.85;
  x.lineWidth = Math.max(3, r * 0.06);
  x.stroke();
  x.globalAlpha = 1;
  // 반짝임
  x.fillStyle = 'rgba(255,255,255,0.85)';
  x.beginPath();
  x.ellipse(cx - r * 0.38, cy - r * 0.42, r * 0.2, r * 0.11, -0.7, 0, Math.PI * 2);
  x.fill();
  x.beginPath();
  x.arc(cx - r * 0.12, cy - r * 0.62, r * 0.05, 0, Math.PI * 2);
  x.fill();
  x.restore();
}
