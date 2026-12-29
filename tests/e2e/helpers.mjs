import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// playwright 는 devDependency 이지만, 전역 설치(NODE_PATH)만 있는 환경도 있어 require 경로로 찾는다
export const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

export function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(ROOT, p);
      if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

export const SETTINGS_KEY = 'dino-coloring.settings.v1';

// service worker 는 막는다: 테스트마다 항상 지금 작업 트리의 파일을 쓰게
export async function openApp(browser, url, settings = {}, ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', ...ctxOpts });
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [SETTINGS_KEY, JSON.stringify({ rev: 8, autoNext: false, ...settings })]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__appBooted === true);
  return { ctx, page, errors };
}

export const pct = (page) => page.evaluate(() => document.querySelector('#progress .pct').textContent);

// 그림 좌표(1000×750)로 손가락 톡
export const tap = (page, x, y) => page.evaluate(([x, y]) => {
  const st = document.getElementById('stage').getBoundingClientRect();
  const el = document.getElementById('board-area');
  for (const t of ['pointerdown', 'pointerup']) {
    el.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: st.left + x / 1000 * st.width, clientY: st.top + y / 750 * st.height, bubbles: true, cancelable: true }));
  }
}, [x, y]);

export const press = (page, id) => page.evaluate((id) => document.getElementById(id).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), id);
