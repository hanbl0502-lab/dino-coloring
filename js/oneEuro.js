// One Euro Filter (Casiez et al., 2012): 느릴 때는 떨림을 강하게 줄이고, 빠를 때는 지연을 줄인다.

class LowPass {
  constructor() { this.y = null; }
  filter(x, a) {
    this.y = this.y === null ? x : a * x + (1 - a) * this.y;
    return this.y;
  }
  reset() { this.y = null; }
}

const alpha = (cutoff, dt) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

export class OneEuroFilter {
  /**
   * @param {number} minCutoff  정지 상태 차단 주파수(Hz) — 낮을수록 떨림 감소, 지연 증가
   * @param {number} beta       속도 계수 — 클수록 빠른 움직임에서 지연 감소
   * @param {number} dCutoff    속도 추정용 차단 주파수(Hz)
   */
  constructor(minCutoff = 1.0, beta = 0.007, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.x = new LowPass();
    this.dx = new LowPass();
    this.lastT = null;
    this.lastRaw = null;
  }

  filter(value, tSec) {
    if (this.lastT === null) {
      this.lastT = tSec;
      this.lastRaw = value;
      this.dx.filter(0, 1);
      return this.x.filter(value, 1);
    }
    const dt = Math.max(1e-3, tSec - this.lastT);
    this.lastT = tSec;
    const d = (value - this.lastRaw) / dt;
    this.lastRaw = value;
    const ed = this.dx.filter(d, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(ed);
    return this.x.filter(value, alpha(cutoff, dt));
  }

  reset() {
    this.x.reset();
    this.dx.reset();
    this.lastT = null;
    this.lastRaw = null;
  }
}
