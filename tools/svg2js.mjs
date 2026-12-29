// art/*.svg 한 장을 js/dinos.js 의 그림 객체로 바꾼다.
// 사용: node tools/svg2js.mjs art/lion.svg lion 사자  → 출력된 const lion = {...} 를 dinos.js 에 붙여 넣기
// Board 는 parts 를 Path2D 로만 그리고 isPointInPath 로 판정하므로, path 이외의 도형·transform 은 받지 않는다.
import fs from 'fs';
import { pathToFileURL } from 'url';

const FORBIDDEN = /<(circle|ellipse|rect|polygon|polyline|line|use|clipPath|mask|text|image|linearGradient|radialGradient)\b|transform=/;
const attr = (tag, a) => (tag.match(new RegExp(`\\b${a}="([^"]*)"`)) || [])[1];

export function parseSvg(src) {
  const bad = src.match(FORBIDDEN);
  if (bad) throw new Error(`forbidden: ${bad[0]}`);
  const [pre, decoPart = ''] = src.split(/<g id="deco">/);
  const parts = [...pre.matchAll(/<path\b[^>]*>/g)].map((m) => ({ id: attr(m[0], 'id'), d: (attr(m[0], 'd') || '').trim() }));
  // 열린 경로는 채우기·판정 결과가 브라우저마다 달라질 수 있어 Z 로 닫힌 부위만 받는다
  for (const p of parts) if (!p.id || !/Z\s*$/i.test(p.d)) throw new Error(`bad part ${p.id}`);
  const deco = [...decoPart.matchAll(/<path\b[^>]*>/g)].map((m) => {
    const fill = attr(m[0], 'fill');
    const d = attr(m[0], 'd').trim();
    return fill && fill !== 'none'
      ? { kind: 'fill', d, color: '#1d1b2e' }
      : { kind: 'stroke', d, width: Number(attr(m[0], 'stroke-width') || 7) };
  });
  return { parts, deco };
}

export function toJs(id, name, { parts, deco }) {
  const decoLine = (x) => (x.kind === 'fill'
    ? `    { kind: 'fill', d: '${x.d}', color: '${x.color}' },`
    : `    { kind: 'stroke', d: '${x.d}', width: ${x.width} },`);
  return `const ${id} = {
  id: '${id}',
  name: '${name}',
  parts: [
${parts.map((p) => `    { id: '${p.id}', d: '${p.d}' },`).join('\n')}
  ],
  deco: [
${deco.map(decoLine).join('\n')}
  ],
};`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [,, file, id, name] = process.argv;
  try {
    console.log(toJs(id, name, parseSvg(fs.readFileSync(file, 'utf8'))));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
