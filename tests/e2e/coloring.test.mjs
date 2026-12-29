import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serve, openApp, pct, tap, press } from './helpers.mjs';

let browser, srv;
before(async () => { srv = await serve(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); srv?.server.close(); });

test('앱이 오류 없이 열린다', async () => {
  const { ctx, errors } = await openApp(browser, srv.url);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// 부위마다 "앞 부위에 가리지 않은" 점 하나를 찾아 톡 채우기 → 모든 그림이 100% 가 되어야 한다.
// (가려서 톡으로 닿을 수 없는 부위가 생기면 아기가 끝까지 칠할 수 없다)
test('17개 그림 모두 톡 채우기로 100% 를 채울 수 있다', async () => {
  const { ctx, page, errors } = await openApp(browser, srv.url, { defaultTool: 'fill' });
  await page.locator('#go-color').click({ force: true });
  const count = await page.evaluate(async () => (await import('./js/dinos.js')).DINOS.length);
  const fails = [];
  for (let k = 0; k < count; k++) {
    if (k > 0) { await press(page, 'tool-next'); await page.waitForTimeout(900); }
    const { name, points, hidden } = await page.evaluate(async (k) => {
      const { DINOS, compileDino } = await import('./js/dinos.js');
      const D = compileDino(DINOS[k]);
      const c = document.createElement('canvas').getContext('2d');
      const points = [], hidden = [];
      D.parts.forEach((p, i) => {
        for (let y = 5; y < 750; y += 4) for (let x = 5; x < 1000; x += 4) {
          if (c.isPointInPath(p.path, x, y) && !D.parts.slice(i + 1).some((q) => c.isPointInPath(q.path, x, y))) { points.push([x, y]); return; }
        }
        hidden.push(p.id);
      });
      return { name: D.name, points, hidden };
    }, k);
    for (const [x, y] of points) { await tap(page, x, y); await page.waitForTimeout(330); }
    await page.waitForTimeout(1200);
    const p = await pct(page);
    if (hidden.length || p !== '100%') fails.push(`${name}: ${p}${hidden.length ? ` 가려진 부위 ${hidden}` : ''}`);
  }
  assert.deepEqual(fails, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('배경은 따로 칠해지고 칠한 정도(%)에는 들어가지 않는다', async () => {
  const { ctx, page } = await openApp(browser, srv.url, { defaultTool: 'fill' });
  await page.locator('#go-color').click({ force: true });
  await page.waitForTimeout(500);
  await tap(page, 40, 40);
  await page.waitForTimeout(1200);
  assert.equal(await pct(page), '0%');
  const bg = await page.evaluate(() => {
    const c = document.getElementById('layer-paint');
    const d = c.getContext('2d').getImageData(c.width * 0.02, c.height * 0.02, 1, 1).data;
    return d[3];
  });
  assert.ok(bg > 200, '배경 모서리가 칠해져야 한다');

  // 배경에서 시작한 붓질은 그림 위를 지나가도 그림을 칠하지 않는다
  await press(page, 'tool-brush');
  await page.evaluate(async () => {
    const st = document.getElementById('stage').getBoundingClientRect();
    const el = document.getElementById('board-area');
    const P = (t, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: 6, pointerType: 'touch', clientX: st.left + x / 1000 * st.width, clientY: st.top + y / 750 * st.height, bubbles: true, cancelable: true }));
    P('pointerdown', 40, 400);
    for (let x = 40; x <= 960; x += 20) { P('pointermove', x, 400); await new Promise((r) => setTimeout(r, 8)); }
    P('pointerup', 960, 400);
  });
  await page.waitForTimeout(1000);
  assert.equal(await pct(page), '0%');
  await ctx.close();
});
