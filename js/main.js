import { DINOS } from './dinos.js';
import { HANGUL } from './hangul.js';

// 색칠 그림 묶음: 첫 화면에서 고른 놀이에 따라 바뀐다
const SETS = { dino: DINOS, hangul: HANGUL };
import { Board, BG } from './board.js';
import { StrokeGuide } from './guide.js';
import { PointerInput } from './input.js';
import { Sound } from './audio.js';
import { Effects } from './effects.js';
import { loadSettings, ParentPanel } from './settings.js';
import { installGuards } from './guard.js';
import { HandTracker } from './hand.js';
import { StarGame } from './stars.js';
import { BubbleGame } from './bubbles.js';
import { detectDevice, refineDevice, deviceText } from './device.js';
import { MP_BASE, MP_WASM, HAND_MODEL_URL } from './config.js';

export const COLORS = [
  { name: '빨강', hex: '#ff3b30' },
  { name: '주황', hex: '#ff9500' },
  { name: '노랑', hex: '#ffd60a' },
  { name: '초록', hex: '#34c759' },
  { name: '파랑', hex: '#0a84ff' },
  { name: '보라', hex: '#af52de' },
  { name: '분홍', hex: '#ff6fae' },
  { name: '갈색', hex: '#a2682a' },
];

const settings = loadSettings();
// 가벼운 모드(터치로 색칠만): 저사양 기기면 자동으로 켠다. 켜지면 미디어파이프·카메라·마이크를 아예 쓰지 않는다.
const device = detectDevice();
const LITE = settings.liteMode === 'on' || (settings.liteMode === 'auto' && device.autoLite);
document.body.classList.toggle('lite', LITE);
// 모델명을 처음 알게 되어 가벼운 모드 판단이 바뀌면 한 번만 다시 연다(첫 실행 때만)
refineDevice(device).then((changed) => {
  if (!changed || settings.liteMode !== 'auto') return;
  try { if (sessionStorage.getItem('dino-reloaded')) return; sessionStorage.setItem('dino-reloaded', '1'); } catch { return; }
  location.reload();
});
const state = { screen: 'home', set: 'dino', pos: { dino: 0, hangul: 0 }, color: 0, tool: settings.defaultTool, eraser: false, dino: 0, busy: false, dirty: false, completed: false };

const $ = (id) => document.getElementById(id);
const board = new Board($('stage'), { lite: LITE });
const sound = new Sound();
const fx = new Effects($('fx'), { lite: LITE });
// 한글 획순 쓰기 안내
const guide = new StrokeGuide($('layer-guide'), { lite: LITE });
board.orderEnabled = settings.strokeOrder;
board.onOrderChange = (o) => guide.update(board.dino, o);
board.onFillDone = () => { state.dirty = true; if (board.order) checkOrder(); };
sound.soundOn = settings.sound;
sound.voiceOn = settings.voice;
board.setDino(DINOS[0]);

// ── 팔레트 ──
const pal = $('palette');
COLORS.forEach((c, i) => {
  const b = document.createElement('button');
  b.className = 'color';
  b.style.setProperty('--c', c.hex);
  b.setAttribute('aria-label', c.name);
  onPress(b, () => pickColor(i, true));
  pal.appendChild(b);
});

function pickColor(i, announce) {
  state.color = i;
  state.eraser = false;
  pal.querySelectorAll('.color').forEach((b, j) => {
    b.classList.toggle('selected', j === i);
    if (j === i && announce) bounce(b);
  });
  document.documentElement.style.setProperty('--cur', COLORS[i].hex);
  updateTools();
  if (announce) {
    sound.pop();
    sound.say(COLORS[i].name + '!');
  }
}

// ── 도구 ──
onPress($('tool-brush'), () => { state.tool = 'brush'; state.eraser = false; sound.click(); bounce($('tool-brush')); updateTools(); });
onPress($('tool-fill'), () => { state.tool = 'fill'; state.eraser = false; sound.click(); bounce($('tool-fill')); updateTools(); });
onPress($('tool-eraser'), () => { state.eraser = !state.eraser; sound.click(); bounce($('tool-eraser')); updateTools(); });
onPress($('tool-done'), celebrate);
onPress($('tool-next'), () => nextDino());

function updateTools() {
  $('tool-brush').classList.toggle('active', state.tool === 'brush' && !state.eraser);
  $('tool-fill').classList.toggle('active', state.tool === 'fill' && !state.eraser);
  $('tool-eraser').classList.toggle('active', state.eraser);
  document.body.classList.toggle('erasing', state.eraser);
  $('hand-cursor').classList.toggle('eraser', state.eraser);
}

function celebrate() {
  bounce($('tool-done'));
  const st = $('stage');
  st.classList.remove('wiggle');
  void st.offsetWidth;
  st.classList.add('wiggle');
  fx.celebrate(st.getBoundingClientRect());
  sound.fanfare();
  setTimeout(() => sound.say('잘했어요!'), 450);
}

// ── 다 칠했는지 확인 → 잘했어요 → 다음 공룡 ──
// 칠할 때마다 dirty 표시만 하고, 0.7초마다 한 번 칠한 정도를 잰다(손 인식처럼 손을 안 떼고 계속 칠해도 동작).
setInterval(() => {
  if (state.screen !== 'color' || !state.dirty || state.busy || panel.isOpen) return;
  state.dirty = false;
  // 화면에 보이는 숫자(반올림한 %)와 같은 기준으로 비교한다: "100%"로 보이면 넘어간다
  const pct = Math.round(board.coverage() * 100);
  showProgress(pct);
  if (state.completed) return;
  if (board.order && board.order.cur < board.order.total) return; // 획순 쓰기: 마지막 획까지 써야 끝
  if (settings.autoNext && pct >= Math.round(settings.completeAt * 100)) {
    state.completed = true;
    celebrate();
    setTimeout(() => {
      if (state.completed && !panel.isOpen) nextDino(true);
      else state.completed = false;
    }, 3200);
  }
}, 700);

// 그림 아래 작은 막대 + %
function showProgress(pct) {
  const el = $('progress');
  el.hidden = !settings.showProgress;
  const goal = Math.round(settings.completeAt * 100);
  el.querySelector('.fill').style.width = `${pct}%`;
  el.querySelector('.goal').style.left = `calc(${goal}% - 1px)`;
  el.querySelector('.goal').hidden = !settings.autoNext;
  el.querySelector('.pct').textContent = `${pct}%`;
  el.classList.toggle('done', pct >= goal);
}

function nextDino(auto = false) {
  if (state.busy) return;
  if (!auto && state.completed) return; // 자동 넘김 대기 중에는 그대로 둔다
  state.busy = true;
  bounce($('tool-next'));
  sound.boing();
  const st = $('stage');
  st.classList.remove('wiggle', 'slide-in');
  st.classList.add('slide-out');
  setTimeout(() => {
    const list = SETS[state.set];
    state.pos[state.set] = (state.pos[state.set] + 1) % list.length;
    state.dino = state.pos[state.set];
    board.setDino(list[state.dino]);
    state.completed = false;
    state.dirty = false;
    showProgress(0);
    st.classList.remove('slide-out');
    void st.offsetWidth;
    st.classList.add('slide-in');
    board.invalidateRect();
    sayPicture();
    setTimeout(() => { st.classList.remove('slide-in'); board.invalidateRect(); state.busy = false; }, 470);
  }, 340);
}

// ── 칠하기 (펜/손가락/손 인식이 모두 이 함수들을 쓴다) ──
// 붓 지름 배율: 펜은 압력에 따라, 손가락·카메라 손은 아기가 쉽게 채우도록 더 굵게
const WIDTH_SCALE = { touch: 1.8, hand: 2.0, palm: 2.8, mouse: 1.0 };
function widthFor(type, p) {
  const base = settings.brushSize;
  if (type === 'pen') return base * (0.35 + 1.3 * p);
  return base * (WIDTH_SCALE[type] ?? WIDTH_SCALE.touch);
}

export const paint = {
  start(id, x, y, p, type) {
    sound.unlock();
    if (state.busy) return;
    const v = board.toView(x, y);
    if (state.tool === 'fill') {
      const idx = board.fillAt(v, { color: COLORS[state.color].hex, erase: state.eraser });
      if (idx === -1 && board.order) { guide.pulse(); sound.click(); return; } // 아직 차례가 아닌 획
      if (idx >= 0 || idx === BG) {
        if (!board.order) setTimeout(() => { state.dirty = true; }, 350); // 채우기 애니메이션이 끝난 뒤 잰다 (획순 쓰기는 onFillDone)
        if (state.eraser) { sound.erase(); fx.rainbow(x, y, 60); fx.rainbow(x, y, 90); } else { sound.fill(); fx.puff(x, y, COLORS[state.color].hex); }
      }
      return;
    }
    const w = widthFor(type, p) * (state.eraser ? 1.8 : 1);
    board.beginStroke(id, { ...v, w }, { color: COLORS[state.color].hex, clip: settings.clipInside && !state.eraser, erase: state.eraser });
    this.feedback(x, y, w);
  },
  move(id, pts, type) {
    if (!board.hasStroke(id)) return;
    const k = state.eraser ? 1.8 : 1;
    board.extendStroke(id, pts.map((q) => ({ ...board.toView(q.x, q.y), w: widthFor(type, q.p) * k })));
    state.dirty = true;
    checkOrderSoon();
    const last = pts[pts.length - 1];
    this.feedback(last.x, last.y, widthFor(type, last.p) * k);
  },
  end(id) { if (board.hasStroke(id)) { state.dirty = true; board.endStroke(id); checkOrder(); } },
  feedback(x, y, w) {
    if (state.eraser) {
      const r = board.toClient(w, 0).x - board.toClient(0, 0).x;
      fx.rainbow(x, y, r);
      sound.erase();
    } else {
      fx.sparkle(x, y, COLORS[state.color].hex);
      sound.paintTick();
    }
  },
};

// 획순 쓰기: 지금 획을 거의 다 칠하면 남은 곳을 채우고 다음 획으로
let orderTimer = 0;
function checkOrderSoon() {
  if (!board.order || orderTimer) return;
  orderTimer = setTimeout(() => { orderTimer = 0; checkOrder(); }, 250);
}
function checkOrder() {
  if (!board.order || state.eraser) return;
  if (board.checkOrder(COLORS[state.color].hex)) {
    state.dirty = true;
    const o = board.order;
    if (o.cur < o.total) { sound.twinkle(); sound.say(`${o.cur + 1}번!`); }
  }
}

new PointerInput($('board-area'), {
  down: (id, x, y, p, type) => paint.start(id, x, y, p, type),
  move: (id, pts, type) => paint.move(id, pts, type),
  up: (id) => paint.end(id),
  cancel: (id) => paint.end(id),
}, () => settings);

// ── 부모 설정 ──
const panel = new ParentPanel(settings, onSettingChange, {
  savePNG,
  clearAll: () => { board.clear(); board.resetOrder(); state.completed = false; state.dirty = true; },
  status: () => [
    state.screen === 'stars' ? stars.statusText() : state.screen === 'bubbles' ? bubbles.statusText()
      : [`지금 칠한 정도: ${Math.round(board.coverage() * 100)}% (기준 ${Math.round(settings.completeAt * 100)}%)`, !LITE && tracker.status].filter(Boolean).join('  ·  '),
    deviceText(device, LITE),
  ].join('\n'),
}, { lite: LITE });

// ── 카메라 손 인식 ──
const tracker = new HandTracker({
  video: $('cam'),
  cursor: $('hand-cursor'),
  debugCanvas: $('debug'),
  debugText: $('debug-text'),
  getSettings: () => settings,
  isBlocked: () => panel.isOpen || state.busy || state.screen !== 'color',
  onStart: (x, y, kind) => paint.start('hand', x, y, 0.6, kind === 'palm' ? 'palm' : 'hand'),
  onMove: (x, y, kind) => paint.move('hand', [{ x, y, p: 0.6 }], kind === 'palm' ? 'palm' : 'hand'),
  onEnd: () => paint.end('hand'),
  onButton: (btn, x, y) => btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'mouse', pointerId: 999 })),
  onStatus: (t) => panel?.setStatus(t),
});

function syncCamera() {
  if (!LITE && settings.camera && state.screen === 'color') tracker.enable();
  else tracker.disable();
  tracker.updateView();
}


function onSettingChange(key) {
  switch (key) {
    case 'sound': sound.soundOn = settings.sound; break;
    case 'voice': sound.voiceOn = settings.voice; if (!settings.voice) try { speechSynthesis.cancel(); } catch { /* 없음 */ } break;
    case 'camera': syncCamera(); break;
    case 'cameraPreview': case 'debug': tracker.updateView(); stars.updateView(); bubbles.updateView(); break;
    case 'bubbleCamera': bubbles.syncInputs(); break;
    case 'showStarGame': $('go-stars').hidden = LITE || !settings.showStarGame; break;
    case 'liteMode': panel.setStatus('앱을 다시 여는 중…'); setTimeout(() => location.reload(), 400); break;
    case 'clapInput': stars.syncInputs(); break;
    case '__open': stars.setPaused(true); bubbles.setPaused(true); break;
    case 'strokeOrder': board.setOrderEnabled(settings.strokeOrder); break;
    case 'defaultTool': state.tool = settings.defaultTool; state.eraser = false; updateTools(); break;
    // 설정을 닫거나 기준을 바꾸면 지금 그림으로 다시 확인한다(이미 다 칠한 상태에서 기준을 바꾼 경우)
    case '__close': stars.setPaused(false); bubbles.setPaused(false); state.dirty = true; showProgress(Math.round(board.coverage() * 100)); break;
    case 'completeAt': case 'autoNext': case 'showProgress': state.dirty = true; showProgress(Math.round(board.coverage() * 100)); break;
    default: break;
  }
}

async function savePNG() {
  try {
    const blob = await board.exportPNG();
    if (!blob) return;
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const name = `dino-${SETS[state.set][state.dino].id}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    panel.setStatus(`저장했어요: ${name}`);
  } catch {
    panel.setStatus('저장하지 못했어요.');
  }
}

// ── 보호 장치 ──
installGuards({
  isSettingsOpen: () => panel.isOpen,
  closeSettings: () => panel.close(),
  onInteract: () => sound.unlock(),
  onBack: () => { if (state.screen === 'home') return false; goHome(); return true; },
});

// ── 별을 잡아라 ──
const stars = new StarGame({
  root: $('stars-screen'),
  canvas: $('stars-canvas'),
  counter: $('star-count'),
  hands: [...document.querySelectorAll('.star-hand')],
  video: $('cam'),
  sound,
  fx,
  getSettings: () => settings,
  onStatus: (t) => { if (state.screen === 'stars') panel?.setStatus(t); },
});

// ── 비눗방울을 잡아라 ──
const bubbles = new BubbleGame({
  root: $('bubbles-screen'),
  canvas: $('bubbles-canvas'),
  video: $('cam'),
  sound,
  fx,
  getSettings: () => settings,
  onStatus: (t) => { if (state.screen === 'bubbles') panel?.setStatus(t); },
});
$('go-stars').hidden = LITE || !settings.showStarGame;
$('go-bubbles').hidden = LITE; // 비눗방울은 카메라 놀이라 가벼운 모드에서는 숨긴다

// ── 화면 바꾸기: 첫 화면 ↔ 색칠놀이 / 별을 잡아라 ──
function showScreen(name) {
  if (state.screen === name) return;
  if (LITE && (name === 'stars' || name === 'bubbles')) return; // 가벼운 모드: 카메라 놀이는 없다
  const prev = state.screen;
  state.screen = name;
  if (prev === 'stars') stars.exit();
  if (prev === 'bubbles') bubbles.exit();
  if (prev === 'color') { paint.end('hand'); tracker.disable(); }
  $('home').hidden = name !== 'home';
  $('home-btn').hidden = name === 'home';
  if (name === 'color') {
    board.invalidateRect();
    syncCamera();
    state.dirty = true;
  } else if (name === 'stars') {
    stars.enter();
  } else if (name === 'bubbles') {
    bubbles.enter();
  }
}
// 첫 화면 색칠놀이 아이콘: 1번 공룡을 색칠된 모양으로 그린다
(function drawHomeDino() {
  const svg = $('home-dino');
  const fills = { belly: '#fff1a8', spikes: '#ffb13b', arm: '#8fe08f', head: '#8fe08f', body: '#8fe08f', tail: '#7cd67c', legBack: '#6cc46c', legFront: '#7cd67c' };
  const NS = 'http://www.w3.org/2000/svg';
  for (const part of DINOS[0].parts) {
    const el = document.createElementNS(NS, 'path');
    el.setAttribute('d', part.d);
    el.setAttribute('fill', fills[part.id] || '#8fe08f');
    el.setAttribute('stroke', '#2b2540');
    el.setAttribute('stroke-width', '14');
    el.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(el);
  }
  for (const d of DINOS[0].deco) {
    const el = document.createElementNS(NS, 'path');
    el.setAttribute('d', d.d);
    if (d.kind === 'fill') el.setAttribute('fill', d.color);
    else { el.setAttribute('fill', 'none'); el.setAttribute('stroke', '#2b2540'); el.setAttribute('stroke-width', String(d.width * 1.6)); el.setAttribute('stroke-linecap', 'round'); }
    svg.appendChild(el);
  }
})();

// 지금 그림 이름 읽어 주기 (한글은 "기역! 기린!")
function sayPicture() {
  const pic = SETS[state.set][state.dino];
  sound.say(pic.say || `${pic.name}!`);
}

// 색칠 그림 묶음 바꾸기 (공룡·동물 ↔ 한글). 묶음마다 보던 그림 순서는 기억하고, 칠한 것은 새로 시작
function useSet(name) {
  if (state.set === name) return false;
  state.set = name;
  state.dino = state.pos[name];
  board.setDino(SETS[name][state.dino]);
  state.completed = false;
  state.dirty = false;
  showProgress(0);
  return true;
}

function goHome() { sound.click(); showScreen('home'); }
onPress($('go-color'), () => { bounce($('go-color')); sound.boing(); useSet('dino'); sound.say('색칠놀이!'); setTimeout(() => showScreen('color'), 250); });
onPress($('go-hangul'), () => { bounce($('go-hangul')); sound.boing(); useSet('hangul'); setTimeout(() => { showScreen('color'); sayPicture(); }, 250); });
onPress($('go-stars'), () => { bounce($('go-stars')); sound.boing(); setTimeout(() => showScreen('stars'), 250); });
onPress($('go-bubbles'), () => { bounce($('go-bubbles')); sound.boing(); setTimeout(() => showScreen('bubbles'), 250); });
onPress($('home-btn'), goHome);

// ── 오프라인(PWA) ──
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => { /* 오프라인 기능만 빠진다 */ });
  });
}

// ── 유틸 ──
function onPress(el, fn) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sound.unlock();
    fn(e);
  });
  el.addEventListener('click', (e) => e.preventDefault());
}

function bounce(el) {
  el.classList.remove('boing');
  void el.offsetWidth;
  el.classList.add('boing');
}

window.addEventListener('resize', () => board.invalidateRect());

pickColor(0, false);
updateTools();
showProgress(0);
// 버전 표시 (js/version.js)
$('version-tag').textContent = self.APP_VERSION || '';
$('app-version').textContent = self.APP_VERSION ? `${self.APP_VERSION} · ${self.APP_DATE}` : '';
// 카메라·마이크는 첫 화면에서 놀이를 고른 뒤(사용자 입력 후)에 켠다
// 손 인식 파일(약 18MB)은 service worker 가 미리 받지 않는다. 가벼운 모드가 아니면 잠시 뒤 조용히 받아 둔다(오프라인 대비).
if (!LITE && 'serviceWorker' in navigator) {
  setTimeout(() => {
    for (const u of [HAND_MODEL_URL, `${MP_BASE}/vision_bundle.mjs`, `${MP_WASM}/vision_wasm_internal.js`, `${MP_WASM}/vision_wasm_internal.wasm`]) {
      fetch(u, { mode: 'cors' }).catch(() => { /* 오프라인이면 다음에 */ });
    }
  }, 8000);
}

// 앱이 끝까지 열렸다는 표시 (index.html 의 안전장치가 본다)
window.__appBooted = true;
