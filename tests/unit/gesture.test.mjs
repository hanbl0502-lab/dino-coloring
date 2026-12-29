import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evalIndex, evalPalm, evalGrip, Hysteresis, mapToScreen, handSize } from '../../js/gesture.js';

// 손목(0)을 아래에 두고 손가락이 위로 뻗은 2D 손. curl=true 인 손가락은 끝이 손바닥 쪽으로 돌아온다.
function hand({ thumb = false, index = false, middle = false, ring = false, pinky = false } = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.9, z: 0 }));
  const finger = (base, x, extended) => {
    const ys = extended ? [0.7, 0.6, 0.5, 0.4] : [0.7, 0.62, 0.68, 0.74];
    for (let k = 0; k < 4; k++) lm[base + k] = { x, y: ys[k], z: 0 };
  };
  finger(1, 0.38, thumb);
  finger(5, 0.45, index);
  finger(9, 0.5, middle);
  finger(13, 0.55, ring);
  finger(17, 0.6, pinky);
  return lm;
}

test('검지만 펴면 검지 모드가 켜지고 칠하는 점은 검지 끝이다', () => {
  const lm = hand({ index: true });
  const r = evalIndex(lm);
  assert.equal(r.active, true);
  assert.deepEqual(r.point, { x: lm[8].x, y: lm[8].y });
});

test('주먹이면 검지·손바닥 모드 모두 꺼진다', () => {
  const lm = hand();
  assert.equal(evalIndex(lm).active, false);
  assert.equal(evalPalm(lm).active, false);
});

test('손가락 넷을 다 펴면 손바닥 모드가 켜진다', () => {
  assert.equal(evalPalm(hand({ index: true, middle: true, ring: true, pinky: true })).active, true);
});

test('펜 쥐기: 엄지·검지가 떨어져 있으면 꺼진다', () => {
  const lm = hand({ index: true, middle: true, ring: true, pinky: true });
  lm[4] = { x: 0.1, y: 0.3, z: 0 };
  assert.equal(evalGrip(lm).metrics.thumbOk, false);
  assert.equal(evalGrip(lm).active, false);
});

test('handSize 는 손목–중지뿌리 거리이고 aspect 를 x 에 곱한다', () => {
  const lm = hand();
  lm[9] = { x: 0.6, y: 0.9, z: 0 };
  assert.ok(Math.abs(handSize(lm, 2) - 0.2) < 1e-9);
});

test('Hysteresis: N 프레임 연속일 때만 상태가 바뀐다', () => {
  const h = new Hysteresis(3, 2);
  assert.equal(h.update(true), false);
  assert.equal(h.update(true), false);
  assert.equal(h.update(true), true);
  assert.equal(h.update(false), true);
  assert.equal(h.update(true), true, '한 번 흔들린 뒤 원래 상태가 오면 카운트가 초기화된다');
  assert.equal(h.update(false), true);
  assert.equal(h.update(false), false);
});

const near = (a, b) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;

test('mapToScreen: 좌우 거울 + 가장자리 margin 을 잘라 화면 전체로 늘린다', () => {
  assert.ok(near(mapToScreen(0.85, 0.15, 0.15, 1000, 800), { x: 0, y: 0 }));
  assert.ok(near(mapToScreen(0.15, 0.85, 0.15, 1000, 800), { x: 1000, y: 800 }));
  assert.ok(near(mapToScreen(1.2, -1, 0.15, 1000, 800), { x: 0, y: 0 }), '범위 밖은 화면 끝에 붙는다');
});
