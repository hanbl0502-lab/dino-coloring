// 아기 보호 장치
// - 첫 터치 때 전체화면 요청, Screen Wake Lock 으로 화면 꺼짐 방지
// - 핀치 줌 / 더블탭 줌 / 길게 눌러 메뉴 / 텍스트 선택 / 당겨서 새로고침 막기 (CSS 와 함께)
// - 뒤로가기를 실수로 눌러도 바로 나가지 않게 history state 로 막기
//   (1.5초 안에 뒤로가기를 한 번 더 누르면 나갈 수 있다 — 부모용 탈출구)

export function installGuards({ isSettingsOpen, closeSettings, onInteract, onBack }) {
  const inPanel = (t) => t instanceof Element && !!t.closest('#settings .panel');

  // 길게 누르기 메뉴, 선택, 드래그
  for (const type of ['contextmenu', 'selectstart', 'dragstart']) {
    document.addEventListener(type, (e) => { if (!inPanel(e.target)) e.preventDefault(); }, { capture: true });
  }
  // iOS/일부 브라우저의 제스처 줌
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  // 스크롤/핀치/당겨서 새로고침 (설정 패널 안의 스크롤만 허용)
  document.addEventListener('touchmove', (e) => { if (!inPanel(e.target)) e.preventDefault(); }, { passive: false });
  // 두 손가락 이상 동시 터치로 생기는 브라우저 줌 막기 (포인터 이벤트는 그대로 온다)
  document.addEventListener('touchstart', (e) => { if (e.touches.length > 1 && !inPanel(e.target)) e.preventDefault(); }, { passive: false });
  // Ctrl+휠 줌 (키보드/마우스 연결 시)
  window.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

  // ── 전체화면 + 화면 켜짐 유지 ──
  let lastFsTry = 0;
  const wantFullscreen = () => {
    const d = document;
    if (d.fullscreenElement || d.webkitFullscreenElement) return;
    if (window.matchMedia('(display-mode: fullscreen)').matches) return; // PWA 전체화면 실행 중
    const now = performance.now();
    if (now - lastFsTry < 2000) return;
    lastFsTry = now;
    const el = d.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) {
      try {
        const p = req.call(el, { navigationUI: 'hide' });
        if (p && p.catch) p.catch(() => {});
      } catch { /* 무시 */ }
    }
  };

  let wakeLock = null;
  const wantWakeLock = async () => {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    if (wakeLock && !wakeLock.released) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release', () => { wakeLock = null; });
    } catch { wakeLock = null; }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wantWakeLock(); });
  document.addEventListener('fullscreenchange', wantWakeLock);

  // ── 뒤로가기 막기 ──
  let armed = false;
  let lastBack = 0;
  const arm = () => {
    try { history.pushState({ dinoGuard: Date.now() }, '', location.href); armed = true; } catch { /* 무시 */ }
  };
  window.addEventListener('popstate', () => {
    if (!armed) return;
    const now = Date.now();
    if (isSettingsOpen()) { closeSettings(); arm(); return; }
    if (onBack?.()) { arm(); return; } // 놀이 화면이면 첫 화면으로
    if (now - lastBack < 1500) { armed = false; history.back(); return; } // 두 번 연속: 정말 나가기
    lastBack = now;
    arm();
  });

  // 모든 사용자 입력에서 (사용자 활성화가 있어야 하는 것들)
  document.addEventListener('pointerdown', (e) => {
    onInteract?.();
    if (!armed) arm();
    wantWakeLock();
    if (e.target instanceof Element && (e.target.closest('#gear') || e.target.closest('#settings'))) return;
    wantFullscreen();
  }, { capture: true });
}
