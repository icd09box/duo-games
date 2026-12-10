// 눈치 윷놀이: 점 29개 윷판(바깥 20점 + 대각선 지름길 9점)에서 말 2개씩. 2개를 먼저 내보내면 이긴다.
// 던질 때마다 두 사람이 자기 윷가락 2개(백도 가락 1 + 보통 가락 1)의 면(배/등)을 몰래 정해 내고,
// 둘 다 내면 4가락을 합쳐 결과가 나온다. 말을 옮기는 쪽은 큰 수를, 상대는 작은 수·백도를 노린다.
// 결과는 바로 쓴다(모아 두지 않음). 움직일 수 있는 말이 하나뿐이면 자동으로 옮긴다.
import { OK, err, other, isSeat, isInt } from './util.js';

export const MAX_THROWS = 120, PIECES = 2, SIZE = 29, CENTER = 22;
export const START = -1;   // 아직 판에 안 나온 말(출발 전)
export const OUT = -2;     // 도착점에 닿거나 지나서 난 말

// 점 번호
//   바깥 0~19: 0 = 오른쪽 아래 출발·도착점. 시계 반대 방향으로 센다
//     (오른쪽 변 위로 1~4 → 5 오른쪽 위 모서리 → 윗변 왼쪽으로 6~9 → 10 왼쪽 위 모서리
//      → 왼쪽 변 아래로 11~14 → 15 왼쪽 아래 모서리 → 아랫변 오른쪽으로 16~19)
//   지름길 20~28: 20·21 = 오른쪽 위 모서리→가운데, 22 = 가운데, 23·24 = 가운데→왼쪽 아래 모서리,
//     25·26 = 왼쪽 위 모서리→가운데, 27·28 = 가운데→도착점
// POS = 화면 좌표(0~30 격자의 [x, y], y는 아래로). 바깥은 6칸 간격, 대각선은 모서리~가운데를 3등분
export const POS = [
  [30, 30], [30, 24], [30, 18], [30, 12], [30, 6],
  [30, 0], [24, 0], [18, 0], [12, 0], [6, 0],
  [0, 0], [0, 6], [0, 12], [0, 18], [0, 24],
  [0, 30], [6, 30], [12, 30], [18, 30], [24, 30],
  [25, 5], [20, 10], [15, 15], [10, 20], [5, 25],
  [5, 5], [10, 10], [20, 20], [25, 25],
];
/** 모서리·가운데(멈추면 지름길로 들어가는 점과 출발점) — 화면에서 크게 그린다 */
export const BIG = [0, 5, 10, 15, CENTER];

// 길 표: 맨 앞 점에서 출발해 한 칸씩 가는 순서. 마지막 0 = 도착점(닿거나 지나가면 남)
export const LANES = {
  outer: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 0], // 바깥길(0 = 출발점)
  mo: [5, 20, 21, CENTER, 23, 24, 15, 16, 17, 18, 19, 0],   // 오른쪽 위 모서리에 멈췄을 때: 가운데를 지나쳐 왼쪽 아래 모서리로
  dwi: [10, 25, 26, CENTER, 27, 28, 0],                      // 왼쪽 위 모서리에 멈췄을 때: 가운데를 지나 도착점으로
  bang: [CENTER, 27, 28, 0],                                 // 가운데에 멈췄을 때: 도착점 쪽으로
};
/** 점 p에 멈춰 있던 말이 다음에 갈 길(맨 앞 = p). 출발 전 말은 LANES.outer */
export const ROUTE = POS.map((_, p) => {
  if (p === 5) return LANES.mo;
  if (p === 10) return LANES.dwi;
  if (p === CENTER) return LANES.bang;
  if (p >= 20 && p <= 24) return LANES.mo.slice(LANES.mo.indexOf(p));
  if (p >= 25) return LANES.dwi.slice(LANES.dwi.indexOf(p));
  return LANES.outer.slice(p);
});
// 백도(1칸 뒤로) 표. 1에서 백도면 출발 전으로 돌아간다.
// 가운데(22)는 남은 거리가 1칸만 늘게 왼쪽 위 지름길 칸(26)으로, 왼쪽 아래 모서리(15)는 바깥길(14)로 돌아간다.
// 0은 말이 머무르지 않는 점이라 쓰이지 않는다.
export const BACK = [
  19, START, 1, 2, 3, 4, 5, 6, 7, 8,
  9, 10, 11, 12, 13, 14, 15, 16, 17, 18,
  5, 20, 26, CENTER, 23, 10, 25, CENTER, 27,
];

/** p(출발 전이면 START)에서 steps칸(백도는 −1) 간 곳: 판 위 점, 난 말이면 OUT, 출발 전으로 돌아가면 START */
export function dest(p, steps) {
  if (steps < 0) return p >= 0 ? BACK[p] : START;
  const r = p === START ? LANES.outer : ROUTE[p];
  return steps >= r.length - 1 ? OUT : r[steps];
}

// 배 개수 → 결과(배 1개는 그게 백도 가락이면 백도)
const NAME = ['모', '도', '개', '걸', '윷'], STEPS = [5, 1, 2, 3, 4];
/** flat = [자리0, 자리1], 자리마다 [백도 가락이 배인지, 보통 가락이 배인지] → { name, steps, extra(한 번 더) } */
export function rollOf(flat) {
  const all = [...flat[0], ...flat[1]], k = all.filter(Boolean).length;
  if (k === 1 && (flat[0][0] || flat[1][0])) return { name: '백도', steps: -1, extra: false };
  return { name: NAME[k], steps: STEPS[k], extra: k === 0 || k === 4 };
}

/** seat가 steps칸으로 옮길 수 있는 말 묶음: [{ from, to, pieces, cap(잡는 상대 말 수), stack(내 말과 업힘) }]
 *  판 위 같은 점의 내 말은 업혀서 같이 움직이고, 출발 전 말은 하나씩 나온다. 백도는 판 위 말만 */
export function movesFor(pcs, seat, steps) {
  const mine = pcs[seat], theirs = pcs[other(seat)], out = [], seen = [];
  mine.forEach((p, i) => {
    if (p === OUT || seen.includes(p) || (p === START && steps < 0)) return;
    seen.push(p);
    const pieces = p === START ? [i] : mine.map((q, j) => (q === p ? j : -1)).filter(j => j >= 0);
    const to = dest(p, steps), onBoard = to >= 0;
    out.push({
      from: p, to, pieces,
      cap: onBoard ? theirs.filter(q => q === to).length : 0,
      stack: onBoard && mine.some((q, j) => q === to && !pieces.includes(j)),
    });
  });
  return out;
}

function finish(s, winner, reason) {
  s.over = true; s.winner = winner; s.reason = reason; s.stage = 'over'; s.roll = null; s.picks = [null, null];
  return OK;
}
/** 던지기 한 번이 끝남: 한 번 더가 아니면 차례를 넘기고, 던지기 수가 다 찼으면 비김 */
function endThrow(s, extra) {
  s.stage = 'throw'; s.roll = null; s.picks = [null, null];
  if (!extra) s.turn = other(s.turn);
  if (s.throws >= MAX_THROWS) return finish(s, -1, `던지기 ${MAX_THROWS}번 안에 승부가 안 나서 비겼어요.`);
  return OK;
}
/** 고른 말 묶음을 옮긴다: 상대 말이 있으면 잡아서 출발 전으로, 윷·모·잡기면 한 번 더(겹쳐도 한 번) */
function apply(s, o, auto) {
  const me = s.turn, op = other(me), r = s.roll;
  for (const i of o.pieces) s.pcs[me][i] = o.to;
  if (o.to >= 0) s.pcs[op] = s.pcs[op].map(q => (q === o.to ? START : q));
  const extra = r.extra || o.cap > 0;
  s.log.push({ n: r.n, mover: me, flat: r.flat, name: r.name, steps: r.steps, from: o.from, to: o.to, moved: o.pieces.length, cap: o.cap, stack: o.stack, extra, auto, pass: false });
  if (s.pcs[me].every(q => q === OUT)) return finish(s, me, `말 ${PIECES}개를 먼저 내보냈어요.`);
  return endThrow(s, extra);
}
/** 둘 다 냈으면 공개: 움직일 말이 없으면(판 위에 말이 없는데 백도) 넘어가고, 하나뿐이면 자동으로 옮긴다 */
function reveal(s) {
  s.throws++;
  const flat = [s.picks[0], s.picks[1]], r = rollOf(flat);
  s.picks = [null, null];
  s.roll = { n: s.throws, flat, name: r.name, steps: r.steps, extra: r.extra };
  const opts = movesFor(s.pcs, s.turn, r.steps);
  if (!opts.length) {
    s.log.push({ n: s.throws, mover: s.turn, flat, name: r.name, steps: r.steps, from: null, to: null, moved: 0, cap: 0, stack: false, extra: false, auto: true, pass: true });
    return endThrow(s, false);
  }
  if (opts.length === 1) return apply(s, opts[0], true);
  s.stage = 'move';
  return OK;
}

const sticksView = (flat, seat) => ({ mine: flat[seat].slice(), opp: flat[other(seat)].slice() });
const logView = (e, seat) => ({
  n: e.n, mine: e.mover === seat, sticks: sticksView(e.flat, seat), name: e.name, steps: e.steps,
  from: e.from, to: e.to, moved: e.moved, cap: e.cap, stack: e.stack, extra: e.extra, auto: e.auto, pass: e.pass,
});
const isFaces = f => Array.isArray(f) && f.length === 2 && f.every(x => typeof x === 'boolean');

export default {
  id: 'yut', title: '눈치 윷놀이', icon: '🥢', tagline: '윷가락 면을 둘이 몰래 고르는 눈치 윷놀이', kind: '전략',
  rules: [
    `각자 말 ${PIECES}개를 오른쪽 아래 출발점에서 시계 반대 방향으로 돌려요. ${PIECES}개를 먼저 내보내면 이겨요(도착점에 닿거나 지나가면 나요).`,
    '던질 때마다 둘 다 자기 윷가락 2개(백도 가락·보통 가락)를 배(평평한 면)나 등(둥근 면)으로 몰래 정해 내요. 둘 다 내면 4개를 합쳐요.',
    '배 1개 도 · 2개 개 · 3개 걸 · 4개 윷(한 번 더) · 0개 모(한 번 더). 배 1개가 백도 가락이면 백도(1칸 뒤로)예요.',
    '가는 사람은 큰 수를, 막는 사람은 작은 수·백도를 노려요. 결과는 바로 쓰고, 옮길 말이 하나뿐이면 자동으로 옮겨요.',
    '모서리·가운데에 멈추면 지름길로 가요. 내 말끼리 만나면 업혀 같이 다니고, 상대 말 칸에 멈추면 잡아서 출발로 보내고 한 번 더 던져요(윷·모와 겹쳐도 한 번).',
    `판 위에 말이 없을 때 백도는 넘어가고, 첫 칸에서 백도면 출발로 돌아가요. 던지기 ${MAX_THROWS}번 안에 못 끝나면 비겨요.`,
  ],
  create(rng, first) {
    return {
      pcs: [Array(PIECES).fill(START), Array(PIECES).fill(START)],
      turn: first,          // 이번 던지기에서 말을 옮기는 자리
      stage: 'throw',       // throw(둘 다 면 고르기) | move(옮길 말 고르기) | over
      picks: [null, null],  // 몰래 낸 면 [백도 가락 배?, 보통 가락 배?] — 둘 다 내기 전엔 상대에게 안 보임
      roll: null,           // 공개된 이번 던지기(말 고르는 중)
      throws: 0, log: [], over: false, winner: null, reason: null,
    };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (!isSeat(seat)) return err('자리가 없어요.');
    if (s.over) return err('끝난 게임이에요.');
    if (a.type === 'throw') {
      if (s.stage !== 'throw') return err('지금은 말을 옮길 차례예요.');
      if (s.picks[seat]) return err('이미 냈어요. 상대를 기다려 주세요.');
      if (!isFaces(a.flat)) return err('윷가락 두 개의 면(배/등)을 정해 주세요.');
      s.picks[seat] = a.flat.slice();
      return s.picks[other(seat)] ? reveal(s) : OK;
    }
    if (a.type === 'move') {
      if (s.stage !== 'move') return err('먼저 윷가락을 내 주세요.');
      if (seat !== s.turn) return err('상대가 말을 옮길 차례예요.');
      if (!isInt(a.from, START, SIZE - 1)) return err('옮길 말을 골라 주세요.');
      const o = movesFor(s.pcs, seat, s.roll.steps).find(m => m.from === a.from);
      if (!o) return err('그 말은 움직일 수 없어요.');
      return apply(s, o, false);
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat), moving = !s.over && s.stage === 'move' && s.turn === seat;
    const opts = moving ? movesFor(s.pcs, seat, s.roll.steps) : [];
    const last = s.log.length ? s.log[s.log.length - 1] : null;
    return {
      over: s.over,
      myTurn: !s.over && (s.stage === 'throw' ? !s.picks[seat] : s.turn === seat),
      stage: s.over ? 'over' : s.stage,
      iMove: s.turn === seat,
      throwNo: !s.over && s.stage === 'throw' ? s.throws + 1 : s.throws,
      maxThrows: MAX_THROWS,
      mine: s.pcs[seat].slice(), opp: s.pcs[op].slice(),
      myPick: s.picks[seat] ? s.picks[seat].slice() : null,
      oppPicked: !!s.picks[op],
      roll: !s.over && s.stage === 'move' && s.roll
        ? { n: s.roll.n, name: s.roll.name, steps: s.roll.steps, extra: s.roll.extra, sticks: sticksView(s.roll.flat, seat) } : null,
      options: opts.map(o => ({ from: o.from, to: o.to, pieces: o.pieces.slice(), cap: o.cap, stack: o.stack })),
      last: last ? logView(last, seat) : null,
      log: s.log.slice(-12).reverse().map(e => logView(e, seat)),
      reason: s.over ? s.reason : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: [0, 1].map(p => s.pcs[p].filter(q => q === OUT).length), unit: '나간 말', reason: s.reason };
  },
};
