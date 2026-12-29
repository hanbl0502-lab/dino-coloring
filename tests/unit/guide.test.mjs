import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partial } from '../../js/guide.js';

const L = [[0, 0], [100, 0], [100, 100]];

test('partial(0) 은 시작점 하나(2개로 복제), partial(1) 은 전체', () => {
  assert.deepEqual(partial(L, 0), [[0, 0], [0, 0]]);
  assert.deepEqual(partial(L, 1), L);
});

test('partial 은 길이 비율대로 자른다', () => {
  assert.deepEqual(partial(L, 0.25), [[0, 0], [50, 0]]);
  assert.deepEqual(partial(L, 0.75), [[0, 0], [100, 0], [100, 50]]);
});
