import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serve, openApp } from './helpers.mjs';

let browser, srv;
before(async () => { srv = await serve(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); srv?.server.close(); });

// 크롬은 UA 의 모델명을 "K" 로 가리므로 userAgentData 로 모델을 알려 주는 기기를 흉내 낸다
async function asDevice(model) {
  const r = await openApp(browser, srv.url, {}, { viewport: { width: 1024, height: 552 } });
  await r.ctx.addInitScript((m) => {
    Object.defineProperty(navigator, 'userAgentData', { get: () => ({ getHighEntropyValues: async () => ({ model: m }) }) });
  }, model);
  const requests = [];
  r.page.on('request', (q) => requests.push(q.url()));
  await r.page.reload();
  await r.page.waitForFunction(() => window.__appBooted === true);
  // 모델을 처음 알게 되면 한 번 다시 연다
  await r.page.waitForTimeout(800);
  await r.page.waitForFunction(() => window.__appBooted === true);
  return { ...r, requests };
}

const state = (page) => page.evaluate(() => ({
  lite: document.body.classList.contains('lite'),
  cards: [...document.querySelectorAll('#home [id^=go-]')].filter((e) => !e.hidden).map((e) => e.id),
  paintW: document.getElementById('layer-paint').width,
}));

test('저사양 태블릿(IT-701A)은 가벼운 모드: 카메라 놀이 없음, 그림판 해상도 절반', async () => {
  const { ctx, page, requests, errors } = await asDevice('IT-701A');
  const s = await state(page);
  assert.equal(s.lite, true);
  assert.deepEqual(s.cards.sort(), ['go-color', 'go-hangul']);
  assert.equal(s.paintW, 1000);
  assert.equal(requests.filter((u) => /jsdelivr|\.task/.test(u)).length, 0, '손 인식 파일을 받지 않는다');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('일반 태블릿(SM-T733)은 보통 모드', async () => {
  const { ctx, page } = await asDevice('SM-T733');
  const s = await state(page);
  assert.equal(s.lite, false);
  assert.ok(s.cards.includes('go-bubbles'));
  assert.equal(s.paintW, 2000);
  await ctx.close();
});

test('가벼운 모드를 직접 켜면(설정 on) 모델과 상관없이 켜진다', async () => {
  const { ctx, page } = await openApp(browser, srv.url, { liteMode: 'on' });
  assert.equal((await state(page)).lite, true);
  await ctx.close();
});
