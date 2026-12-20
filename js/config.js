// 외부 의존 버전 고정. 바꿀 때는 sw.js 의 MP_BASE 와 MP_CACHE 이름도 같이 바꾼다.
export const MP_VERSION = '1.3.0';
export const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
export const MP_WASM = `${MP_BASE}/wasm`;
// 모델은 저장소 안에 둔다(외부 의존·오프라인 문제를 줄이기 위해)
export const HAND_MODEL_URL = new URL('../assets/models/hand_landmarker.task', import.meta.url).href;
