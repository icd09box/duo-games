// 효과음: 파일 없이 Web Audio로 짧은 음을 만든다. 폰(특히 아이폰)은 사용자가 화면을 한 번 눌러야 소리가 나서
// 첫 터치 때 AudioContext를 만들고 깨운다. 끄기/켜기는 기기에 기억한다
let ctx = null;
let on = localStorage.getItem('duo-sound') !== 'off';

function wake() {
  if (!on) return;
  try {
    if (!ctx && 'AudioContext' in window) ctx = new AudioContext();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  } catch {}
}
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, wake, true);

// [주파수, 시작(초), 길이(초)] 목록, 파형, 크기
const SOUNDS = {
  move: [[[520, 0, 0.06]], 'triangle', 0.13],
  turn: [[[660, 0, 0.14], [880, 0.12, 0.2]], 'sine', 0.22],
  join: [[[523, 0, 0.12], [784, 0.1, 0.22]], 'sine', 0.2],
  start: [[[523, 0, 0.1], [659, 0.09, 0.1], [784, 0.18, 0.24]], 'triangle', 0.2],
  win: [[[523, 0, 0.12], [659, 0.11, 0.12], [784, 0.22, 0.12], [1046, 0.33, 0.4]], 'triangle', 0.22],
  lose: [[[392, 0, 0.18], [330, 0.17, 0.18], [262, 0.34, 0.4]], 'triangle', 0.2],
  draw: [[[523, 0, 0.14], [523, 0.18, 0.22]], 'sine', 0.18],
  chat: [[[880, 0, 0.06], [1175, 0.06, 0.1]], 'sine', 0.14],
};

export function sfx(name) {
  if (!on || !ctx || ctx.state !== 'running') return;
  const [notes, type, vol] = SOUNDS[name];
  try {
    const t0 = ctx.currentTime;
    for (const [f, at, dur] of notes) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + at); o.stop(t0 + at + dur + 0.02);
    }
  } catch {}
}

export const soundOn = () => on;
export function setSound(v) {
  on = v; localStorage.setItem('duo-sound', v ? 'on' : 'off');
  if (v) { wake(); sfx('move'); }
}
