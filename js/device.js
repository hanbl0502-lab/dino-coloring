// 기기 정보와 "가벼운 모드" 자동 판단.
// 가벼운 모드: 카메라·마이크(미디어파이프)를 아예 쓰지 않고 터치로 색칠만 한다.
// 그림판 해상도와 효과도 줄여서 메모리가 적고 느린 태블릿에서도 버벅이지 않게 한다.
// 기기 정보는 이 기기 안에서만 쓰고 어디로도 보내지 않는다.

// 자동으로 가벼운 모드를 켜는 모델 (저사양 키즈 태블릿)
const LITE_MODELS = [/IT-701A/i];

const MODEL_KEY = 'dino-coloring.model';

// 바로(기다리지 않고) 판단한다. 모델명은 지난번에 알아 둔 값을 쓴다(첫 실행은 UA 문자열에서).
// top-level await 를 쓰지 않아야 오래된 크롬에서도 앱이 열린다.
export function detectDevice() {
  const ua = navigator.userAgent || '';
  const info = {
    model: '',
    memory: navigator.deviceMemory || 0,          // GB, 크롬은 0.25~8 로 뭉뚱그려 알려 준다
    cores: navigator.hardwareConcurrency || 0,
    screen: `${screen.width}×${screen.height}`,
    dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    chrome: (ua.match(/Chrome\/(\d+)/) || [])[1] || '',
    android: (ua.match(/Android ([\d.]+)/) || [])[1] || '',
  };
  try { info.model = localStorage.getItem(MODEL_KEY) || ''; } catch { /* 없음 */ }
  if (!info.model) {
    const m = ua.match(/Android [^;)]*; ([^;)]+?)(?: Build|\))/);
    if (m && m[1] !== 'K') info.model = m[1].trim();
  }
  judge(info);
  return info;
}

function judge(info) {
  const reasons = [];
  if (LITE_MODELS.some((re) => re.test(info.model))) reasons.push(`저사양 태블릿(${info.model})`);
  if (info.memory && info.memory <= 2) reasons.push(`메모리 ${info.memory}GB 이하`);
  info.autoLite = reasons.length > 0;
  info.reason = reasons.join(', ');
}

// 요즘 크롬은 UA 문자열에서 모델명을 "K" 로 가린다 → userAgentData 로 물어보고 기억해 둔다.
// 판단이 바뀌면 true (main.js 가 한 번 다시 연다)
export async function refineDevice(info) {
  try {
    if (!navigator.userAgentData || !navigator.userAgentData.getHighEntropyValues) return false;
    const h = await navigator.userAgentData.getHighEntropyValues(['model']);
    const model = (h && h.model) || '';
    if (!model || model === info.model) return false;
    try { localStorage.setItem(MODEL_KEY, model); } catch { /* 없음 */ }
    const before = info.autoLite;
    info.model = model;
    judge(info);
    return info.autoLite !== before;
  } catch { return false; }
}

export function deviceText(info, lite) {
  const parts = [
    `기기 ${info.model || '알 수 없음'}`,
    info.android && `안드로이드 ${info.android}`,
    info.chrome && `크롬 ${info.chrome}`,
    info.memory && `메모리 약 ${info.memory}GB`,
    info.cores && `코어 ${info.cores}`,
    `화면 ${info.screen} (×${info.dpr})`,
    `가벼운 모드 ${lite ? '켜짐' : '꺼짐'}${lite && info.reason ? ` (자동: ${info.reason})` : ''}`,
  ];
  return parts.filter(Boolean).join(' · ');
}
