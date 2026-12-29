import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSvg } from '../../tools/svg2js.mjs';
import { DINOS } from '../../js/dinos.js';

const ART = new URL('../../art/', import.meta.url);

test('parseSvg: path 이외의 도형·transform 은 거부한다', () => {
  assert.throws(() => parseSvg('<svg><circle r="3"/></svg>'), /forbidden/);
  assert.throws(() => parseSvg('<svg><path id="a" d="M0 0Z" transform="scale(2)"/></svg>'), /forbidden/);
});

test('parseSvg: 닫히지 않은 부위는 거부한다', () => {
  assert.throws(() => parseSvg('<svg><path id="a" d="M0 0 L 5 5"/></svg>'), /bad part/);
});

test('parseSvg: deco 의 채우기는 진한 색, 선은 굵기를 지킨다', () => {
  const r = parseSvg('<svg><path id="body" d="M0 0 L1 1Z"/><g id="deco"><path d="M1 1Z" fill="#333"/><path d="M2 2" fill="none" stroke-width="4"/></g></svg>');
  assert.deepEqual(r.parts, [{ id: 'body', d: 'M0 0 L1 1Z' }]);
  assert.deepEqual(r.deco, [{ kind: 'fill', d: 'M1 1Z', color: '#1d1b2e' }, { kind: 'stroke', d: 'M2 2', width: 4 }]);
});

test('js/dinos.js 의 그림이 art/*.svg 와 같다 (SVG 만 고치고 변환을 빼먹지 않았는지)', () => {
  assert.equal(DINOS.length, 17);
  for (const dino of DINOS) {
    const file = new URL(`${dino.id}.svg`, ART);
    assert.ok(fs.existsSync(file), `art/${dino.id}.svg 가 있어야 한다`);
    const { parts, deco } = parseSvg(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(dino.parts.map((p) => [p.id, p.d]), parts.map((p) => [p.id, p.d]), dino.id);
    assert.deepEqual(dino.deco, deco, `${dino.id} deco`);
  }
});

test('그림마다 id 가 겹치지 않고 부위 id 도 그림 안에서 겹치지 않는다', () => {
  assert.equal(new Set(DINOS.map((d) => d.id)).size, DINOS.length);
  for (const d of DINOS) assert.equal(new Set(d.parts.map((p) => p.id)).size, d.parts.length, d.id);
});
