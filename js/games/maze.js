// 기억의 미로: 7×7 미로의 벽은 처음엔 안 보인다. 둘 다 왼쪽 아래에서 출발해 오른쪽 위 출구에 먼저 닿으면 이긴다.
// 차례마다 1~3걸음(한 게임에 한 번은 6걸음). 벽에 부딪히면 그 벽이 나에게만 보이고 출발점으로 돌아간다.
// 알아낸 벽은 내 다음 차례 2번 동안만 보이고 다시 숨는다(그 뒤엔 기억으로). 무사히 지나간 길(통로)은 계속 보인다.
import { OK, err, other, isInt, shuffle } from './util.js';

export const N = 7, START = [6, 0], EXIT = [0, 6];
export const MAX_STEPS = 3, DOUBLE_STEPS = 6, MAX_TURNS = 60, SHOW_TURNS = 2;
const EXTRA_OPEN = 8;
export const DIRS = { n: [-1, 0], s: [1, 0], w: [0, -1], e: [0, 1] };

/** (r,c)에서 d로 한 걸음: 지나는 변 { k:'h'|'v', r, c }와 도착 칸 to. 판 밖이면 null.
 *  h[r][c] = (r,c)와 (r+1,c) 사이 가로 벽, v[r][c] = (r,c)와 (r,c+1) 사이 세로 벽 */
export function stepOf(r, c, d) {
  if (!Object.hasOwn(DIRS, d)) return null;
  const nr = r + DIRS[d][0], nc = c + DIRS[d][1];
  if (!isInt(nr, 0, N - 1) || !isInt(nc, 0, N - 1)) return null;
  const to = [nr, nc];
  if (d === 'n') return { k: 'h', r: nr, c, to };
  if (d === 's') return { k: 'h', r, c, to };
  if (d === 'w') return { k: 'v', r, c: nc, to };
  return { k: 'v', r, c, to };
}
export const edgeKey = e => `${e.k}${e.r}-${e.c}`;
export const isWall = (m, e) => (e.k === 'h' ? m.hw : m.vw)[e.r][e.c] === 1;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** 완전 미로(무작위 깊이 우선으로 만든 신장 트리) + 남은 벽 EXTRA_OPEN개를 더 터서 갈래 길 */
export function makeMaze(rng) {
  const hw = Array.from({ length: N - 1 }, () => Array(N).fill(1));
  const vw = Array.from({ length: N }, () => Array(N - 1).fill(1));
  const m = { hw, vw };
  const seen = Array.from({ length: N }, () => Array(N).fill(false));
  const stack = [START.slice()];
  seen[START[0]][START[1]] = true;
  while (stack.length) {
    const [r, c] = stack[stack.length - 1];
    const opts = Object.keys(DIRS).map(d => stepOf(r, c, d)).filter(e => e && !seen[e.to[0]][e.to[1]]);
    if (!opts.length) { stack.pop(); continue; }
    const e = opts[Math.floor(rng() * opts.length)];
    (e.k === 'h' ? hw : vw)[e.r][e.c] = 0;
    seen[e.to[0]][e.to[1]] = true;
    stack.push(e.to);
  }
  const up = [];
  hw.forEach((row, r) => row.forEach((w, c) => { if (w) up.push({ k: 'h', r, c }); }));
  vw.forEach((row, r) => row.forEach((w, c) => { if (w) up.push({ k: 'v', r, c }); }));
  for (const e of shuffle(up, rng).slice(0, EXTRA_OPEN)) (e.k === 'h' ? hw : vw)[e.r][e.c] = 0;
  return m;
}

/** 지금 그 자리 화면에 보이는 변들: 벽은 마지막으로 부딪힌 뒤 내 차례를 SHOW_TURNS번 넘기기 전까지, 통로는 늘 */
function visibleEdges(s, seat) {
  const t = s.turns[seat], out = [];
  for (const [key, at] of Object.entries(s.seen[seat])) {
    const age = t - at;
    const k = key[0], [r, c] = key.slice(1).split('-').map(Number), e = { k, r, c }, wall = isWall(s, e);
    if (wall && age >= SHOW_TURNS) continue;
    out.push({ k, r, c, wall, left: SHOW_TURNS - age, fresh: age === 0 });
  }
  return out;
}

function finish(s, winner, reason) { s.over = true; s.winner = winner; s.reason = reason; }

export default {
  id: 'maze', title: '기억의 미로', icon: '🌀', tagline: '보이지 않는 벽을 기억하며 먼저 빠져나가기', kind: '기억',
  rules: [
    `${N}×${N} 미로의 벽은 처음엔 안 보여요. 둘 다 왼쪽 아래에서 출발해 오른쪽 위 출구에 먼저 닿으면 이겨요.`,
    `번갈아 1~${MAX_STEPS}걸음 갈 길을 정해 보내요. 두 말은 같은 미로를 따로 달리고, 서로 위치는 보여요.`,
    '가다가 벽(또는 판 끝)에 부딪히면 그 벽이 나에게만 보이고 출발점으로 돌아가요. 상대는 부딪혔다는 것만 알아요.',
    `알아낸 벽은 내 다음 차례 ${SHOW_TURNS}번 동안만 보이고 다시 숨어요. 무사히 지나간 길은 계속 보여요. 벽을 기억하세요!`,
    `한 게임에 한 번 "두 배 기회"로 ${DOUBLE_STEPS}걸음까지 갈 수 있어요.`,
    `각자 ${MAX_TURNS}차례가 지나도 아무도 못 빠져나가면 비겨요.`,
  ],
  create(rng, first) {
    const m = makeMaze(rng);
    return {
      hw: m.hw, vw: m.vw, first, turn: first,
      pos: [START.slice(), START.slice()], turns: [0, 0], dblUsed: [false, false],
      seen: [{}, {}],                // 자리별 알아낸 변 → 마지막으로 알아낸 차례 번호
      last: [null, null],            // 자리별 지난 차례 결과
      lastSeat: null,                // 가장 최근에 움직인 자리
      over: false, winner: null, reason: '',
    };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type !== 'move') return err('알 수 없는 행동이에요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    const dirs = a.dirs;
    if (!Array.isArray(dirs) || dirs.length < 1 || dirs.length > DOUBLE_STEPS || !dirs.every(d => typeof d === 'string' && Object.hasOwn(DIRS, d))) {
      return err(`갈 방향을 1~${MAX_STEPS}걸음 골라 주세요.`);
    }
    // 4걸음부터는 두 배 기회(한 게임에 한 번). 3걸음 이하면 double을 붙여도 기회를 안 쓴다.
    const useDouble = dirs.length > MAX_STEPS;
    if (useDouble) {
      if (a.double !== true) return err(`${MAX_STEPS}걸음까지만 갈 수 있어요. 더 가려면 두 배 기회를 켜 주세요.`);
      if (s.dblUsed[seat]) return err('두 배 기회는 이미 썼어요.');
      s.dblUsed[seat] = true;
    }
    const idx = ++s.turns[seat], from = s.pos[seat].slice();
    let [r, c] = from, steps = 0, hit = null, exited = false;
    for (const d of dirs) {
      const e = stepOf(r, c, d);
      if (!e) { hit = { edge: true }; break; }                 // 판 끝: 새로 알 건 없음
      s.seen[seat][edgeKey(e)] = idx;
      if (isWall(s, e)) { hit = { k: e.k, r: e.r, c: e.c }; break; }
      [r, c] = e.to; steps++;
      if (same([r, c], EXIT)) { exited = true; break; }
    }
    s.pos[seat] = hit ? START.slice() : [r, c];
    s.lastSeat = seat;
    s.last[seat] = { turn: idx, dirs: dirs.slice(0, steps + (hit ? 1 : 0)), planned: dirs.length, steps, hit, stop: [r, c], from, double: useDouble, exited };
    if (exited) finish(s, seat, `${idx}번째 차례에 출구에 먼저 닿았어요.`);
    else if (s.turns[0] >= MAX_TURNS && s.turns[1] >= MAX_TURNS) finish(s, -1, `${MAX_TURNS}차례가 지나도 아무도 못 빠져나갔어요.`);
    else s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), vis = visibleEdges(s, seat), ml = s.last[seat], ol = s.last[op];
    return {
      over: s.over, myTurn: !s.over && s.turn === seat,
      n: N, start: START.slice(), exit: EXIT.slice(),
      me: s.pos[seat].slice(), opp: s.pos[op].slice(),
      myTurns: s.turns[seat], oppTurns: s.turns[op], maxTurns: MAX_TURNS,
      maxSteps: MAX_STEPS, doubleSteps: DOUBLE_STEPS,
      myDouble: !s.dblUsed[seat], oppDouble: !s.dblUsed[op],   // 두 배 기회가 남았는지
      // 내가 알아낸 벽 중 지금 보이는 것. left = 앞으로 보일 내 차례 수(2·1), fresh = 방금 부딪힘
      walls: vis.filter(e => e.wall).map(({ k, r, c, left, fresh }) => ({ k, r, c, left, fresh })),
      paths: vis.filter(e => !e.wall).map(({ k, r, c }) => ({ k, r, c })),   // 무사히 지나간 길(늘 보임)
      myLast: ml && { dirs: ml.dirs.slice(), steps: ml.steps, hit: ml.hit ? (ml.hit.edge ? 'edge' : 'wall') : null, stop: ml.stop.slice(), double: ml.double, exited: ml.exited },
      oppLast: ol && { hit: !!ol.hit, double: ol.double, exited: ol.exited },   // 어느 벽인지·어디서 멈췄는지는 숨김
      lastMover: s.lastSeat == null ? null : s.lastSeat === seat ? 'me' : 'opp',
      maze: s.over ? { hw: s.hw.map(x => x.slice()), vw: s.vw.map(x => x.slice()) } : null,   // 끝나면 미로 공개
      reason: s.over ? s.reason : '',
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: s.reason };
  },
};
