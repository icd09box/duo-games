// 개발용 미리보기: 연결 없이 한 브라우저에서 두 자리를 다 두고, 방장(자리 0) 화면을 그대로 보여 준다.
// 주소: ?preview=<게임 id>&steps=<무작위로 둘 행동 수, 기본 12>&seed=<수>, 대기방은 ?preview=lobby&pick=<게임 id>
// 화면 배치(스크롤·두 칸 나누기)를 headless 크롬 캡처로 확인하려고 만들었다. 평소 화면에는 영향이 없다.
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { RENDER } from './games.js';

function seeded(seed) {
  let x = (seed >>> 0) || 1;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
}

/** 화면 버튼을 무작위로 눌러 행동 하나를 만든다(앱의 data-send·data-local·data-send-local 규칙 그대로) */
function tryAct(room, id, seat, local, rnd) {
  const div = document.createElement('div');
  for (let k = 0; k < 40; k++) {
    const v = room.viewFor(seat);
    if (!v.game) return false;
    div.innerHTML = RENDER[id](v.game, { me: seat, meName: seat ? '상대' : '나', oppName: seat ? '나' : '상대', local });
    const els = [...div.querySelectorAll('[data-send],[data-local],[data-send-local]')].filter(e => !e.disabled);
    if (!els.length) return false;
    const sends = els.filter(e => !e.dataset.local);
    const pool = sends.length && rnd() < 0.6 ? sends : els;
    const el = pool[Math.floor(rnd() * pool.length)];
    if (el.dataset.local) { Object.assign(local, JSON.parse(el.dataset.local)); continue; }
    const a = JSON.parse(el.dataset.send || el.dataset.sendLocal);
    let ok = true;
    if (el.dataset.sendLocal) for (const [key, val] of Object.entries(a)) {
      if (typeof val === 'string' && val.startsWith('$')) { const got = local[val.slice(1)]; if (got == null) ok = false; else a[key] = got; }
    }
    if (!ok) continue;
    const r = room.act(seat, a);
    if (r && r.ok) { for (const key of Object.keys(local)) delete local[key]; return true; }
  }
  return false;
}

export function startPreview(params, { onRoom, setSession }) {
  const id = params.get('preview');
  if (id !== 'lobby' && !GAMES[id]) return;
  const rnd = seeded(Number(params.get('seed')) || 7);
  const steps = Math.min(Number(params.get('steps')) || 12, 2000);
  let live = false;
  const room = new Room((seat, msg) => { if (live && seat === 0) onRoom(msg); }, { rng: rnd });
  room.addHost('나'); room.join('상대', 'preview');
  if (id === 'lobby') {   // 대기방 보기: ?preview=lobby&pick=<게임 id>
    if (GAMES[params.get('pick')]) room.act(0, { type: 'select', id: params.get('pick') });
    setSession({ dispatch: a => room.act(0, a), destroy() {} });
    live = true; onRoom(room.viewFor(0));
    document.title = `H=${document.documentElement.scrollHeight} VH=${window.innerHeight}`;
    return;
  }
  room.act(0, { type: 'select', id }); room.act(0, { type: 'start' });
  const locals = [{}, {}];
  for (let i = 0; i < steps && room.phase === 'playing'; i++) {
    const turn = [0, 1].filter(s => room.viewFor(s).game?.myTurn);
    const order = (turn.length ? turn : [0, 1]).sort(() => rnd() - 0.5);
    if (!order.some(s => tryAct(room, id, s, locals[s], rnd))) break;
  }
  setSession({ dispatch: a => room.act(0, a), destroy() {} });
  live = true;
  onRoom(room.viewFor(0));
  // 캡처 확인용: 문서 높이와 화면 높이를 제목에 적어 둔다
  const doc = document.documentElement;
  document.title = `H=${doc.scrollHeight} VH=${window.innerHeight} W=${doc.scrollWidth} VW=${window.innerWidth}`;
}
