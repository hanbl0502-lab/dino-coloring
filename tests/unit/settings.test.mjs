import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { loadSettings, saveSettings, DEFAULTS } = await import('../../js/settings.js');
const KEY = 'dino-coloring.settings.v1';

test('저장된 값이 없으면 기본값', () => {
  store.clear();
  assert.deepEqual(loadSettings(), DEFAULTS);
});

test('깨진 JSON 이어도 기본값으로 연다', () => {
  store.set(KEY, '{not json');
  assert.deepEqual(loadSettings(), DEFAULTS);
});

test('타입이 다른 값과 모르는 키는 버린다', () => {
  store.set(KEY, JSON.stringify({ rev: 8, brushSize: 'big', sound: false, unknown: 1 }));
  const s = loadSettings();
  assert.equal(s.brushSize, DEFAULTS.brushSize);
  assert.equal(s.sound, false);
  assert.equal('unknown' in s, false);
});

test('rev 8 이전의 2D 펜 쥐기 임계값은 버린다', () => {
  store.set(KEY, JSON.stringify({ rev: 7, gripThumbIndex: 0.1, gripMiddle: 0.1 }));
  const s = loadSettings();
  assert.equal(s.gripThumbIndex, DEFAULTS.gripThumbIndex);
  assert.equal(s.gripMiddle, DEFAULTS.gripMiddle);
});

test("예전 clapInput 'mic' 은 'both' 로 바꾼다", () => {
  store.set(KEY, JSON.stringify({ rev: 8, clapInput: 'mic' }));
  assert.equal(loadSettings().clapInput, 'both');
});

test('저장했다 다시 읽으면 같은 값 (rev 8 로 저장)', () => {
  store.clear();
  saveSettings({ ...DEFAULTS, liteMode: 'on', strokeOrder: false });
  assert.equal(JSON.parse(store.get(KEY)).rev, 8);
  const s = loadSettings();
  assert.equal(s.liteMode, 'on');
  assert.equal(s.strokeOrder, false);
});
