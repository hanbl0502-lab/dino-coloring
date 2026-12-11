// 박수 알아듣기 (별을 잡아라)
// - MicClap: 마이크 소리에서 "짝!" 같은 짧고 큰 소리를 찾는다. 위치는 모른다.
// - CamClap: MediaPipe 로 두 손을 보고, 벌어져 있던 손이 맞붙으면 박수. 위치(두 손 가운데)도 안다.
// 소리와 영상은 모두 브라우저 안에서만 처리한다(기기 밖으로 나가지 않는다).

import { getTwoHandLandmarker, getDelegate } from './hand.js';
import { mapToScreen, evalPalm, GESTURE_CONFIG } from './gesture.js';

export const CLAP_CONFIG = {
  mic: {
    // 민감도 0 → 1 에 따라 이 사이에서 "큰 소리" 기준(최대 진폭)을 고른다
    loudLow: 0.5,     // 민감도 0: 아주 큰 박수만
    loudHigh: 0.06,   // 민감도 1: 작은 박수도
    overBg: 3.5,      // 평소 소리(배경)보다 이만큼 커야 한다
    cooldownMs: 380,
  },
  cam: {
    openRatio: 1.7,   // 두 손 가운데 거리 / 손 크기 가 이보다 크면 "벌린 손"
    closeRatio: 1.05, // 이보다 작아지면 "맞붙음" = 박수
    lostRatio: 1.6,   // 맞붙는 순간 손 하나를 놓치는 경우: 놓치기 직전 거리가 이보다 작았으면 박수
    armMs: 1200,      // 손을 벌린 뒤 이 시간 안에 맞붙어야 박수
    cooldownMs: 450,
  },
  grab: {
    openMin: 3,        // 손가락이 이만큼(4개 중) 펴져 있으면 "편 손"
    foldRatio: 0.95,   // 손가락 끝까지 거리 / 가운데 마디까지 거리 가 이보다 작으면 접힌 손가락
    fistMin: 3,        // 접힌 손가락이 이만큼이면 "쥔 손"
    windowMs: 900,     // 편 손을 본 뒤 이 시간 안에 쥐어야 "잡기"
    cooldownMs: 600,
    clapRatio: 2.2,    // 두 손이 이보다 가까우면(박수 치는 중) 잡기로 보지 않는다
  },
};

export class MicClap {
  constructor({ onClap, getSensitivity, isMuted, onStatus }) {
    this.o = { onClap, getSensitivity, isMuted, onStatus };
    this.stream = null;
    this.ctx = null;
    this.running = false;
    this.bg = 0.02;
    this.last = 0;
    this.level = 0;
    this.loop = this.loop.bind(this);
  }

  async start() {
    if (this.running || this.starting) return;
    this.starting = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('마이크 없음');
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.an = this.ctx.createAnalyser();
      this.an.fftSize = 1024;
      this.buf = new Float32Array(this.an.fftSize);
      src.connect(this.an); // 스피커로는 보내지 않는다
      this.running = true;
      this.o.onStatus?.('마이크 박수 듣는 중');
      this.raf = requestAnimationFrame(this.loop);
    } catch (e) {
      this.stop();
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      this.o.onStatus?.(denied ? '마이크 권한이 없어요. 사이트 설정에서 마이크를 허용해 주세요.' : `마이크를 쓸 수 없어요 (${e?.name || e?.message || e})`);
    } finally {
      this.starting = false;
    }
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null;
    try { this.ctx?.close(); } catch { /* 무시 */ }
    this.ctx = null;
  }

  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden) return;
    this.an.getFloatTimeDomainData(this.buf);
    let peak = 0;
    for (let i = 0; i < this.buf.length; i++) {
      const a = Math.abs(this.buf[i]);
      if (a > peak) peak = a;
    }
    this.level = peak;
    const c = CLAP_CONFIG.mic;
    const sens = Math.min(1, Math.max(0, this.o.getSensitivity()));
    const loud = c.loudLow + (c.loudHigh - c.loudLow) * sens;
    const now = performance.now();
    const muted = this.o.isMuted?.();
    if (!muted && peak > loud && peak > this.bg * c.overBg && now - this.last > c.cooldownMs) {
      this.last = now;
      this.o.onClap(peak);
    }
    // 배경 소리는 천천히 따라간다 (박수 한 번에 확 올라가지 않게 위로는 더 느리게)
    const k = peak > this.bg ? 0.02 : 0.08;
    this.bg += (peak - this.bg) * k;
    this.bg = Math.max(0.005, this.bg);
  }
}

export class CamClap {
  constructor({ video, getSettings, onClap, onGrab, onHands, onPoints, onStatus }) {
    this.o = { video, getSettings, onClap, onGrab, onHands, onPoints, onStatus };
    this.grabState = {}; // 손별(왼/오) { openAt, last }
    this.stream = null;
    this.running = false;
    this.lastRun = 0;
    this.lastVideoTime = -1;
    this.armedAt = 0;
    this.lastClap = 0;
    this.lastTwo = null;   // 마지막으로 두 손이 다 보였을 때 { ratio, mid, t }
    this.ratio = null;
    this.hands = 0;
    this.loop = this.loop.bind(this);
  }

  async start() {
    if (this.running || this.starting) return;
    this.starting = true;
    try {
      this.o.onStatus?.('카메라 준비 중…');
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('getUserMedia 없음');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      const v = this.o.video;
      v.srcObject = this.stream;
      this.updateView();
      await v.play().catch(() => {});
      this.o.onStatus?.('손 인식 모델 불러오는 중…');
      this.landmarker = await getTwoHandLandmarker();
      if (!this.stream) return;
      this.running = true;
      this.updateView();
      this.o.onStatus?.(`카메라 박수 보는 중 (${getDelegate()})`);
      this.raf = requestAnimationFrame(this.loop);
    } catch (e) {
      this.stop();
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      this.o.onStatus?.(denied ? '카메라 권한이 없어요. 사이트 설정에서 카메라를 허용해 주세요.' : `카메라를 쓸 수 없어요 (${e?.name || e?.message || e})`);
    } finally {
      this.starting = false;
    }
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null;
    const v = this.o.video;
    v.pause();
    v.srcObject = null;
    v.hidden = true;
    this.o.onHands?.([]);
    this.o.onPoints?.([]);
  }

  updateView() {
    const v = this.o.video;
    v.hidden = !this.stream;
    v.style.opacity = this.o.getSettings().cameraPreview ? '' : '0';
  }

  loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden) return;
    if (now - this.lastRun < 1000 / 30 - 2) return;
    const v = this.o.video;
    if (v.readyState < 2 || v.currentTime === this.lastVideoTime) return;
    this.lastRun = now;
    this.lastVideoTime = v.currentTime;
    let result;
    try {
      result = this.landmarker.detectForVideo(v, now);
    } catch {
      if (!this.gpuFailed && getDelegate() === 'GPU') {
        this.gpuFailed = true;
        this.running = false;
        getTwoHandLandmarker(true).then((lm) => {
          this.landmarker = lm;
          if (!this.stream) return;
          this.running = true;
          this.raf = requestAnimationFrame(this.loop);
        }).catch(() => this.stop());
      }
      return;
    }
    this.process(result?.landmarks || [], now, result?.worldLandmarks || [], result?.handedness || result?.handednesses || []);
  }

  process(hands, now, worlds = [], handed = []) {
    const s = this.o.getSettings();
    const v = this.o.video;
    const aspect = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 4 / 3;
    const W = window.innerWidth, H = window.innerHeight;
    const c = CLAP_CONFIG.cam;
    const info = hands.map((lm) => {
      const ids = [0, 5, 9, 13, 17];
      const cx = ids.reduce((a, i) => a + lm[i].x, 0) / ids.length;
      const cy = ids.reduce((a, i) => a + lm[i].y, 0) / ids.length;
      const size = Math.hypot((lm[9].x - lm[0].x) * aspect, lm[9].y - lm[0].y) || 0.1;
      return { cx, cy, size, screen: mapToScreen(cx, cy, s.camMargin, W, H) };
    });
    // 손 마디 21개 전부의 화면 위치 (비눗방울: 손 어디든 닿으면 터진다)
    if (this.o.onPoints) this.o.onPoints(hands.map((lm) => lm.map((q) => mapToScreen(q.x, q.y, s.camMargin, W, H))));

    // 손마다 편 손 / 쥔 손 판정 (잡기)
    const g = CLAP_CONFIG.grab;
    const twoClose = info.length >= 2 && Math.hypot((info[0].cx - info[1].cx) * aspect, info[0].cy - info[1].cy) / ((info[0].size + info[1].size) / 2) < g.clapRatio;
    info.forEach((h, i) => {
      const ev = evalPalm(hands[i], aspect, GESTURE_CONFIG.palm, worlds[i]);
      const r = [ev.metrics.idx, ev.metrics.mid, ev.metrics.ring, ev.metrics.pinky];
      h.open = ev.metrics.extended >= g.openMin;
      h.fist = r.filter((v) => v < g.foldRatio).length >= g.fistMin;
      const key = handed[i]?.[0]?.categoryName || String(i);
      const st = this.grabState[key] || (this.grabState[key] = { openAt: 0, last: 0 });
      if (h.open) st.openAt = now;
      else if (h.fist && !twoClose && st.openAt && now - st.openAt < g.windowMs && now - st.last > g.cooldownMs) {
        st.last = now;
        st.openAt = 0; // 다시 펴야 다음 잡기
        this.o.onGrab?.(h.screen.x, h.screen.y);
      }
    });
    this.o.onHands?.(info.map((h) => ({ ...h.screen, fist: h.fist && !h.open })));
    this.hands = info.length;

    let clapAt = null;
    if (info.length >= 2) {
      const [a, b] = info;
      const ratio = Math.hypot((a.cx - b.cx) * aspect, a.cy - b.cy) / ((a.size + b.size) / 2);
      this.ratio = ratio;
      const mid = { x: (a.screen.x + b.screen.x) / 2, y: (a.screen.y + b.screen.y) / 2 };
      if (ratio > c.openRatio) this.armedAt = now;
      else if (ratio < c.closeRatio && now - this.armedAt < c.armMs) clapAt = mid;
      this.lastTwo = { ratio, mid, t: now };
    } else if (this.lastTwo && now - this.lastTwo.t < 200 && this.lastTwo.ratio < c.lostRatio && now - this.armedAt < c.armMs) {
      // 손이 맞붙으면 인식기가 한 손을 놓치는 경우가 많다: 다가오던 중에 놓쳤으면 박수로 본다
      clapAt = info.length === 1 ? info[0].screen : this.lastTwo.mid;
      this.ratio = null;
    } else {
      this.ratio = null;
    }
    if (clapAt && now - this.lastClap > c.cooldownMs) {
      this.lastClap = now;
      this.armedAt = 0;       // 다시 벌려야 다음 박수
      this.lastTwo = null;
      this.o.onClap?.(clapAt.x, clapAt.y);
    }
  }
}
