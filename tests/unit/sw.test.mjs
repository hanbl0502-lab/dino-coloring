import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../../', import.meta.url);
const sw = fs.readFileSync(new URL('sw.js', root), 'utf8');

test('service worker 가 모든 js 모듈을 미리 캐시한다 (오프라인에서 import 실패 방지)', () => {
  for (const f of fs.readdirSync(new URL('js/', root))) {
    if (f.endsWith('.js')) assert.ok(sw.includes(`./js/${f}`), `sw.js APP_FILES 에 ./js/${f} 가 없다`);
  }
});

test('미디어파이프 캐시 이름이 config.js 의 버전과 같다', () => {
  const ver = fs.readFileSync(new URL('js/config.js', root), 'utf8').match(/MP_VERSION = '([\d.]+)'/)[1];
  assert.ok(sw.includes(`dino-coloring-mp-${ver}`), `MP_CACHE 가 ${ver} 를 따라야 한다`);
  assert.ok(sw.includes(`tasks-vision@${ver}`), `sw.js MP_BASE 가 ${ver} 를 따라야 한다`);
});
