// MediaPipe HandLandmarker 로 공중에서 칠하기.
// - 전면 카메라, 좌우 미러링, 프레임 가운데 영역을 화면 전체로 매핑
// - One Euro Filter 로 떨림 보정, 히스테리시스로 시작/종료 판정
// - 최대 약 30fps, 같은 영상 프레임이면 건너뛴다
// - 모든 처리는 브라우저 안에서만 한다(영상은 기기 밖으로 나가지 않는다)

import { MP_BASE, MP_WASM, HAND_MODEL_URL } from './config.js';
import { OneEuroFilter } from './oneEuro.js';
import { GESTURE_CONFIG, evalIndex, evalPalm, evalGrip, Hysteresis, mapToScreen } from './gesture.js';

const MIN_INTERVAL_MS = 1000 / 30;
const HIDE_CURSOR_MS = 400;
const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

const landmarkerPromises = {};  // 손 개수(numHands)별로 하나씩
let delegateUsed = '';
let landmarkerPromise = null;   // 색칠용(손 1개) — 아래 getLandmarker 가 쓴다

async function createLandmarker(delegate, numHands = 1) {
  const { FilesetResolver, HandLandmarker } = await import(`${MP_BASE}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(MP_WASM);
  const lm = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numHands,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  delegateUsed = delegate;
  return lm;
}

// 별 잡기(두 손 박수)용: 손 2개짜리 랜드마커. GPU 먼저, 실패하면 CPU
export function getTwoHandLandmarker(forceCPU = false) {
  if (!landmarkerPromises[2] || forceCPU) {
    const p = (forceCPU ? Promise.reject(new Error('cpu')) : createLandmarker('GPU', 2)).catch(() => createLandmarker('CPU', 2));
    landmarkerPromises[2] = p;
    p.catch(() => { if (landmarkerPromises[2] === p) landmarkerPromises[2] = null; });
  }
  return landmarkerPromises[2];
}
export const getDelegate = () => delegateUsed;

// GPU 먼저, 실패하면 CPU
function getLandmarker(forceCPU = false) {
  if (!landmarkerPromise || forceCPU) {
    landmarkerPromise = (forceCPU ? Promise.reject(new Error('cpu')) : createLandmarker('GPU'))
      .catch(() => createLandmarker('CPU'));
    landmarkerPromise.catch(() => { landmarkerPromise = null; });
  }
  return landmarkerPromise;
}

export class HandTracker {
  constructor(opts) {
    this.o = opts; // { video, cursor, debugCanvas, debugText, getSettings, isBlocked, onStart, onMove, onEnd, onButton, onStatus }
    this.stream = null;
    this.landmarker = null;
    this.running = false;
    this.raf = 0;
    this.lastRun = 0;
    this.lastVideoTime = -1;
    this.fx = new OneEuroFilter(GESTURE_CONFIG.filter.minCutoff, GESTURE_CONFIG.filter.beta, GESTURE_CONFIG.filter.dCutoff);
    this.fy = new OneEuroFilter(GESTURE_CONFIG.filter.minCutoff, GESTURE_CONFIG.filter.beta, GESTURE_CONFIG.filter.dCutoff);
    this.hyst = new Hysteresis(GESTURE_CONFIG.hysteresis.onFrames, GESTURE_CONFIG.hysteresis.offFrames);
    this.drawing = false;     // 히스테리시스를 거친 "칠하는 중" 상태
    this.mode = null;         // 'paint' | 'button' (칠하기 시작 순간 커서가 버튼 위였으면 버튼 누르기)
    this.lastSeen = 0;
    this.fpsCount = 0;
    this.fpsT = performance.now();
    this.fps = 0;
    this.status = '';
    this.gpuFailed = false;
    this.loop = this.loop.bind(this);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseStroke();
    });
  }

  setStatus(s) { this.status = s; this.o.onStatus?.(s); }

  async enable() {
    if (this.running || this.starting) return;
    this.starting = true;
    try {
      this.setStatus('카메라 준비 중…');
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('getUserMedia 없음');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      const v = this.o.video;
      v.srcObject = this.stream;
      v.hidden = false;
      await v.play().catch(() => {});
      this.setStatus('손 인식 모델 불러오는 중…');
      this.landmarker = await getLandmarker();
      if (!this.stream) return; // 그 사이 꺼짐
      this.running = true;
      this.updateView();
      this.setStatus(`손 인식 켜짐 (${delegateUsed})`);
      this.raf = requestAnimationFrame(this.loop);
    } catch (e) {
      this.disable();
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      this.setStatus(denied ? '카메라 권한이 없어요. 브라우저 사이트 설정에서 카메라를 허용해 주세요.' : `카메라를 쓸 수 없어요 (${e?.name || e?.message || e})`);
    } finally {
      this.starting = false;
    }
  }

  disable() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.releaseStroke();
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null;
    const v = this.o.video;
    v.pause();
    v.srcObject = null;
    v.hidden = true;
    this.o.cursor.hidden = true;
    this.clearDebug();
    if (!this.status.startsWith('카메라')) this.setStatus('');
  }

  // 미리보기·디버그 표시 갱신
  updateView() {
    const s = this.o.getSettings();
    this.o.video.hidden = !this.running;
    this.o.video.style.opacity = s.cameraPreview ? '' : '0';
    this.o.debugCanvas.hidden = !(this.running && s.debug);
    this.o.debugText.hidden = !(this.running && s.debug);
    if (!s.debug) this.clearDebug();
  }

  releaseStroke() {
    if (this.drawing && this.mode === 'paint') this.o.onEnd();
    this.drawing = false;
    this.mode = null;
    this.hyst.reset();
    this.o.cursor.classList.remove('drawing');
  }

  loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden) return;
    if (now - this.lastRun < MIN_INTERVAL_MS - 2) return;     // 최대 약 30fps
    const v = this.o.video;
    if (v.readyState < 2 || v.currentTime === this.lastVideoTime) return; // 같은 프레임은 건너뛰기
    this.lastRun = now;
    this.lastVideoTime = v.currentTime;
    let result;
    try {
      result = this.landmarker.detectForVideo(v, now);
    } catch (e) {
      // GPU 실행 중 실패하면 CPU 로 한 번 바꿔 본다
      if (!this.gpuFailed && delegateUsed === 'GPU') {
        this.gpuFailed = true;
        this.running = false;
        cancelAnimationFrame(this.raf);
        this.setStatus('GPU 실패, CPU 로 바꾸는 중…');
        getLandmarker(true).then((lm) => {
          this.landmarker = lm;
          if (!this.stream) return;
          this.running = true;
          this.setStatus(`손 인식 켜짐 (${delegateUsed})`);
          this.raf = requestAnimationFrame(this.loop);
        }).catch(() => this.disable());
      }
      return;
    }
    this.fpsCount++;
    if (now - this.fpsT >= 1000) {
      this.fps = (this.fpsCount * 1000) / (now - this.fpsT);
      this.fpsCount = 0;
      this.fpsT = now;
    }
    this.process(result, now);
  }

  process(result, now) {
    const s = this.o.getSettings();
    const cursor = this.o.cursor;
    const v = this.o.video;
    const aspect = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 4 / 3;
    const lm = result?.landmarks?.[0];
    const world = result?.worldLandmarks?.[0]; // 3D(미터) — 손 각도에 덜 민감한 거리 계산용
    this.lastWorld = !!world;
    const W = window.innerWidth, H = window.innerHeight;

    if (this.o.isBlocked()) {
      this.releaseStroke();
      cursor.hidden = true;
      this.drawDebug(null, null, s, aspect);
      return;
    }

    let candidate = false;
    let evalRes = null;
    let frameKind = null;          // 이번 프레임에 칠하기 자세로 판정된 종류 (palm | grip | index)
    let evals = null;
    if (lm) {
      this.lastSeen = now;
      evals = this.evaluate(lm, aspect, s, world);
      frameKind = ['grip', 'palm', 'index'].find((k) => evals[k] && evals[k].active) || null;
      candidate = !!frameKind;

      // 자세 종류가 바뀌었는가(손바닥 ↔ 펜 쥐기). 칠하는 점의 위치가 달라서,
      // 칠하는 중이면 지금 획을 끝내고 새 획으로 시작해야 선이 순간이동하지 않는다.
      if (frameKind && this.drawing && this.mode === 'paint' && frameKind !== this.kind) {
        this.switchCount = (this.switchCount || 0) + 1;
      } else {
        this.switchCount = 0;
      }
      if (!this.drawing || this.mode !== 'paint') {
        if (frameKind) this.kind = frameKind;
        else if (!this.kind || !evals[this.kind]) this.kind = Object.keys(evals)[0];
      }
      let switched = false;
      if (this.switchCount >= GESTURE_CONFIG.hysteresis.onFrames) {
        this.o.onEnd();
        this.kind = frameKind;
        this.switchCount = 0;
        switched = true;
      }
      evalRes = evals[this.kind];
      // 칠하는 점의 기준이 바뀌면 필터를 비운다(이전 점 쪽으로 끌려가지 않게)
      if (this.srcKind !== this.kind) { this.fx.reset(); this.fy.reset(); this.srcKind = this.kind; }
      // 칠하는 중인데 이번 프레임 판정이 흔들렸으면(자세가 안 맞음) 위치를 멈춰 둔다.
      // 그 프레임의 펜 끝 추정은 엉뚱할 수 있어서, 필터에 넣으면 선이 출렁인다.
      const holding = this.drawing && this.mode === 'paint' && !switched && frameKind !== this.kind && this.pos;
      if (!holding) {
        const raw = mapToScreen(evalRes.point.x, evalRes.point.y, s.camMargin, W, H);
        const t = now / 1000;
        this.pos = { x: this.fx.filter(raw.x, t), y: this.fy.filter(raw.y, t) };
      }
      if (switched) this.o.onStart(this.pos.x, this.pos.y, this.kind);
    } else {
      this.fx.reset();
      this.fy.reset();
    }

    const was = this.drawing;
    const is = this.hyst.update(candidate);

    if (lm || now - this.lastSeen < HIDE_CURSOR_MS) {
      if (this.pos) {
        cursor.hidden = false;
        cursor.style.transform = `translate(${this.pos.x}px, ${this.pos.y}px)`;
      }
    } else {
      cursor.hidden = true;
    }

    if (!was && is && this.pos) {
      // 칠하기 시작: 커서가 팔레트/도구 버튼 위라면 버튼을 누른다
      const el = document.elementFromPoint(this.pos.x, this.pos.y);
      const btn = el && el.closest && el.closest('#palette button, #tools button');
      if (btn) {
        this.mode = 'button';
        this.o.onButton(btn, this.pos.x, this.pos.y);
      } else {
        this.mode = 'paint';
        this.o.onStart(this.pos.x, this.pos.y, this.kind);
      }
    } else if (was && is && this.mode === 'paint' && this.pos && lm) {
      if (frameKind === this.kind) {
        // 자세 유지: 그대로 선을 잇는다. 잠깐 흔들렸던 프레임이 있었다면
        // 마지막으로 제대로 판정된 점에서 지금 점까지 바로 이어진다(끊김 없음).
        this.o.onMove(this.pos.x, this.pos.y, this.kind);
      }
      // 판정이 잠깐 흔들린 프레임은 그리지 않는다. 그때의 칠하는 점 추정은 엉뚱할 수 있고,
      // 정말 손을 푼 것이면(히스테리시스 종료) 꼬리가 생기기 때문이다.
    } else if (was && !is) {
      if (this.mode === 'paint') this.o.onEnd();
      this.mode = null;
    }
    this.drawing = is;
    cursor.classList.toggle('drawing', is && this.mode === 'paint');

    this.drawDebug(lm, evalRes, s, aspect, candidate, evals);
  }

  // 설정한 방법에 따라 자세를 판정한다. auto 는 손바닥과 펜 쥐기를 둘 다 본다.
  evaluate(lm, aspect, s, world) {
    const grip = () => evalGrip(lm, aspect, { ...GESTURE_CONFIG.grip, thumbIndexMax: s.gripThumbIndex, middleMax: s.gripMiddle }, world);
    const palm = () => evalPalm(lm, aspect, GESTURE_CONFIG.palm, world);
    switch (s.cameraTrigger) {
      case 'grip': return { grip: grip() };
      case 'palm': return { palm: palm() };
      case 'index': return { index: evalIndex(lm, aspect, GESTURE_CONFIG.index, world) };
      default: return { palm: palm(), grip: grip() }; // auto
    }
  }

  clearDebug() {
    const c = this.o.debugCanvas;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
  }

  drawDebug(lm, ev, s, aspect, candidate, evals) {
    if (!s.debug) return;
    const c = this.o.debugCanvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth, H = window.innerHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (lm) {
      const pts = lm.map((p) => mapToScreen(p.x, p.y, s.camMargin, W, H));
      x.strokeStyle = 'rgba(0,255,120,0.8)';
      x.lineWidth = 3;
      x.beginPath();
      for (const [a, b] of CONNECTIONS) { x.moveTo(pts[a].x, pts[a].y); x.lineTo(pts[b].x, pts[b].y); }
      x.stroke();
      pts.forEach((p, i) => {
        x.fillStyle = [4, 8, 12].includes(i) ? '#ff3b30' : '#ffffff';
        x.beginPath();
        x.arc(p.x, p.y, [4, 8, 12].includes(i) ? 7 : 5, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = '#000';
        x.font = '10px monospace';
        x.fillText(String(i), p.x + 7, p.y - 6);
      });
      if (ev) {
        const tp = mapToScreen(ev.point.x, ev.point.y, s.camMargin, W, H);
        x.strokeStyle = '#ff00ff';
        x.lineWidth = 3;
        x.beginPath();
        x.moveTo(tp.x - 12, tp.y); x.lineTo(tp.x + 12, tp.y);
        x.moveTo(tp.x, tp.y - 12); x.lineTo(tp.x, tp.y + 12);
        x.stroke();
      }
    }
    const m = ev?.metrics || {};
    const f = (n) => (typeof n === 'number' ? n.toFixed(2) : '-');
    const lines = [
      `FPS ${this.fps.toFixed(1)}  delegate ${delegateUsed || '-'}  hand ${lm ? 'yes' : 'no'}`,
      `trigger ${s.cameraTrigger}  자세 ${this.kind || '-'}  candidate ${candidate ? 'ON' : 'off'}  state ${this.drawing ? 'DRAW' : 'idle'}${this.mode ? ' (' + this.mode + ')' : ''}  hyst ${this.hyst.count}`,
    ];
    const pm = evals?.palm?.metrics, gm = evals?.grip?.metrics;
    if (s.cameraTrigger === 'palm' || s.cameraTrigger === 'auto') {
      lines.push(`[손바닥] 펴진 손가락 ${pm?.extended ?? '-'}/4 (≥ ${GESTURE_CONFIG.palm.minExtended})   index ${f(pm?.idx)} mid ${f(pm?.mid)} ring ${f(pm?.ring)} pinky ${f(pm?.pinky)} (> ${f(GESTURE_CONFIG.palm.extendRatio)})`);
    }
    if (s.cameraTrigger === 'grip' || s.cameraTrigger === 'auto') {
      const ok = (b) => (b === undefined ? '-' : b ? 'O' : 'X');
      lines.push(`[펜 쥐기] d48 ${f(gm?.d48)} ≤ ${f(s.gripThumbIndex)} ${ok(gm?.thumbOk)}   d12 ${f(gm?.d12)} ≤ ${f(s.gripMiddle)} 또는 중지접힘 ${f(gm?.midCurl)} < ${f(GESTURE_CONFIG.grip.middleCurl)} ${ok(gm?.middleOk)}   주먹아님 reach ${f(gm?.reach)} ≥ ${f(GESTURE_CONFIG.grip.reachMin)} ${ok(gm?.notFist)}`);
    }
    if (s.cameraTrigger === 'index') {
      lines.push(`index ${f(m.idx)} > ${f(GESTURE_CONFIG.index.extendRatio)}   mid ${f(m.mid)} ring ${f(m.ring)} pinky ${f(m.pinky)} (< ${f(GESTURE_CONFIG.index.foldRatio)}, ${m.folded ?? '-'}/3)`);
    }
    lines.push(`3D ${this.lastWorld ? 'yes' : 'no'}  map ${Math.round(s.camMargin * 100)}–${Math.round(100 - s.camMargin * 100)}%  video ${this.o.video.videoWidth}x${this.o.video.videoHeight}`);
    this.o.debugText.textContent = lines.join('\n');
  }
}
