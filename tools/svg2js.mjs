// art/*.svg 한 장을 js/dinos.js 의 그림 객체로 바꾼다.
// 사용: node tools/svg2js.mjs art/lion.svg lion 사자  → 출력된 const lion = {...} 를 dinos.js 에 붙여 넣기
import fs from 'fs';
const [,, file, id, name] = process.argv;
const src = fs.readFileSync(file, 'utf8');
const bad = src.match(/<(circle|ellipse|rect|polygon|polyline|line|use|clipPath|mask|text|image|linearGradient|radialGradient)\b|transform=/);
if (bad) { console.error('forbidden:', bad[0]); process.exit(1); }
const [pre, decoPart = ''] = src.split(/<g id="deco">/);
const attr = (tag, a) => (tag.match(new RegExp(`\\b${a}="([^"]*)"`)) || [])[1];
const parts = [...pre.matchAll(/<path\b[^>]*>/g)].map(m => ({ id: attr(m[0], 'id'), d: attr(m[0], 'd').trim() }));
for (const p of parts) if (!p.id || !/Z\s*$/i.test(p.d)) { console.error('bad part', p.id); process.exit(1); }
const deco = [...decoPart.matchAll(/<path\b[^>]*>/g)].map(m => {
  const fill = attr(m[0], 'fill'); const d = attr(m[0], 'd').trim();
  return fill && fill !== 'none'
    ? `    { kind: 'fill', d: '${d}', color: '#1d1b2e' },`
    : `    { kind: 'stroke', d: '${d}', width: ${Number(attr(m[0], 'stroke-width') || 7)} },`;
});
console.log(`const ${id} = {
  id: '${id}',
  name: '${name}',
  // art/${id}.svg 에서 옮김
  parts: [
${parts.map(p => `    { id: '${p.id}', d: '${p.d}' },`).join('\n')}
  ],
  deco: [
${deco.join('\n')}
  ],
};`);
