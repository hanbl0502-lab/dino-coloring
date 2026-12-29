import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANGUL } from '../../js/hangul.js';

const strokes = (ch) => HANGUL.find((h) => h.letter === ch).parts.length;

test('자음 14 + 모음 10 = 24글자, id 가 겹치지 않는다', () => {
  assert.equal(HANGUL.length, 24);
  assert.equal(new Set(HANGUL.map((h) => h.id)).size, 24);
});

test('획 수가 표준 획순과 같다 (ㄹ 은 ㄱ·ㅡ·ㄴ 3획)', () => {
  const want = { ㄱ: 1, ㄴ: 1, ㄷ: 2, ㄹ: 3, ㅁ: 3, ㅂ: 4, ㅅ: 2, ㅇ: 1, ㅈ: 3, ㅊ: 4, ㅋ: 2, ㅌ: 3, ㅍ: 4, ㅎ: 3,
    ㅏ: 2, ㅑ: 3, ㅓ: 2, ㅕ: 3, ㅗ: 2, ㅛ: 3, ㅜ: 2, ㅠ: 3, ㅡ: 1, ㅣ: 1 };
  for (const [ch, n] of Object.entries(want)) assert.equal(strokes(ch), n, ch);
});

test('모든 획은 닫힌 경로 + 2점 이상의 쓰는 방향 중심선을 가진다', () => {
  for (const h of HANGUL) {
    assert.equal(h.ordered, true, h.letter);
    for (const p of h.parts) {
      assert.match(p.d, /Z\s*$/i, `${h.letter} ${p.id}`);
      assert.ok(Array.isArray(p.guide) && p.guide.length >= 2, `${h.letter} ${p.id} guide`);
      for (const [x, y] of p.guide) assert.ok(x >= 0 && x <= 1000 && y >= 0 && y <= 750, `${h.letter} 좌표 범위`);
    }
  }
});

test('가로획은 왼쪽→오른쪽, 세로획은 위→아래로 쓴다', () => {
  const g = (ch, i) => HANGUL.find((h) => h.letter === ch).parts[i].guide;
  const [a, b] = [g('ㅡ', 0)[0], g('ㅡ', 0).at(-1)];
  assert.ok(a[0] < b[0]);
  const [c, d] = [g('ㅣ', 0)[0], g('ㅣ', 0).at(-1)];
  assert.ok(c[1] < d[1]);
});

test('ㅇ 은 맨 위에서 시작해 시계 반대 방향으로 돈다', () => {
  const g = HANGUL.find((h) => h.letter === 'ㅇ').parts[0].guide;
  const top = Math.min(...g.map((p) => p[1]));
  assert.equal(g[0][1], top);
  assert.ok(g[3][0] < g[0][0], '시작 직후 왼쪽으로 간다');
});
