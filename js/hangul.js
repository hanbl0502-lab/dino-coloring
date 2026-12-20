// 한글 자음 ㄱ~ㅎ, 모음 ㅏ~ㅣ 색칠 그림.
// 공룡과 같은 좌표계(1000 × 750)와 같은 형식({ id, name, parts, deco })이라 Board 가 그대로 쓴다.
// 획마다 부위(part)가 하나라서 획 단위로 톡 채우기를 할 수 있다(쓰는 순서대로 나열, ㄹ은 ㄱ·ㅡ·ㄴ 3획).
// say: 그림이 나올 때 읽어 주는 말 (글자 이름 + 그 글자로 시작하는 낱말)
// guide: 획의 중심선(쓰는 방향대로 점들). 획순 쓰기에서 시작점·화살표·쓰는 모습 보여 주기에 쓴다.

const r = (n) => Math.round(n * 10) / 10;
const W = 92; // 획 굵기

// 끝이 둥근 곧은 획
function bar(x1, y1, x2, y2, w = W) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const nx = (-dy / L) * (w / 2), ny = (dx / L) * (w / 2);
  const p = (x, y) => `${r(x)} ${r(y)}`;
  const h = r(w / 2);
  const d = `M ${p(x1 + nx, y1 + ny)} L ${p(x2 + nx, y2 + ny)} A ${h} ${h} 0 0 0 ${p(x2 - nx, y2 - ny)} L ${p(x1 - nx, y1 - ny)} A ${h} ${h} 0 0 0 ${p(x1 + nx, y1 + ny)} Z`;
  return { d, guide: [[x1, y1], [x2, y2]] };
}

// 꺾인 획(ㄱ, ㄴ …): 중심선 꼭짓점들을 따라 굵기 w, 꺾이는 곳은 둥글게, 끝도 둥글게
function bend(pts, w = W) {
  const h = w / 2;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    segs.push({ x1, y1, x2, y2, nx: (-(y2 - y1) / L) * h, ny: ((x2 - x1) / L) * h });
  }
  // 왼쪽(+n) 선과 오른쪽(-n) 선의 꼭짓점: 이웃한 두 선분의 오프셋 선이 만나는 점
  const side = (sgn) => {
    const out = [];
    segs.forEach((s, i) => {
      if (i === 0) out.push([s.x1 + sgn * s.nx, s.y1 + sgn * s.ny]);
      if (i < segs.length - 1) {
        const t = segs[i + 1];
        out.push(intersect(
          [s.x1 + sgn * s.nx, s.y1 + sgn * s.ny], [s.x2 + sgn * s.nx, s.y2 + sgn * s.ny],
          [t.x1 + sgn * t.nx, t.y1 + sgn * t.ny], [t.x2 + sgn * t.nx, t.y2 + sgn * t.ny],
        ));
      } else {
        out.push([s.x2 + sgn * s.nx, s.y2 + sgn * s.ny]);
      }
    });
    return out;
  };
  const L = side(1), R = side(-1).reverse();
  const p = (q) => `${r(q[0])} ${r(q[1])}`;
  const hr = r(h);
  // 모서리를 조금 둥글게: 꼭짓점 앞뒤로 rad 만큼 떨어진 곳을 Q 로 잇는다
  const rounded = (poly, rad) => {
    let d = '';
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i];
      if (i === 0 || i === poly.length - 1) { d += `${i === 0 ? 'M' : ' L'} ${p(cur)}`; continue; }
      const prev = poly[i - 1], next = poly[i + 1];
      const a = toward(cur, prev, rad), b = toward(cur, next, rad);
      d += ` L ${p(a)} Q ${p(cur)} ${p(b)}`;
    }
    return d;
  };
  const left = rounded(L, 26);
  const right = rounded(R, 26).replace(/^M [^ ]+ [^ ]+/, '');
  const d = `${left} A ${hr} ${hr} 0 0 0 ${p(R[0])}${right} A ${hr} ${hr} 0 0 0 ${p(L[0])} Z`;
  return { d, guide: pts };
}

function toward(a, b, d) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const k = Math.min(d, L / 2) / L;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

function intersect(a1, a2, b1, b2) {
  const d = (a1[0] - a2[0]) * (b1[1] - b2[1]) - (a1[1] - a2[1]) * (b1[0] - b2[0]);
  if (Math.abs(d) < 1e-6) return a2;
  const t = ((a1[0] - b1[0]) * (b1[1] - b2[1]) - (a1[1] - b1[1]) * (b1[0] - b2[0])) / d;
  return [a1[0] + t * (a2[0] - a1[0]), a1[1] + t * (a2[1] - a1[1])];
}

// 동그라미(ㅇ, ㅎ): 가운데가 뚫린 고리 (바깥은 시계 방향, 안쪽은 반대로 그려서 구멍)
function ring(cx, cy, rx, ry, w = W) {
  const ix = rx - w, iy = ry - w;
  const d = `M ${r(cx - rx)} ${cy} A ${rx} ${ry} 0 1 1 ${r(cx + rx)} ${cy} A ${rx} ${ry} 0 1 1 ${r(cx - rx)} ${cy} Z `
    + `M ${r(cx - ix)} ${cy} A ${ix} ${iy} 0 1 0 ${r(cx + ix)} ${cy} A ${ix} ${iy} 0 1 0 ${r(cx - ix)} ${cy} Z`;
  // 동그라미는 맨 위에서 시작해 왼쪽으로(시계 반대 방향) 한 바퀴
  const gx = rx - w / 2, gy = ry - w / 2, guide = [];
  for (let k = 0; k <= 40; k++) {
    const a = -Math.PI / 2 - (k / 40) * Math.PI * 2;
    guide.push([r(cx + gx * Math.cos(a)), r(cy + gy * Math.sin(a))]);
  }
  return { d, guide };
}

const L = 330, R = 670, T = 160, B = 610; // 글자 상자 (획 중심선 기준)
const M = (T + B) / 2;

const LETTERS = [
  ['giyeok', 'ㄱ', '기역', '기린', [bend([[L, T], [R, T], [R, B]])]],
  ['nieun', 'ㄴ', '니은', '나비', [bend([[L, T], [L, B], [R, B]])]],
  ['digeut', 'ㄷ', '디귿', '다람쥐', [bar(L, T, R, T), bend([[L, T], [L, B], [R, B]])]],
  ['rieul', 'ㄹ', '리을', '로봇', [bend([[L, T], [R, T], [R, M]]), bar(L, M, R, M), bend([[L, M], [L, B], [R, B]])]],
  ['mieum', 'ㅁ', '미음', '모자', [bar(L, T, L, B), bend([[L, T], [R, T], [R, B]]), bar(L, B, R, B)]],
  ['bieup', 'ㅂ', '비읍', '바나나', [bar(L, T, L, B), bar(R, T, R, B), bar(L, M + 10, R, M + 10), bar(L, B, R, B)]],
  ['siot', 'ㅅ', '시옷', '사과', [bar(510, T - 10, L - 10, B), bar(465, M - 20, R + 10, B)]],
  ['ieung', 'ㅇ', '이응', '오리', [ring(500, 385, 215, 240)]],
  ['jieut', 'ㅈ', '지읒', '자동차', [bar(L, T, R, T), bar(505, T + 40, L - 10, B), bar(470, M + 10, R + 10, B)]],
  ['chieut', 'ㅊ', '치읓', '치즈', [bar(440, 95, 560, 105, 80), bar(L, 215, R, 215), bar(505, 255, L - 10, B + 10), bar(470, 440, R + 10, B + 10)]],
  ['kieuk', 'ㅋ', '키읔', '코끼리', [bend([[L, T], [R, T], [R, B]]), bar(L, M + 5, R - 40, M + 5)]],
  ['tieut', 'ㅌ', '티읕', '토끼', [bar(L, T, R, T), bar(L, M, R - 20, M), bend([[L, T], [L, B], [R, B]])]],
  ['pieup', 'ㅍ', '피읖', '포도', [bar(L, T, R, T), bar(420, T, 430, B), bar(580, T, 570, B), bar(L, B, R, B)]],
  ['hieut', 'ㅎ', '히읗', '하마', [bar(440, 90, 560, 100, 80), bar(L, 200, R, 200), ring(500, 450, 185, 165)]],
  // 모음 (긴 획 먼저가 아니라 쓰는 순서대로)
  ['a', 'ㅏ', '아', '아기', [bar(450, 140, 450, 630), bar(450, 385, 650, 385)]],
  ['ya', 'ㅑ', '야', '야옹', [bar(450, 140, 450, 630), bar(450, 310, 650, 310), bar(450, 460, 650, 460)]],
  ['eo', 'ㅓ', '어', '어흥', [bar(350, 385, 550, 385), bar(550, 140, 550, 630)]],
  ['yeo', 'ㅕ', '여', '여우', [bar(350, 310, 550, 310), bar(350, 460, 550, 460), bar(550, 140, 550, 630)]],
  ['o', 'ㅗ', '오', '오이', [bar(500, 250, 500, 460), bar(270, 470, 730, 470)]],
  ['yo', 'ㅛ', '요', '요구르트', [bar(410, 250, 410, 460), bar(590, 250, 590, 460), bar(270, 470, 730, 470)]],
  ['u', 'ㅜ', '우', '우유', [bar(270, 300, 730, 300), bar(500, 310, 500, 520)]],
  ['yu', 'ㅠ', '유', '유치원', [bar(270, 300, 730, 300), bar(410, 310, 410, 520), bar(590, 310, 590, 520)]],
  ['eu', 'ㅡ', '으', '으쌰으쌰', [bar(250, 385, 750, 385)]],
  ['i', 'ㅣ', '이', '이불', [bar(500, 140, 500, 630)]],
];

export const HANGUL = LETTERS.map(([id, ch, name, word, strokes]) => ({
  id: `hangul-${id}`,
  name,
  letter: ch,
  say: `${name}! ${word}!`,
  parts: strokes.map((s, i) => ({ id: `stroke${i + 1}`, d: s.d, guide: s.guide })),
  deco: [],
  ordered: true, // 획순대로 쓰기
}));
