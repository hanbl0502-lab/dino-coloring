import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
function setEnv({ ua, memory = 4, model = null, uaData = null }) {
  store.clear();
  if (model) store.set('dino-coloring.model', model);
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: ua, deviceMemory: memory, hardwareConcurrency: 8, userAgentData: uaData },
  });
  globalThis.screen = { width: 1340, height: 800 };
  globalThis.window = { devicePixelRatio: 2 };
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
}
const { detectDevice, refineDevice, deviceText } = await import('../../js/device.js');

const UA_MASKED = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
const UA_OLD = 'Mozilla/5.0 (Linux; Android 14; IT-701A Build/X) AppleWebKit/537.36 Chrome/95.0 Safari/537.36';

beforeEach(() => store.clear());

test('UA 에 모델이 보이면(오래된 크롬) 바로 가벼운 모드로 판단한다', () => {
  setEnv({ ua: UA_OLD });
  const d = detectDevice();
  assert.equal(d.model, 'IT-701A');
  assert.equal(d.autoLite, true);
  assert.equal(d.chrome, '95');
});

test('모델이 "K" 로 가려져 있으면 모델 없음 → 메모리가 넉넉하면 꺼짐', () => {
  setEnv({ ua: UA_MASKED, memory: 4 });
  const d = detectDevice();
  assert.equal(d.model, '');
  assert.equal(d.autoLite, false);
});

test('메모리 2GB 이하면 모델과 상관없이 켜진다', () => {
  setEnv({ ua: UA_MASKED, memory: 2 });
  assert.equal(detectDevice().autoLite, true);
});

test('지난번에 기억한 모델명을 먼저 쓴다', () => {
  setEnv({ ua: UA_MASKED, model: 'IT-701A' });
  assert.equal(detectDevice().autoLite, true);
});

test('refineDevice: userAgentData 로 모델을 알게 되면 기억하고, 판단이 바뀌면 true', async () => {
  setEnv({ ua: UA_MASKED, uaData: { getHighEntropyValues: async () => ({ model: 'IT-701A' }) } });
  const d = detectDevice();
  assert.equal(await refineDevice(d), true);
  assert.equal(d.autoLite, true);
  assert.equal(store.get('dino-coloring.model'), 'IT-701A');
});

test('refineDevice: 판단이 그대로면 false (다시 열지 않는다)', async () => {
  setEnv({ ua: UA_MASKED, uaData: { getHighEntropyValues: async () => ({ model: 'SM-T733' }) } });
  assert.equal(await refineDevice(detectDevice()), false);
});

test('deviceText 에 자동으로 켜진 이유가 나온다', () => {
  setEnv({ ua: UA_OLD });
  const d = detectDevice();
  assert.match(deviceText(d, true), /가벼운 모드 켜짐 \(자동: 저사양 태블릿\(IT-701A\)\)/);
});
