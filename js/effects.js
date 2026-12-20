// 화면 전체 효과 캔버스: 붓 끝 반짝이, 무지개 지우개 꼬리, 축하 별/폭죽

const RAINBOW = ['#ff5a5a', '#ffb13b', '#ffe14d', '#4cd07a', '#5aa9ff', '#9b6bff'];
const MAX = 700;
const MAX_LITE = 120;

export class Effects {
  constructor(canvas, { lite = false } = {}) {
    this.c = canvas;
    this.lite = lite;           // 가벼운 모드: 입자 수를 줄이고 해상도도 낮춘다
    this.x = canvas.getContext('2d');
    this.ps = [];
    this.running = false;
    this.lastSpark = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.lite ? 1 : 2);
    this.dpr = dpr;
    this.c.width = Math.round(window.innerWidth * dpr);
    this.c.height = Math.round(window.innerHeight * dpr);
  }

  add(p) {
    if (this.lite && (this.ps.length >= MAX_LITE || Math.random() < 0.5)) return;
    if (this.ps.length >= MAX) this.ps.shift();
    this.ps.push(p);
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
  }

  // 붓 끝 반짝이 (살짝만)
  sparkle(x, y, color) {
    const now = performance.now();
    if (now - this.lastSpark < 45) return;
    this.lastSpark = now;
    const n = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 60;
      this.add({
        kind: Math.random() < 0.6 ? 'star' : 'dot',
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, g: 40,
        r: 5 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6,
        color: Math.random() < 0.35 ? '#ffffff' : color, life: 0, max: 0.55 + Math.random() * 0.3,
      });
    }
  }

  // 무지개 지우개 꼬리
  rainbow(x, y, size = 30) {
    const now = performance.now();
    if (now - this.lastSpark < 25) return;
    this.lastSpark = now;
    const col = RAINBOW[(now / 60 | 0) % RAINBOW.length];
    this.add({ kind: 'ring', x, y, vx: 0, vy: 0, g: 0, r: size * 0.6, grow: 60, color: col, life: 0, max: 0.5, rot: 0, vr: 0 });
    const a = Math.random() * Math.PI * 2;
    this.add({
      kind: 'star', x, y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70 - 30, g: 60, r: 7, rot: 0, vr: 4,
      color: RAINBOW[(Math.random() * RAINBOW.length) | 0], life: 0, max: 0.6,
    });
  }

  // 톡 채우기: 작은 별 퐁
  puff(x, y, color) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, sp = 120 + Math.random() * 80;
      this.add({
        kind: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 80, r: 7 + Math.random() * 5,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, color: i % 3 === 0 ? '#fff' : color, life: 0, max: 0.6,
      });
    }
  }

  // 축하! 폭죽과 별
  celebrate(rect) {
    const W = window.innerWidth, H = window.innerHeight;
    const burst = (cx, cy, delay) => setTimeout(() => {
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * Math.PI * 2, sp = 160 + Math.random() * 340;
        this.add({
          kind: Math.random() < 0.5 ? 'star' : 'confetti', x: cx, y: cy,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 380,
          r: 8 + Math.random() * 9, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
          color: RAINBOW[(Math.random() * RAINBOW.length) | 0], life: 0, max: 1.4 + Math.random() * 0.8,
        });
      }
    }, delay);
    const r = rect || { left: 0, top: 0, width: W, height: H };
    for (let k = 0; k < 6; k++) {
      burst(r.left + r.width * (0.15 + Math.random() * 0.7), r.top + r.height * (0.15 + Math.random() * 0.5), k * 260);
    }
    // 위에서 떨어지는 큰 별
    for (let i = 0; i < 16; i++) {
      setTimeout(() => this.add({
        kind: 'star', x: Math.random() * W, y: -30, vx: (Math.random() - 0.5) * 60, vy: 80 + Math.random() * 120, g: 140,
        r: 16 + Math.random() * 14, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 3, color: '#ffd60a', life: 0, max: 2.6,
      }), i * 90);
    }
  }

  frame(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    const x = this.x;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, this.c.width, this.c.height);
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const alive = [];
    for (const p of this.ps) {
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.grow) p.r += p.grow * dt;
      const k = 1 - p.life / p.max;
      x.globalAlpha = Math.min(1, k * 1.6);
      drawParticle(x, p, k);
      alive.push(p);
    }
    x.globalAlpha = 1;
    this.ps = alive;
    if (alive.length) requestAnimationFrame((tt) => this.frame(tt));
    else {
      this.running = false;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, this.c.width, this.c.height);
    }
  }
}

function drawParticle(x, p, k) {
  x.save();
  x.translate(p.x, p.y);
  x.rotate(p.rot);
  if (p.kind === 'star') {
    x.fillStyle = p.color;
    x.strokeStyle = 'rgba(255,255,255,0.9)';
    x.lineWidth = 2;
    starPath(x, p.r * (0.6 + 0.4 * k));
    x.fill();
    x.stroke();
  } else if (p.kind === 'dot') {
    x.fillStyle = p.color;
    x.beginPath();
    x.arc(0, 0, p.r * 0.5 * k + 1, 0, Math.PI * 2);
    x.fill();
  } else if (p.kind === 'confetti') {
    x.fillStyle = p.color;
    x.fillRect(-p.r * 0.5, -p.r * 0.25, p.r, p.r * 0.5 * Math.abs(Math.cos(p.rot * 2)) + 2);
  } else if (p.kind === 'ring') {
    x.strokeStyle = p.color;
    x.lineWidth = 6 * k + 1;
    x.beginPath();
    x.arc(0, 0, p.r, 0, Math.PI * 2);
    x.stroke();
  }
  x.restore();
}

function starPath(x, r) {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  x.closePath();
}
