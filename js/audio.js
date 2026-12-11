// 효과음(Web Audio 합성, 오디오 파일 없음) + 음성(Web Speech API, ko-KR)

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.soundOn = true;
    this.voiceOn = true;
    this.lastTick = 0;
    this.voice = null;
    if ('speechSynthesis' in window) {
      const pick = () => {
        const vs = speechSynthesis.getVoices();
        this.voice = vs.find((v) => /^ko(-|_|$)/i.test(v.lang)) || null;
      };
      pick();
      speechSynthesis.addEventListener?.('voiceschanged', pick);
    }
  }

  // 사용자 제스처 안에서 호출해야 소리가 난다.
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch { /* 소리 없이 계속 */ }
  }

  ok() { return this.soundOn && this.ctx && this.ctx.state === 'running'; }

  tone({ type = 'sine', f0, f1 = f0, dur = 0.12, gain = 0.2, at = 0, attack = 0.005 }) {
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
    // 마이크 박수 듣기가 우리 소리에 반응하지 않도록, 소리가 나는 동안을 기록
    this.outUntil = Math.max(this.outUntil || 0, performance.now() + (at + dur) * 1000 + 180);
  }

  // 지금 앱이 소리(효과음/음성)를 내고 있나
  isOutputting() {
    if (performance.now() < (this.outUntil || 0)) return true;
    try { return 'speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending); } catch { return false; }
  }

  // 별이 나타날 때 "띠링"
  twinkle() {
    if (!this.ok()) return;
    this.tone({ type: 'sine', f0: 1568, dur: 0.12, gain: 0.06 });
    this.tone({ type: 'sine', f0: 2093, dur: 0.18, gain: 0.05, at: 0.08 });
  }

  // 비눗방울 "퐁" (큰 방울은 낮게, 작은 방울은 높게)
  bubblePop(size = 1) {
    if (!this.ok()) return;
    const f = (700 + Math.random() * 300) / Math.max(0.6, size);
    this.tone({ type: 'sine', f0: f, f1: f * 2.4, dur: 0.07, gain: 0.28 });
    this.tone({ type: 'triangle', f0: f * 3, f1: f * 1.5, dur: 0.05, gain: 0.06, at: 0.02 });
  }

  // 별을 잡았을 때 "띠리링" (모을수록 조금씩 높아진다)
  catchStar(n = 1) {
    if (!this.ok()) return;
    const up = Math.pow(2, Math.min(n - 1, 9) / 24);
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => this.tone({ type: 'triangle', f0: f * up, dur: 0.12, gain: 0.16, at: i * 0.06 }));
    this.tone({ type: 'sine', f0: 2349.3 * up, dur: 0.3, gain: 0.06, at: 0.24 });
  }

  // 색 고를 때 "뽁"
  pop() {
    if (!this.ok()) return;
    this.tone({ f0: 900, f1: 180, dur: 0.09, gain: 0.35 });
    this.tone({ type: 'triangle', f0: 1600, f1: 900, dur: 0.05, gain: 0.08 });
  }

  // 칠할 때 작은 소리 (자주 부르면 알아서 건너뛴다)
  paintTick() {
    if (!this.ok()) return;
    const now = performance.now();
    if (now - this.lastTick < 110) return;
    this.lastTick = now;
    const f = PENTA[(Math.random() * PENTA.length) | 0];
    this.tone({ type: 'sine', f0: f, f1: f * 1.02, dur: 0.09, gain: 0.045 });
  }

  // 톡 채우기 "슝"
  fill() {
    if (!this.ok()) return;
    this.tone({ type: 'sine', f0: 300, f1: 1200, dur: 0.22, gain: 0.18 });
    this.tone({ type: 'triangle', f0: 1200, f1: 1600, dur: 0.1, gain: 0.06, at: 0.15 });
  }

  // 무지개 지우개 "또로롱"
  erase() {
    if (!this.ok()) return;
    const now = performance.now();
    if (now - this.lastTick < 140) return;
    this.lastTick = now;
    const base = PENTA[(Math.random() * 4) | 0] * 2;
    this.tone({ type: 'triangle', f0: base, dur: 0.07, gain: 0.05 });
    this.tone({ type: 'triangle', f0: base * 1.25, dur: 0.07, gain: 0.05, at: 0.05 });
  }

  // 도구 바꿀 때 "딸깍"
  click() {
    if (!this.ok()) return;
    this.tone({ type: 'square', f0: 700, f1: 500, dur: 0.05, gain: 0.05 });
  }

  // 다음 공룡 "뾰옹"
  boing() {
    if (!this.ok()) return;
    this.tone({ type: 'sine', f0: 180, f1: 620, dur: 0.18, gain: 0.25 });
    this.tone({ type: 'sine', f0: 620, f1: 300, dur: 0.2, gain: 0.18, at: 0.17 });
  }

  // 다 했어요! 팡파르
  fanfare() {
    if (!this.ok()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.22, gain: 0.2, at: i * 0.12 }));
    this.tone({ type: 'triangle', f0: 1046.5, dur: 0.7, gain: 0.18, at: 0.5 });
    this.tone({ type: 'sine', f0: 1318.5, dur: 0.7, gain: 0.1, at: 0.5 });
    for (let i = 0; i < 10; i++) {
      this.tone({ type: 'sine', f0: 1800 + Math.random() * 1800, dur: 0.08, gain: 0.04, at: 0.6 + i * 0.09 });
    }
  }

  say(text) {
    if (!this.voiceOn || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      if (this.voice) u.voice = this.voice;
      u.rate = 0.95;
      u.pitch = 1.3;
      u.volume = 1;
      speechSynthesis.speak(u);
    } catch { /* 음성 없이 계속 */ }
  }
}
