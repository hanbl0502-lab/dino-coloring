// 손 랜드마크(21점)로 "칠하는 중인가?"를 판정한다. DOM 을 쓰지 않는 순수 함수라 따로 테스트할 수 있다.
//
// MediaPipe 손 랜드마크 번호
//  0 손목 | 1~4 엄지(4=끝) | 5~8 검지(5=뿌리, 6=PIP, 8=끝) | 9~12 중지 | 13~16 약지 | 17~20 새끼

// 임계값은 여기서 조절한다. (펜 쥐기 두 값은 부모 설정의 슬라이더가 덮어쓴다)
export const GESTURE_CONFIG = {
  index: {
    extendRatio: 1.15,   // 검지 펴짐: |손목→검지끝| > |손목→검지PIP| × 이 값
    foldRatio: 1.0,      // 나머지 접힘: |손목→손끝| < |손목→PIP| × 이 값
    minFolded: 2,        // 중지·약지·새끼 중 이만큼 접혀 있으면 OK (아기 손은 완벽하지 않다)
  },
  palm: {
    extendRatio: 1.1,    // 손가락 펴짐: |손목→손끝| > |손목→PIP| × 이 값
    minExtended: 3,      // 검지·중지·약지·새끼 중 이만큼 펴져 있으면 "손바닥 펴기" (아기 손은 완벽하지 않다)
  },
  grip: {
    thumbIndexMax: 0.35, // 엄지끝(4)–검지끝(8) 거리 / 손 크기(0–9) 가 이 값 이하
    middleMax: 0.55,     // 중지끝(12)–(엄지·검지 중점) 거리 / 손 크기 가 이 값 이하 (세 손가락 쥐기)
    tipExtend: 0.25,     // 펜 끝 = 엄지·검지 중점 + 손가락 방향 × 손 크기 × 이 값
  },
  hysteresis: {
    onFrames: 3,         // 연속 N 프레임 "칠하기"여야 시작
    offFrames: 5,        // 연속 N 프레임 "아님"이어야 멈춤
  },
  filter: {
    minCutoff: 1.0,      // One Euro Filter (화면 픽셀 단위)
    beta: 0.007,
    dCutoff: 1.0,
  },
};

// aspect: 영상 가로/세로 비율. 정규화 좌표의 x 에 곱해 실제 비율로 거리를 잰다.
const P = (lm, i, aspect) => ({ x: lm[i].x * aspect, y: lm[i].y });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function handSize(lm, aspect = 1) {
  return Math.max(1e-6, dist(P(lm, 0, aspect), P(lm, 9, aspect)));
}

// 검지 모드: 검지만 펴고 나머지는 접었는가. 칠하는 점 = 검지 끝(8)
export function evalIndex(lm, aspect = 1, cfg = GESTURE_CONFIG.index) {
  const w = P(lm, 0, aspect);
  const ratio = (tip, pip) => dist(w, P(lm, tip, aspect)) / Math.max(1e-6, dist(w, P(lm, pip, aspect)));
  const indexRatio = ratio(8, 6);
  const others = [ratio(12, 10), ratio(16, 14), ratio(20, 18)];
  const folded = others.filter((r) => r < cfg.foldRatio).length;
  const active = indexRatio > cfg.extendRatio && folded >= cfg.minFolded;
  return {
    active,
    point: { x: lm[8].x, y: lm[8].y },
    metrics: { idx: indexRatio, mid: others[0], ring: others[1], pinky: others[2], folded },
  };
}

// 손바닥 모드: 손바닥을 펴고 공중에서 휘저으면 칠한다. 칠하는 점 = 손바닥 가운데
export function evalPalm(lm, aspect = 1, cfg = GESTURE_CONFIG.palm) {
  const w = P(lm, 0, aspect);
  const ratio = (tip, pip) => dist(w, P(lm, tip, aspect)) / Math.max(1e-6, dist(w, P(lm, pip, aspect)));
  const r = [ratio(8, 6), ratio(12, 10), ratio(16, 14), ratio(20, 18)];
  const extended = r.filter((v) => v > cfg.extendRatio).length;
  // 손바닥 가운데: 손목과 네 손가락 뿌리의 평균
  const ids = [0, 5, 9, 13, 17];
  const cx = ids.reduce((a, i) => a + lm[i].x, 0) / ids.length;
  const cy = ids.reduce((a, i) => a + lm[i].y, 0) / ids.length;
  return {
    active: extended >= cfg.minExtended,
    point: { x: cx, y: cy },
    metrics: { idx: r[0], mid: r[1], ring: r[2], pinky: r[3], extended },
  };
}

// 펜 쥐기 모드: 엄지·검지·중지 끝이 모여 있는가(tripod grip). 칠하는 점 = 추정 펜 끝
export function evalGrip(lm, aspect = 1, cfg = GESTURE_CONFIG.grip) {
  const hs = handSize(lm, aspect);
  const t4 = P(lm, 4, aspect), t8 = P(lm, 8, aspect), t12 = P(lm, 12, aspect);
  const mid = { x: (t4.x + t8.x) / 2, y: (t4.y + t8.y) / 2 };
  const d48 = dist(t4, t8) / hs;
  const d12 = dist(t12, mid) / hs;
  // 손가락 방향: 검지(6→8)와 엄지(3→4) 방향의 평균
  const p6 = P(lm, 6, aspect), p3 = P(lm, 3, aspect);
  let dx = (t8.x - p6.x) + (t4.x - p3.x);
  let dy = (t8.y - p6.y) + (t4.y - p3.y);
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const tip = { x: mid.x + dx * hs * cfg.tipExtend, y: mid.y + dy * hs * cfg.tipExtend };
  const active = d48 <= cfg.thumbIndexMax && d12 <= cfg.middleMax;
  return {
    active,
    point: { x: tip.x / aspect, y: tip.y },
    metrics: { d48, d12, hs },
  };
}

// N 프레임 연속일 때만 상태를 바꾼다(깜빡임 방지)
export class Hysteresis {
  constructor(onFrames = 3, offFrames = 5) {
    this.onFrames = onFrames;
    this.offFrames = offFrames;
    this.state = false;
    this.count = 0;
  }
  update(candidate) {
    if (candidate === this.state) {
      this.count = 0;
    } else {
      this.count++;
      if (this.count >= (candidate ? this.onFrames : this.offFrames)) {
        this.state = candidate;
        this.count = 0;
      }
    }
    return this.state;
  }
  reset() { this.state = false; this.count = 0; }
}

// 카메라 정규화 좌표 → 화면 좌표 (좌우 미러링 + 가운데 영역 확대)
export function mapToScreen(nx, ny, margin, width, height) {
  const m = Math.min(0.45, Math.max(0, margin));
  const mx = 1 - nx; // 거울
  const u = Math.min(1, Math.max(0, (mx - m) / (1 - 2 * m)));
  const v = Math.min(1, Math.max(0, (ny - m) / (1 - 2 * m)));
  return { x: u * width, y: v * height };
}
