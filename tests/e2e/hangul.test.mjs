import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serve, openApp, pct, tap, press } from './helpers.mjs';

let browser, srv;
before(async () => { srv = await serve(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); srv?.server.close(); });

// 획 중심선의 가운데 점: 그 획에만 있는 곳이라 톡 판정이 흔들리지 않는다
const mid = (g) => (g.length > 2 ? g[Math.floor(g.length / 2)] : [(g[0][0] + g[1][0]) / 2, (g[0][1] + g[1][1]) / 2]);

test('24글자 모두: 차례가 아닌 획은 안 칠해지고, 획순대로 누르면 100%', async () => {
  const { ctx, page, errors } = await openApp(browser, srv.url, { defaultTool: 'fill', strokeOrder: true });
  await page.locator('#go-hangul').click({ force: true });
  await page.waitForTimeout(600);
  const letters = await page.evaluate(async () => (await import('./js/hangul.js')).HANGUL.map((h) => ({ ch: h.letter, guides: h.parts.map((p) => p.guide) })));
  const fails = [];
  for (let k = 0; k < letters.length; k++) {
    if (k > 0) { await press(page, 'tool-next'); await page.waitForTimeout(900); }
    const { ch, guides } = letters[k];
    if (guides.length > 1) {
      await tap(page, ...mid(guides.at(-1)));
      await page.waitForTimeout(450);
      const early = await pct(page);
      if (early !== '0%') fails.push(`${ch}: 마지막 획을 먼저 눌렀는데 ${early}`);
    }
    for (const g of guides) { await tap(page, ...mid(g)); await page.waitForTimeout(800); }
    await page.waitForTimeout(900);
    const done = await pct(page);
    if (done !== '100%') fails.push(`${ch}: 획순대로 눌렀는데 ${done}`);
  }
  assert.deepEqual(fails, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('획순 쓰기를 끄면 마지막 획부터 칠해도 칠해진다', async () => {
  const { ctx, page } = await openApp(browser, srv.url, { defaultTool: 'fill', strokeOrder: false });
  await page.locator('#go-hangul').click({ force: true });
  await page.waitForTimeout(600);
  const guides = await page.evaluate(async () => (await import('./js/hangul.js')).HANGUL[3].parts.map((p) => p.guide));
  for (let i = 0; i < 3; i++) { await press(page, 'tool-next'); await page.waitForTimeout(900); }
  await tap(page, ...mid(guides.at(-1)));
  await page.waitForTimeout(1200);
  assert.notEqual(await pct(page), '0%');
  await ctx.close();
});
