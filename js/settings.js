// 부모 설정: 톱니를 3초 동안 길게 눌러야 열린다. localStorage 에 저장(try/catch).

const KEY = 'dino-coloring.settings.v1';
const HOLD_MS = 3000;

export const DEFAULTS = {
  inputMode: 'both',        // both | pen | touch
  brushSize: 28,            // 공룡 좌표 단위(그림 폭 1000 기준)
  clipInside: true,         // 선 밖으로 안 나가기
  defaultTool: 'brush',     // brush | fill
  sound: true,
  voice: true,
  camera: false,            // 카메라 손 인식 사용
  cameraTrigger: 'auto',    // auto(손바닥+펜 쥐기) | palm(손바닥 펴기) | index(검지) | grip(펜 쥐기)
  cameraPreview: true,
  camMargin: 0.15,          // 카메라 프레임의 15%~85% 를 화면 전체로
  gripThumbIndex: 0.5,      // 펜 쥐기: 엄지–검지 거리 / 손 크기 임계값 (3D 기준)
  gripMiddle: 0.7,          // 펜 쥐기: 중지 끝 – 엄지·검지 중점 거리 / 손 크기 임계값 (3D 기준)
  autoNext: true,           // 다 칠하면 "잘했어요" + 다음 공룡
  completeAt: 0.85,         // 공룡 안쪽이 이만큼 칠해지면 다 칠한 것으로 본다
  showProgress: true,       // 그림 아래 칠한 정도(막대 + %) 표시
  clapInput: 'both',        // 별을 잡아라: both(별 가까이에서 박수 동작 + 소리) | camera(동작만) | touch
  clapSensitivity: 0.5,     // 별을 잡아라: 소리 박수 민감도 0~1
  grabCatch: true,
  bubbleCamera: true,       // 비눗방울: 카메라로 손을 대서 터뜨리기
  showStarGame: false,      // 첫 화면에 '별을 잡아라' 보이기 (숨김)          // 별을 잡아라: 편 손을 별에 대고 꽉 쥐어도 잡힌다
  strokeOrder: true,        // 한글: 획순대로 쓰기 (지금 획만 칠해지고 시작점·화살표 안내)
  liteMode: 'auto',         // 가벼운 모드(터치로 색칠만): auto(저사양 기기면 켬) | on | off
  debug: false,
};

export function loadSettings() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch { saved = {}; }
  const s = { ...DEFAULTS };
  // v8: 펜 쥐기 거리를 3D 로 재게 바뀌어서, 예전(2D) 임계값은 버리고 새 기본값을 쓴다
  if ((saved.rev || 0) < 8) { delete saved.gripThumbIndex; delete saved.gripMiddle; }
  if (saved.clapInput === 'mic') saved.clapInput = 'both'; // v0.14: 소리만으로는 잡지 않는다
  for (const k of Object.keys(DEFAULTS)) {
    if (k in saved && typeof saved[k] === typeof DEFAULTS[k]) s[k] = saved[k];
  }
  return s;
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, rev: 8 })); } catch { /* 저장 못 해도 계속 */ }
}

const ROWS = [
  { key: 'liteMode', label: '가벼운 모드 (터치로 색칠만)', hint: '느린 태블릿용이에요. 카메라·마이크를 쓰지 않고, 첫 화면에 색칠놀이와 한글만 나와요. 바꾸면 앱이 다시 열려요', type: 'seg', options: [['auto', '자동'], ['on', '켜기'], ['off', '끄기']] },
  { key: 'inputMode', label: '입력 방식', type: 'seg', options: [['both', '펜 + 손가락'], ['pen', '펜만'], ['touch', '손가락만']] },
  { key: 'defaultTool', label: '처음 도구', type: 'seg', options: [['brush', '붓'], ['fill', '톡 채우기']] },
  { key: 'brushSize', label: '붓 굵기', type: 'range', min: 10, max: 70, step: 2, fmt: (v) => v },
  { key: 'clipInside', label: '선 밖으로 안 나가기', hint: '켜면 공룡 안쪽만 칠해져요', type: 'toggle' },
  { key: 'autoNext', label: '다 칠하면 "잘했어요" + 다음 공룡', type: 'toggle' },
  { key: 'completeAt', label: '다 칠한 기준', hint: '공룡 안쪽이 이만큼 칠해지면 다 칠한 것으로 봐요 (아래 상태에 지금 칠한 정도가 나와요)', type: 'range', min: 0.5, max: 1.0, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'showProgress', label: '칠한 정도 표시', hint: '그림 아래에 작은 막대와 % 로 보여 줘요', type: 'toggle' },
  { key: 'strokeOrder', label: '한글: 획순대로 쓰기', hint: '글자가 나오면 쓰는 순서를 먼저 보여 주고, 1획부터 차례로 칠해요 (차례가 아닌 획은 안 칠해져요)', type: 'toggle' },
  { key: 'sound', label: '효과음', type: 'toggle' },
  { key: 'voice', label: '음성 (색 이름, 칭찬)', type: 'toggle' },
  { cam: true, key: 'camera', label: '카메라로 공중에서 칠하기', hint: '전면 카메라 영상은 이 기기 안에서만 처리돼요', type: 'toggle' },
  { cam: true, key: 'cameraTrigger', label: '카메라 칠하기 방법', type: 'seg', options: [['auto', '손바닥 + 펜 쥐기'], ['palm', '손바닥 펴기'], ['grip', '펜 쥐기'], ['index', '검지 펴기']] },
  { cam: true, key: 'cameraPreview', label: '카메라 미리보기', type: 'toggle' },
  { cam: true, key: 'camMargin', label: '카메라 범위', hint: '값이 클수록 팔을 조금만 움직여도 화면 끝까지 닿아요', type: 'range', min: 0, max: 0.3, step: 0.01, fmt: (v) => `${Math.round(v * 100)}–${Math.round(100 - v * 100)}%` },
  { cam: true, key: 'gripThumbIndex', label: '펜 쥐기: 엄지–검지 거리', hint: '디버그 화면의 d48 값이 이보다 작으면 쥔 것으로 봐요', type: 'range', min: 0.15, max: 1.0, step: 0.01, fmt: (v) => v.toFixed(2) },
  { cam: true, key: 'gripMiddle', label: '펜 쥐기: 중지 거리', hint: '디버그 화면의 d12 값이 이보다 작거나, 중지가 접혀 있으면 OK', type: 'range', min: 0.2, max: 1.2, step: 0.01, fmt: (v) => v.toFixed(2) },
  { cam: true, key: 'bubbleCamera', label: '비눗방울: 카메라로 손 대서 터뜨리기', hint: '손가락·주먹·손바닥 어디든 비눗방울에 닿으면 터져요. 끄면 터치로만 터뜨려요', type: 'toggle' },
  { cam: true, key: 'showStarGame', label: "첫 화면에 '별을 잡아라' 보이기", hint: '숨겨 둔 놀이예요. 켜면 첫 화면에 별 아이콘이 생겨요', type: 'toggle' },
  { cam: true, key: 'clapInput', label: '별을 잡아라: 박수 알아듣기', hint: '두 손을 별 가까이 가져가서 박수를 쳐야 잡혀요. "소리 + 동작"은 박수 소리도 같이 나야 해요. 별은 손가락으로 톡 눌러도 잡혀요', type: 'seg', options: [['both', '소리 + 동작'], ['camera', '동작만'], ['touch', '터치만']] },
  { cam: true, key: 'grabCatch', label: '별을 잡아라: 손으로 꽉 쥐어 잡기', hint: '손을 편 채로 별에 대고 주먹을 쥐면 잡혀요 (카메라)', type: 'toggle' },
  { cam: true, key: 'clapSensitivity', label: '별을 잡아라: 소리 민감도', hint: '박수를 쳐도 안 잡히면 올리고, 말소리에도 잡히면 내려요 (별 화면에서 아래 상태에 소리 크기가 나와요)', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { cam: true, key: 'debug', label: '디버그 화면 (손 인식 튜닝)', type: 'toggle' },
];

export class ParentPanel {
  /**
   * @param {object} settings  변경 가능한 설정 객체
   * @param {(key:string)=>void} onChange
   * @param {{savePNG:Function, clearAll:Function, status:()=>string}} actions
   * @param {{lite?:boolean}} [opts]
   */
  constructor(settings, onChange, actions, { lite = false } = {}) {
    this.s = settings;
    this.lite = lite;   // 가벼운 모드에서는 카메라·마이크 관련 설정을 숨긴다
    this.onChange = onChange;
    this.actions = actions;
    this.root = document.getElementById('settings');
    this.body = document.getElementById('settings-body');
    this.gear = document.getElementById('gear');
    this.ring = this.gear.querySelector('.ring');
    this.isOpen = false;
    this.build();
    this.bindGear();
    document.getElementById('settings-close').addEventListener('click', () => this.close());
    this.root.addEventListener('pointerdown', (e) => { if (e.target === this.root) this.close(); });
  }

  bindGear() {
    let start = 0, raf = 0, id = null;
    const reset = () => {
      cancelAnimationFrame(raf);
      id = null;
      this.gear.classList.remove('pressing');
      this.ring.style.strokeDashoffset = '132';
    };
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / HOLD_MS);
      this.ring.style.strokeDashoffset = String(132 * (1 - t));
      if (t >= 1) {
        reset();
        try { navigator.vibrate?.(40); } catch { /* 없음 */ }
        this.open();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    this.gear.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (id !== null) return;
      id = e.pointerId;
      try { this.gear.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
      start = performance.now();
      this.gear.classList.add('pressing');
      raf = requestAnimationFrame(tick);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.gear.addEventListener(t, (e) => { if (e.pointerId === id) reset(); });
    }
  }

  build() {
    this.body.innerHTML = '';
    for (const row of ROWS) {
      if (row.cam && this.lite) continue;
      const el = document.createElement('div');
      el.className = 'row';
      const lab = document.createElement('div');
      lab.className = 'label';
      lab.textContent = row.label;
      if (row.hint) {
        const sm = document.createElement('small');
        sm.textContent = row.hint;
        lab.appendChild(sm);
      }
      el.appendChild(lab);

      if (row.type === 'seg') {
        const seg = document.createElement('div');
        seg.className = 'seg';
        for (const [v, t] of row.options) {
          const b = document.createElement('button');
          b.textContent = t;
          b.classList.toggle('on', this.s[row.key] === v);
          b.addEventListener('click', () => {
            this.set(row.key, v);
            seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
          });
          seg.appendChild(b);
        }
        el.appendChild(seg);
      } else if (row.type === 'toggle') {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!this.s[row.key];
        cb.setAttribute('aria-label', row.label);
        cb.addEventListener('change', () => this.set(row.key, cb.checked));
        el.appendChild(cb);
      } else if (row.type === 'range') {
        const wrap = document.createElement('div');
        wrap.style.display = 'flex';
        wrap.style.alignItems = 'center';
        wrap.style.gap = '8px';
        const r = document.createElement('input');
        r.type = 'range';
        r.min = row.min; r.max = row.max; r.step = row.step;
        r.value = this.s[row.key];
        r.setAttribute('aria-label', row.label);
        const val = document.createElement('span');
        val.className = 'val';
        val.textContent = row.fmt(this.s[row.key]);
        r.addEventListener('input', () => {
          const v = Number(r.value);
          val.textContent = row.fmt(v);
          this.set(row.key, v);
        });
        wrap.append(r, val);
        el.appendChild(wrap);
      }
      this.body.appendChild(el);
    }

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'status';
    this.body.appendChild(this.statusEl);

    const act = document.createElement('div');
    act.className = 'actions';
    const save = document.createElement('button');
    save.textContent = '그림 PNG로 저장';
    save.addEventListener('click', () => this.actions.savePNG());
    const clear = document.createElement('button');
    clear.className = 'danger';
    clear.textContent = '전체 지우기';
    clear.addEventListener('click', () => { this.actions.clearAll(); this.close(); });
    act.append(save, clear);
    this.body.appendChild(act);

    const note = document.createElement('p');
    note.className = 'note';
    note.textContent = '설정은 이 기기(브라우저)에만 저장돼요. 카메라 영상과 마이크 소리는 기기 밖으로 나가지 않고, 외부 분석·추적 코드는 없어요. 톱니를 3초 동안 누르면 이 화면이 열려요.';
    this.body.appendChild(note);
  }

  set(key, value) {
    this.s[key] = value;
    saveSettings(this.s);
    this.onChange(key);
  }

  setStatus(text) { if (this.statusEl) this.statusEl.textContent = text || ''; }

  open() {
    this.isOpen = true;
    this.root.hidden = false;
    this.setStatus(this.actions.status?.() || '');
    this.onChange('__open');
  }

  close() {
    this.isOpen = false;
    this.root.hidden = true;
    this.onChange('__close');
  }
}
