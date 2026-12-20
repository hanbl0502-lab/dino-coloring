// 획순 쓰기 안내 (한글): 그림판 맨 위 캔버스에 그린다.
// - 글자가 나오면 펜이 1획부터 차례로 쓰는 모습을 한 번 보여 준다.
// - 그다음에는 지금 써야 할 획에만 시작점(번호 동그라미)과 움직이는 점선 화살표를 보여 준다.
// - 아직 차례가 아닌 획은 연한 회색 번호만, 다 쓴 획은 아무것도 안 그린다.

import { VIEW_W, VIEW_H } from './dinos.js';

const DEMO_MS = 750;      // 쓰는 모습: 한 획에 걸리는 시간
const DEMO_GAP = 180;     // 획 사이 쉬는 시간
const COL = '#ff8a00';

export class StrokeGuide {
  constructor(canvas, { lite = false } = {}) {
    this.c = canvas;
    this.x = canvas.getContext('2d');
    this.lite = lite;
    this.dino = null;
    this.order = null;
    this.demo = null;     // { start }
    this.pulseUntil = 0;
    this.raf = 0;
    this.lastDraw = 0;
    new ResizeObserver(() => { this.resize(); this.draw(performance.now()); }).observe(canvas);
  }

  resize() {
    const r = this.c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, this.lite ? 1 : 2);
    this.c.width = Math.max(1, Math.round(r.width * dpr));
    this.c.height = Math.max(1, Math.round(r.height * dpr));
  }

  // 그림이 바뀌거나 획이 넘어갈 때
  update(dino, order) {
    const newPic = dino !== this.dino;
    this.dino = dino;
    this.order = order;
    if (order && newPic && order.cur === 0) this.playDemo();
    this.kick();
  }

  playDemo() {
    if (!this.order) return;
    this.demo = { start: performance.now() };
    this.kick();
  }

  // 차례가 아닌 획을 눌렀을 때: 지금 획 시작점을 크게 깜빡인다
  pulse() {
    this.pulseUntil = performance.now() + 900;
    this.kick();
  }

  kick() {
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  loop(t) {
    this.raf = 0;
    // 가벼운 모드: 쓰는 모습·깜빡임이 없을 때는 점선을 움직이지 않는다(한 번만 그림)
    const moving = this.demo || t < this.pulseUntil || (!this.lite && this.order && this.order.cur < this.order.total);
    if (!this.lite || !moving || this.demo || t - this.lastDraw > 90) { this.draw(t); this.lastDraw = t; }
    if (moving) this.raf = requestAnimationFrame((tt) => this.loop(tt));
  }

  draw(t) {
    const x = this.x;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, this.c.width, this.c.height);
    const o = this.order;
    if (!o || !this.dino) return;
    x.setTransform(this.c.width / VIEW_W, 0, 0, this.c.height / VIEW_H, 0, 0);
    x.lineCap = 'round';
    x.lineJoin = 'round';
    const parts = this.dino.parts;

    // 쓰는 모습 보여 주기
    if (this.demo) {
      const el = t - this.demo.start;
      const per = DEMO_MS + DEMO_GAP;
      const k = Math.floor(el / per);
      if (k >= parts.length) {
        this.demo = null;
      } else {
        for (let i = 0; i <= k; i++) {
          const f = i < k ? 1 : Math.min(1, (el - k * per) / DEMO_MS);
          const g = parts[i].guide;
          if (!g) continue;
          const pts = partial(g, f);
          x.strokeStyle = 'rgba(255, 138, 0, 0.55)';
          x.lineWidth = 46;
          polyline(x, pts);
          if (i === k) {
            const tip = pts[pts.length - 1];
            pencil(x, tip[0], tip[1]);
          }
          badge(x, startOf(parts, i), i + 1, i === k ? COL : '#b9b4c8', 26);
        }
        return;
      }
    }

    for (let i = o.cur + 1; i < parts.length; i++) {
      const g = parts[i].guide;
      if (g) badge(x, startOf(parts, i), i + 1, '#c9c4d6', 20);
    }
    if (o.cur >= parts.length) return;
    const g = parts[o.cur].guide;
    if (!g) return;
    // 움직이는 점선 + 끝 화살표
    x.strokeStyle = COL;
    x.lineWidth = 9;
    x.setLineDash([2, 22]);
    x.lineDashOffset = this.lite ? 0 : -((t / 25) % 24);
    polyline(x, g);
    x.setLineDash([]);
    arrowHead(x, g);
    const pulse = t < this.pulseUntil ? 1 + 0.25 * Math.sin(((this.pulseUntil - t) / 900) * Math.PI * 6) : 1;
    badge(x, startOf(parts, o.cur), o.cur + 1, '#34c759', 30 * pulse);
  }
}

// 번호 자리: 앞 획과 시작점이 같으면(ㄹ의 2·3획) 쓰는 방향으로 조금 옮겨서 겹치지 않게
function startOf(parts, i) {
  const g = parts[i].guide;
  const [sx, sy] = g[0];
  const clash = parts.slice(0, i).some((p) => p.guide && Math.hypot(p.guide[0][0] - sx, p.guide[0][1] - sy) < 40);
  if (!clash) return g[0];
  const [nx, ny] = g[1];
  const L = Math.hypot(nx - sx, ny - sy) || 1;
  return [sx + ((nx - sx) / L) * 62, sy + ((ny - sy) / L) * 62];
}

function polyline(x, pts) {
  x.beginPath();
  x.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
  x.stroke();
}

// 중심선의 앞부분 f(0~1)만
export function partial(pts, f) {
  const lens = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(l);
    total += l;
  }
  let left = total * f;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const l = lens[i - 1];
    if (left >= l) { out.push(pts[i]); left -= l; continue; }
    const k = l ? left / l : 0;
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]);
    break;
  }
  if (out.length === 1) out.push(pts[0]);
  return out;
}

function arrowHead(x, pts) {
  const [ax, ay] = pts[pts.length - 2], [bx, by] = pts[pts.length - 1];
  const a = Math.atan2(by - ay, bx - ax), s = 30;
  x.fillStyle = COL;
  x.beginPath();
  x.moveTo(bx + Math.cos(a) * s * 0.6, by + Math.sin(a) * s * 0.6);
  x.lineTo(bx + Math.cos(a + 2.5) * s, by + Math.sin(a + 2.5) * s);
  x.lineTo(bx + Math.cos(a - 2.5) * s, by + Math.sin(a - 2.5) * s);
  x.closePath();
  x.fill();
}

// 번호 동그라미
function badge(x, [cx, cy], n, color, rad) {
  x.fillStyle = color;
  x.strokeStyle = '#fff';
  x.lineWidth = 5;
  x.beginPath();
  x.arc(cx, cy, rad, 0, Math.PI * 2);
  x.fill();
  x.stroke();
  x.fillStyle = '#fff';
  x.font = `800 ${Math.round(rad * 1.25)}px system-ui, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(String(n), cx, cy + rad * 0.06);
}

// 쓰는 모습의 연필 끝
function pencil(x, px, py) {
  x.fillStyle = '#2b2540';
  x.beginPath();
  x.arc(px, py, 14, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#ffd60a';
  x.beginPath();
  x.arc(px, py, 8, 0, Math.PI * 2);
  x.fill();
}
