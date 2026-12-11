// 별을 잡아라!
// 밤하늘에 웃는 별이 둥실둥실 떠다닌다. 박수(소리/카메라)나 터치로 잡는다.
// 실패·시간 제한 없음. 10개를 모으면 "잘했어요!" 하고 다시 처음부터.

import { MicClap, CamClap } from './clap.js';

const STAR_COLORS = ['#ffd60a', '#ffb13b', '#ff8fc4', '#7be38f', '#7cc4ff', '#c79bff'];
const COUNT_WORDS = ['하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const GOAL = 10;
const MAX_STARS = 3;
const SPAWN_MS = 2200;
const MATCH_MS = 450;   // 소리 박수와 동작 박수가 이 시간 안에 같이 있어야 박수로 본다
const NEAR = 1.8;       // 박수 친 곳(두 손 가운데)이 별에서 별 크기 × 이 값 안이어야 잡힌다
const GRAB_NEAR = 1.4;  // 쥔 손이 별에서 별 크기 × 이 값 안이어야 잡힌다

const ease = (t) => 1 - Math.pow(1 - t, 3);
const back = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

export class StarGame {
  constructor({ root, canvas, counter, hands, video, sound, fx, getSettings, onStatus }) {
    this.o = { root, canvas, counter, hands, video, sound, fx, getSettings, onStatus };
    this.x = canvas.getContext('2d');
    this.stars = [];
    this.claps = [];
    this.count = 0;
    this.active = false;
    this.paused = false;
    this.lastSpawn = 0;
    this.status = { mic: '', cam: '' };
    this.lastMicClap = 0;
    this.pendingCam = null;
    this.handPts = [];
    this.mic = new MicClap({
      onClap: () => this.onMicClap(),
      getSensitivity: () => getSettings().clapSensitivity,
      isMuted: () => this.paused || sound.isOutputting(),
      onStatus: (t) => this.setStatus('mic', t),
    });
    this.cam = new CamClap({
      video,
      getSettings,
      onClap: (x, y) => this.onCamClap(x, y),
      onGrab: (x, y) => this.onGrab(x, y),
      onHands: (pts) => this.showHands(pts),
      onStatus: (t) => this.setStatus('cam', t),
    });
    this.frame = this.frame.bind(this);
    this.buildCounter();
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!this.active || this.paused) return;
      sound.unlock();
      this.onTap(e.clientX, e.clientY);
    });
    window.addEventListener('resize', () => this.resize());
  }

  setStatus(k, t) {
    this.status[k] = t;
    this.o.onStatus?.(this.statusText());
  }

  statusText() {
    const s = this.o.getSettings();
    const parts = [];
    if (this.mic.running) parts.push(`${this.status.mic} (소리 크기 ${this.mic.level.toFixed(2)})`);
    else if (this.status.mic && s.clapInput === 'both') parts.push(`${this.status.mic} → 동작만 봐요`);
    if (this.cam.running) parts.push(`${this.status.cam} · 손 ${this.cam.hands}개${this.cam.ratio != null ? ` · 손 사이 ${this.cam.ratio.toFixed(2)}` : ''}`);
    else if (this.status.cam && (s.clapInput === 'camera' || s.clapInput === 'both')) parts.push(this.status.cam);
    return parts.join('  ·  ');
  }

  // ── 화면 들어가기/나가기 ──
  enter() {
    this.active = true;
    this.o.root.hidden = false;
    this.resize();
    this.stars = [];
    this.claps = [];
    this.setCount(0);
    this.lastSpawn = 0;
    this.syncInputs();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    setTimeout(() => this.o.sound.say(this.o.getSettings().grabCatch ? '별을 잡아라! 별 옆에서 박수 치거나, 손으로 꽉 잡아 봐요!' : '별을 잡아라! 별 옆에서 박수를 쳐 봐요!'), 250);
  }

  exit() {
    this.active = false;
    this.o.root.hidden = true;
    cancelAnimationFrame(this.raf);
    this.mic.stop();
    this.cam.stop();
    this.showHands([]);
    clearTimeout(this.resetTimer);
  }

  // 설정에 맞게 마이크/카메라 켜고 끄기
  syncInputs() {
    const mode = this.o.getSettings().clapInput;
    const wantMic = this.active && mode === 'both';
    const wantCam = this.active && (mode === 'both' || mode === 'camera');
    if (wantMic) this.mic.start(); else this.mic.stop();
    if (wantCam) this.cam.start(); else { this.cam.stop(); this.setStatus('cam', ''); }
    if (!wantMic) this.setStatus('mic', '');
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
    this.R = Math.max(56, Math.min(this.W, this.H) * 0.11);
  }

  // ── 위쪽 별 10칸 ──
  buildCounter() {
    const el = this.o.counter;
    el.innerHTML = '';
    for (let i = 0; i < GOAL; i++) {
      const s = document.createElement('div');
      s.className = 'slot';
      s.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 L40 23 L59 25 L45 38 L49 58 L32 48 L15 58 L19 38 L5 25 L24 23 Z"/></svg>';
      el.appendChild(s);
    }
  }

  setCount(n) {
    this.count = n;
    [...this.o.counter.children].forEach((s, i) => s.classList.toggle('on', i < n));
  }

  slotCenter(i) {
    const s = this.o.counter.children[Math.min(i, GOAL - 1)];
    const r = s.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  // ── 별 만들기 ──
  spawn(now) {
    const R = this.R, W = this.W, H = this.H;
    const top = 120 + R, bottom = H - R - 20, left = R + 30, right = W - R - 30;
    let best = null;
    for (let k = 0; k < 20; k++) {
      const p = { x: left + Math.random() * Math.max(1, right - left), y: top + Math.random() * Math.max(1, bottom - top) };
      const d = Math.min(Infinity, ...this.stars.map((s) => Math.hypot(s.x - p.x, s.y - p.y)));
      if (!best || d > best.d) best = { ...p, d };
      if (d > R * 3) break;
    }
    const a = Math.random() * Math.PI * 2, sp = 12 + Math.random() * 22;
    this.stars.push({
      x: best.x, y: best.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      color: STAR_COLORS[(Math.random() * STAR_COLORS.length) | 0],
      born: now, phase: Math.random() * 6, spin: (Math.random() - 0.5) * 0.3,
      state: 'idle', caughtAt: 0,
    });
    this.o.sound.twinkle?.();
  }

  idleStars() { return this.stars.filter((s) => s.state === 'idle'); }

  // ── 잡기 ──
  onTap(x, y) {
    const hit = this.idleStars().find((s) => Math.hypot(s.x - x, s.y - y) < this.R * 1.35);
    if (hit) this.catchStar(hit);
    else this.o.fx.puff(x, y, '#fff7b0');
  }

  // 별 잡기 규칙: 카메라로 본 손이 별 가까이에서 박수 "동작"을 하고,
  // 마이크로 박수 "소리"도 같이 들려야 잡힌다. 소리만 나거나, 별에서 먼 곳의 박수는 안 잡힌다.
  // (부모 설정 '동작만'이면 소리는 보지 않는다. 마이크를 못 쓰는 경우도 동작만 본다)
  needSound() { return this.o.getSettings().clapInput === 'both' && this.mic.running; }

  onCamClap(x, y) {
    if (!this.active || this.paused) return;
    const now = performance.now();
    if (!this.needSound() || now - this.lastMicClap < MATCH_MS) {
      this.lastMicClap = 0;
      this.resolveClap(x, y);
    } else {
      this.pendingCam = { x, y, t: now }; // 소리가 조금 늦게 올 수 있다
    }
  }

  onMicClap() {
    if (!this.active || this.paused) return;
    const now = performance.now();
    const p = this.pendingCam;
    if (p && now - p.t < MATCH_MS) {
      this.pendingCam = null;
      this.resolveClap(p.x, p.y);
    } else {
      this.lastMicClap = now; // 동작이 조금 늦게 올 수 있다. 소리만으로는 아무것도 안 잡힌다
    }
  }

  // 편 손을 별 가까이 가져가서 꽉 쥐면 잡힌다 (소리는 보지 않는다)
  onGrab(x, y) {
    if (!this.active || this.paused || !this.o.getSettings().grabCatch) return;
    const list = this.idleStars()
      .map((s) => ({ s, d: Math.hypot(s.x - x, s.y - y) }))
      .filter((o) => o.d < this.R * GRAB_NEAR)
      .sort((a, b) => a.d - b.d);
    if (list.length) this.catchStar(list[0].s);
  }

  resolveClap(x, y) {
    this.claps.push({ x, y, t: performance.now() });
    const list = this.idleStars()
      .map((s) => ({ s, d: Math.hypot(s.x - x, s.y - y) }))
      .filter((o) => o.d < this.R * NEAR)
      .sort((a, b) => a.d - b.d);
    if (list.length) this.catchStar(list[0].s);
  }

  // 손이 별 가까이 있나: 두 손이 보이면 두 손 가운데(박수 칠 곳), 한 손이면 그 손
  nearHand(s) {
    const h = this.handPts || [];
    if (!h.length) return false;
    const d = (p) => Math.hypot(p.x - s.x, p.y - s.y);
    if (h.length >= 2 && d({ x: (h[0].x + h[1].x) / 2, y: (h[0].y + h[1].y) / 2 }) < this.R * NEAR) return true;
    return this.o.getSettings().grabCatch && h.some((p) => d(p) < this.R * GRAB_NEAR);
  }

  catchStar(s) {
    if (this.count >= GOAL || s.state !== 'idle') return;
    s.state = 'caught';
    s.caughtAt = performance.now();
    s.from = { x: s.x, y: s.y };
    s.slot = this.count;
    s.to = this.slotCenter(this.count);
    this.count += 1;
    const n = this.count;
    this.o.fx.puff(s.x, s.y, s.color);
    this.o.fx.puff(s.x, s.y, '#ffffff');
    this.o.sound.catchStar?.(n);
    this.o.sound.say(`${COUNT_WORDS[n - 1]}!`);
    if (n >= GOAL) {
      this.resetTimer = setTimeout(() => this.finish(), 900);
    }
  }

  finish() {
    if (!this.active) return;
    this.o.fx.celebrate({ left: 0, top: 0, width: this.W, height: this.H });
    this.o.sound.fanfare();
    setTimeout(() => this.o.sound.say('잘했어요! 별을 열 개 잡았어요!'), 450);
    this.o.counter.classList.remove('wiggle');
    void this.o.counter.offsetWidth;
    this.o.counter.classList.add('wiggle');
    this.resetTimer = setTimeout(() => {
      if (!this.active) return;
      this.o.counter.classList.remove('wiggle');
      this.stars = [];
      this.setCount(0);
      this.lastSpawn = 0;
    }, 4200);
  }

  // ── 카메라 손 표시 ──
  showHands(pts) {
    this.handPts = pts;
    this.o.hands.forEach((el, i) => {
      const p = pts[i];
      el.hidden = !p || !this.active;
      if (p) el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      el.classList.toggle('fist', !!p?.fist);
    });
  }

  // ── 그리기 ──
  frame(now) {
    if (!this.active) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused && this.count < GOAL && this.idleStars().length < MAX_STARS && now - this.lastSpawn > (this.lastSpawn ? SPAWN_MS : 300)) {
      this.lastSpawn = now;
      this.spawn(now);
    }
    if ((this.o.getSettings().debug || this.paused) && ((now / 250) | 0) !== this.dbgTick) {
      this.dbgTick = (now / 250) | 0;
      this.o.onStatus?.(this.statusText());
    }
    const x = this.x, R = this.R;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, this.o.canvas.width, this.o.canvas.height);
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    for (const s of this.stars) {
      if (s.state === 'idle') {
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.x < R + 20 || s.x > this.W - R - 20) s.vx *= -1;
        if (s.y < 120 + R || s.y > this.H - R - 10) s.vy *= -1;
        s.x = Math.min(this.W - R - 20, Math.max(R + 20, s.x));
        s.y = Math.min(this.H - R - 10, Math.max(120 + R, s.y));
        const t = (now - s.born) / 1000;
        const appear = Math.min(1, t / 0.55);
        const sc = (appear < 1 ? back(appear) : 1) * (1 + 0.05 * Math.sin(t * 3 + s.phase));
        const bob = Math.sin(t * 1.8 + s.phase) * R * 0.08;
        if (this.nearHand(s)) {
          // 손이 가까이 왔어요: 별 둘레에 반짝이는 링 (여기서 박수!)
          x.save();
          x.strokeStyle = `rgba(255,246,170,${0.55 + 0.35 * Math.sin(t * 10)})`;
          x.lineWidth = 8;
          x.setLineDash([14, 12]);
          x.lineDashOffset = -t * 60;
          x.beginPath();
          x.arc(s.x, s.y + bob, R * 1.35, 0, Math.PI * 2);
          x.stroke();
          x.restore();
        }
        drawStar(x, s.x, s.y + bob, R * sc, s.color, Math.sin(t * 0.9 + s.phase) * 0.12, t, true);
      } else {
        const t = (now - s.caughtAt) / 1000;
        if (t < 0.35) {
          const k = ease(t / 0.35);
          drawStar(x, s.x, s.y, R * (1 + 0.45 * k), s.color, k * Math.PI * 0.8, t, false, true);
        } else if (t < 0.95) {
          const k = ease((t - 0.35) / 0.6);
          const px = s.from.x + (s.to.x - s.from.x) * k;
          const py = s.from.y + (s.to.y - s.from.y) * k - Math.sin(k * Math.PI) * 120;
          drawStar(x, px, py, R * (1.45 - 1.15 * k), s.color, Math.PI * 0.8 + k * Math.PI * 2, t, false, true);
          if (Math.random() < 0.5) this.o.fx.sparkle(px, py, s.color);
        } else {
          s.done = true;
          const slot = this.o.counter.children[s.slot];
          slot?.classList.add('on', 'pop');
          setTimeout(() => slot?.classList.remove('pop'), 400);
        }
      }
    }
    this.stars = this.stars.filter((s) => !s.done);

    // 박수 표시 👏
    this.claps = this.claps.filter((c) => now - c.t < 650);
    for (const c of this.claps) {
      const k = (now - c.t) / 650;
      x.save();
      x.globalAlpha = 1 - k;
      x.font = `${Math.round(R * (0.9 + k * 0.6))}px "Noto Color Emoji", "Apple Color Emoji", sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('👏', c.x, c.y - k * 30);
      x.restore();
    }
  }
}

// 웃는 별 (둥근 다섯 꼭지)
function drawStar(x, cx, cy, r, color, rot, t, face, happy = false) {
  x.save();
  x.translate(cx, cy);
  x.rotate(rot);
  // 반짝이는 빛
  const g = x.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.6);
  g.addColorStop(0, 'rgba(255,255,220,0.55)');
  g.addColorStop(1, 'rgba(255,255,220,0)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(0, 0, r * 1.6, 0, Math.PI * 2);
  x.fill();
  // 별
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.5;
    x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  x.closePath();
  x.lineJoin = 'round';
  x.lineWidth = r * 0.16;
  x.strokeStyle = color;
  x.fillStyle = color;
  x.stroke();
  x.fill();
  x.lineWidth = r * 0.06;
  x.strokeStyle = 'rgba(43,37,64,0.85)';
  x.stroke();
  // 얼굴
  const blink = face && (t % 4) > 3.85;
  x.fillStyle = '#2b2540';
  x.strokeStyle = '#2b2540';
  x.lineCap = 'round';
  x.lineWidth = r * 0.06;
  for (const ex of [-0.2, 0.2]) {
    if (blink || happy) {
      x.beginPath();
      x.arc(ex * r, 0.02 * r, r * 0.07, Math.PI * 1.1, Math.PI * 1.9);
      x.stroke();
    } else {
      x.beginPath();
      x.ellipse(ex * r, 0, r * 0.065, r * 0.08, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(ex * r + r * 0.025, -r * 0.03, r * 0.025, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#2b2540';
    }
  }
  x.beginPath();
  x.arc(0, r * 0.1, r * (happy ? 0.16 : 0.12), 0.15 * Math.PI, 0.85 * Math.PI);
  x.stroke();
  x.fillStyle = 'rgba(255,120,150,0.5)';
  for (const ex of [-0.32, 0.32]) {
    x.beginPath();
    x.ellipse(ex * r, r * 0.14, r * 0.08, r * 0.05, 0, 0, Math.PI * 2);
    x.fill();
  }
  x.restore();
}
