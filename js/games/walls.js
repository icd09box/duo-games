// 벽 쌓기: 7×7 판. 말을 0~2칸 옮기고, 그 말이 선 칸의 한 변에 벽을 세운다.
// 벽으로 나뉜 모든 구역에 한 사람 말만 남으면 끝. 내 말만 있는 구역의 칸 수 합이 점수.
// 좌표는 [행, 열], 0행이 맨 위. 벽: hw[r][c] = (r,c)와 (r+1,c) 사이, vw[r][c] = (r,c)와 (r,c+1) 사이. 값은 null 또는 세운 자리(0|1).
import { OK, err, other, isInt, winnerByPoints } from './util.js';

export const N = 7;
export const SIDES = ['n', 's', 'w', 'e'];
const D = { n: [-1, 0], s: [1, 0], w: [0, -1], e: [0, 1] };
const START = [[[1, 1], [5, 5]], [[1, 5], [5, 1]]];
const PLACE_EACH = 2;
/** 놓기 순서(뱀 순서): 먼저, 상대, 상대, 먼저 */
const placeOrder = first => [first, other(first), other(first), first];

const cellArg = x => (Array.isArray(x) && x.length === 2 && isInt(x[0], 0, N - 1) && isInt(x[1], 0, N - 1) ? [x[0], x[1]] : null);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const grid = (rows, cols, v) => Array.from({ length: rows }, () => Array(cols).fill(v));

/** (r,c) 칸의 side 변 벽 자리 { k:'h'|'v', r, c }. 판 가장자리면 null(원래 벽) */
export function wallSlot(r, c, side) {
  if (side === 'n') return r > 0 ? { k: 'h', r: r - 1, c } : null;
  if (side === 's') return r < N - 1 ? { k: 'h', r, c } : null;
  if (side === 'w') return c > 0 ? { k: 'v', r, c: c - 1 } : null;
  return c < N - 1 ? { k: 'v', r, c } : null;
}
/** 그 변이 열려 있나(가장자리도, 세운 벽도 아님). s는 상태나 화면 데이터(hw·vw만 씀) */
export function isOpen(s, r, c, side) {
  const w = wallSlot(r, c, side);
  return !!w && (w.k === 'h' ? s.hw : s.vw)[w.r][w.c] == null;
}
export const openSides = (s, r, c) => SIDES.filter(d => isOpen(s, r, c, d));
/** 그 칸에 있는 말의 자리, 없으면 -1 */
export function ownerAt(s, r, c) {
  for (const p of [0, 1]) if (s.pieces[p].some(q => q[0] === r && q[1] === c)) return p;
  return -1;
}

/** from 말이 0~2칸 가서 벽을 세울 수 있는 곳: [{ at:[r,c], walls:['n',…] }] */
export function destinations(s, from) {
  const [r0, c0] = from, dist = grid(N, N, -1), out = [];
  dist[r0][c0] = 0;
  const q = [[r0, c0]];
  while (q.length) {
    const [r, c] = q.shift();
    const walls = openSides(s, r, c);
    if (walls.length) out.push({ at: [r, c], walls });
    if (dist[r][c] >= 2) continue;
    for (const d of walls) {
      const nr = r + D[d][0], nc = c + D[d][1];
      if (dist[nr][nc] >= 0 || ownerAt(s, nr, nc) >= 0) continue;
      dist[nr][nc] = dist[r][c] + 1;
      q.push([nr, nc]);
    }
  }
  return out;
}
/** 벽을 세울 수 있는 말이 하나라도 있나 */
export const canAct = (s, seat) => s.pieces[seat].some(p => openSides(s, p[0], p[1]).length > 0);

/** 벽으로 나뉜 구역: area[r][c] = 그 구역 주인(0|1), 두 사람 말이 섞이면 -1, 말이 없으면 null. score = 내 말만 있는 구역 칸 수 합 */
export function territory(s) {
  const seen = grid(N, N, false), area = grid(N, N, null), score = [0, 0];
  let settled = true;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (seen[r][c]) continue;
    const cells = [[r, c]]; seen[r][c] = true;
    let mask = 0;
    for (let i = 0; i < cells.length; i++) {
      const [cr, cc] = cells[i], o = ownerAt(s, cr, cc);
      if (o >= 0) mask |= 1 << o;
      for (const d of openSides(s, cr, cc)) {
        const nr = cr + D[d][0], nc = cc + D[d][1];
        if (!seen[nr][nc]) { seen[nr][nc] = true; cells.push([nr, nc]); }
      }
    }
    const who = mask === 1 ? 0 : mask === 2 ? 1 : mask === 3 ? -1 : null;
    if (who === -1) settled = false;
    if (who === 0 || who === 1) score[who] += cells.length;
    for (const [cr, cc] of cells) area[cr][cc] = who;
  }
  return { area, score, settled };
}

export default {
  id: 'walls', title: '벽 쌓기', icon: '🧱', tagline: '말을 옮기고 벽을 세워 더 넓은 땅을 차지', kind: '전략',
  rules: [
    `${N}×${N} 판에서 각자 말 4개로 해요. 2개는 처음부터 놓여 있고, 2개는 빈 칸에 더 놓아요(먼저·상대·상대·먼저 순서).`,
    '내 차례엔 말 하나를 0~2칸 옮기고(상하좌우, 꺾어도 돼요), 그 말이 선 칸의 한 변에 벽을 세워요.',
    '벽과 다른 말은 지나갈 수 없어요. 판 가장자리는 처음부터 벽이에요.',
    '벽으로 나뉜 모든 구역에 한 사람 말만 남으면 끝나요. 벽을 세울 말이 없으면 차례를 건너뛰어요.',
    '내 말만 있는 구역의 칸 수가 내 점수예요. 많은 쪽이 이겨요.',
  ],
  create(rng, first) {
    return {
      pieces: START.map(ps => ps.map(p => p.slice())),
      hw: grid(N - 1, N, null), vw: grid(N, N - 1, null),
      first, phase: 'place', placed: 0, turn: first,
      over: false, last: null, skipped: null, walls: 0,
    };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || typeof a !== 'object') return err('잘못된 요청');
    if (s.phase === 'place') {
      if (a.type !== 'place') return err('먼저 말을 놓을 차례예요.');
      const t = cellArg(a.to);
      if (!t) return err('말을 놓을 칸을 골라 주세요.');
      if (ownerAt(s, t[0], t[1]) >= 0) return err('빈 칸에만 놓을 수 있어요.');
      s.pieces[seat].push(t);
      s.placed++;
      s.last = { seat, type: 'place', from: null, to: t, wall: null };
      if (s.placed >= PLACE_EACH * 2) { s.phase = 'main'; s.turn = s.first; } else s.turn = placeOrder(s.first)[s.placed];
      return OK;
    }
    if (a.type !== 'move') return err('말을 옮기고 벽을 세워 주세요.');
    const f = cellArg(a.from), t = cellArg(a.to);
    if (!f || !t) return err('움직일 말과 갈 칸을 골라 주세요.');
    const i = s.pieces[seat].findIndex(p => same(p, f));
    if (i < 0) return err('내 말을 골라 주세요.');
    if (typeof a.wall !== 'string' || !SIDES.includes(a.wall)) return err('벽을 세울 변을 골라 주세요.');
    const d = destinations(s, f).find(x => same(x.at, t));
    if (!d) return err('그 칸으로는 못 가요.');
    if (!d.walls.includes(a.wall)) return err('거기엔 벽을 세울 수 없어요.');
    s.pieces[seat][i] = t;
    const w = wallSlot(t[0], t[1], a.wall);
    (w.k === 'h' ? s.hw : s.vw)[w.r][w.c] = seat;
    s.walls++;
    s.last = { seat, type: 'move', from: f, to: t, wall: w };
    s.skipped = null;
    if (territory(s).settled) { s.over = true; s.turn = null; return OK; }
    let next = other(seat);
    if (!canAct(s, next)) {
      if (!canAct(s, seat)) { s.over = true; s.turn = null; return OK; }
      s.skipped = next; next = seat;   // 벽을 세울 말이 없으면 건너뜀
    }
    s.turn = next;
    return OK;
  },
  view(s, seat) {
    const my = !s.over && s.turn === seat, tr = territory(s);
    const order = placeOrder(s.first).slice(s.phase === 'place' ? s.placed : 4);
    return {
      over: s.over, myTurn: my, phase: s.phase, n: N,
      turn: s.turn,                                           // 지금 차례 자리(끝나면 null)
      pieces: s.pieces.map(ps => ps.map(p => p.slice())),    // 자리별 말 위치
      hw: s.hw.map(r => r.slice()), vw: s.vw.map(r => r.slice()),
      area: tr.area, score: tr.score,                         // 구역 주인·확보한 칸 수(자리별)
      placeLeft: [order.filter(x => x === 0).length, order.filter(x => x === 1).length],
      moves: my && s.phase === 'main' ? s.pieces[seat].map(p => ({ from: p.slice(), to: destinations(s, p) })).filter(m => m.to.length) : [],
      last: s.last && { ...s.last },
      skipped: s.skipped,
    };
  },
  result(s) {
    if (!s.over) return null;
    const { score } = territory(s);
    return { winner: winnerByPoints(score), score, unit: '칸' };
  },
};
