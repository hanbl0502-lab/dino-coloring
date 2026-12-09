// 펜 / 손가락 입력 (Pointer Events)
// - pointerType 으로 pen / touch / mouse 를 구분한다.
// - 입력 모드: both(펜+손가락) / pen(펜만) / touch(손가락만)
// - 팜 리젝션: 펜이 닿아 있거나 최근 500ms 안에 펜 입력(호버 포함)이 있었으면 touch 무시
// - 멀티터치: 손가락 여러 개가 동시에 칠해지는 것을 허용한다(펜만 모드 제외)

export const PALM_WINDOW_MS = 500;

export class PointerInput {
  /**
   * @param {HTMLElement} el  입력을 받을 요소
   * @param {{down:Function, move:Function, up:Function, cancel:Function}} h
   * @param {() => {inputMode:string}} getSettings
   */
  constructor(el, h, getSettings) {
    this.el = el;
    this.h = h;
    this.getSettings = getSettings;
    this.active = new Map();      // pointerId → pointerType
    this.penDown = false;
    this.lastPen = -Infinity;

    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerup', (e) => this.onUp(e, false));
    el.addEventListener('pointercancel', (e) => this.onUp(e, true));
    el.addEventListener('lostpointercapture', (e) => this.onUp(e, false));
    // 펜 호버(화면에 닿기 직전)도 "펜 입력"으로 본다: 손바닥이 먼저 닿는 경우를 막는다.
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'pen') this.lastPen = performance.now(); }, { passive: true });
    window.addEventListener('pointerover', (e) => { if (e.pointerType === 'pen') this.lastPen = performance.now(); }, { passive: true });
  }

  accepts(e) {
    const mode = this.getSettings().inputMode || 'both';
    const t = e.pointerType;
    if (t === 'pen') return mode !== 'touch';
    if (t === 'touch') {
      if (mode === 'pen') return false;
      if (this.penDown || performance.now() - this.lastPen < PALM_WINDOW_MS) return false;
      return true;
    }
    return true; // mouse: 부모 테스트용으로 항상 허용
  }

  onDown(e) {
    e.preventDefault();
    if (e.pointerType === 'pen') {
      this.penDown = true;
      this.lastPen = performance.now();
      // 펜이 닿는 순간, 진행 중이던 손가락(손바닥) 획을 멈춘다.
      for (const [id, type] of this.active) {
        if (type === 'touch') { this.active.delete(id); this.h.cancel(id); }
      }
    }
    if (!this.accepts(e)) return;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    this.active.set(e.pointerId, e.pointerType);
    this.h.down(e.pointerId, e.clientX, e.clientY, pressureOf(e), e.pointerType);
  }

  onMove(e) {
    if (e.pointerType === 'pen') this.lastPen = performance.now();
    if (!this.active.has(e.pointerId)) return;
    e.preventDefault();
    const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    const evs = list && list.length ? list : [e];
    this.h.move(e.pointerId, evs.map((v) => ({ x: v.clientX, y: v.clientY, p: pressureOf(v, e.pointerType) })), e.pointerType);
  }

  onUp(e, cancelled) {
    if (e.pointerType === 'pen') { this.penDown = false; this.lastPen = performance.now(); }
    if (!this.active.has(e.pointerId)) return;
    this.active.delete(e.pointerId);
    this.h.up(e.pointerId, cancelled);
  }
}

function pressureOf(e, type = e.pointerType) {
  if (type === 'pen') return e.pressure > 0 ? e.pressure : 0.5;
  return 0.5;
}
