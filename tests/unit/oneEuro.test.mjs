import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OneEuroFilter } from '../../js/oneEuro.js';

test('첫 값은 그대로 통과한다', () => {
  assert.equal(new OneEuroFilter().filter(42, 0), 42);
});

test('정지 상태의 떨림을 줄인다', () => {
  const f = new OneEuroFilter(1.0, 0.007);
  let maxDev = 0;
  for (let i = 0; i < 60; i++) {
    const noisy = 100 + (i % 2 ? 3 : -3);
    const out = f.filter(noisy, i / 30);
    if (i >= 10) maxDev = Math.max(maxDev, Math.abs(out - 100));
  }
  assert.ok(maxDev < 3, `자리 잡은 뒤 떨림 ${maxDev} 이 입력 떨림(3)보다 작아야 한다`);
});

test('reset 뒤에는 다시 첫 값부터 시작한다', () => {
  const f = new OneEuroFilter();
  f.filter(0, 0); f.filter(10, 0.1);
  f.reset();
  assert.equal(f.filter(500, 1), 500);
});
