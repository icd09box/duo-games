// 큰 틱택토: 3×3 작은 판 9개가 3×3으로 놓인 큰 판.
// 판 번호 b(0~8)와 칸 번호 i(0~8)는 모두 왼쪽 위부터 가로로 센다(0 1 2 / 3 4 5 / 6 7 8).
// 내가 작은 판의 i번 칸에 두면 상대는 큰 판의 i번 작은 판에 둬야 한다.
// 그 작은 판이 이미 끝났으면(차지됐거나 꽉 참) 아직 안 끝난 작은 판 어디든 둘 수 있다. 첫 수는 아무 데나.
// 작은 판에서 셋을 이으면 그 판을 차지하고, 끝난 작은 판에는 더 둘 수 없다.
// 차지한 판 셋을 큰 판에서 한 줄로 이으면 승. 더 둘 곳이 없으면 무승부(차지한 판 수로 가리지 않는다).
// create의 first가 ✕로 먼저 두고, 다른 자리는 ○.
import { OK, err, other, isInt } from './util.js';

export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
/** 작은 판 상태: 아직 둘 수 있음 / 꽉 찼는데 아무도 못 이음 (0·1은 차지한 자리) */
export const OPEN = -1, FULL = 2;

/** 9칸(또는 작은 판 9개) 중 who가 셋을 이은 줄. 없으면 null */
export function lineOf(cells, who) {
  return LINES.find(l => l.every(k => cells[k] === who)) || null;
}
/** 작은 판 하나의 상태: 0·1(차지) | FULL | OPEN */
function smallStatus(cells) {
  for (const who of [0, 1]) if (lineOf(cells, who)) return who;
  return cells.every(x => x !== -1) ? FULL : OPEN;
}
/** 지금 둘 수 있는 작은 판 번호들 */
export function allowedBoards(s) {
  if (s.next >= 0 && s.small[s.next] === OPEN) return [s.next];
  return s.small.flatMap((x, b) => (x === OPEN ? [b] : []));
}
function end(s, winner, reason) { s.over = true; s.winner = winner; s.reason = reason; s.turn = null; }

export default {
  id: 'ttt9', title: '큰 틱택토', icon: '#️⃣', tagline: '작은 판 9개, 내가 둔 칸이 상대가 둘 판을 정해요', kind: '전략',
  rules: [
    '작은 틱택토 판 9개가 큰 3×3으로 놓여 있어요. 먼저 두는 사람이 ✕, 다른 사람이 ○예요.',
    '내가 작은 판의 어느 칸에 두면, 상대는 큰 판에서 그 칸 자리에 있는 작은 판에 둬야 해요.',
    '그 작은 판이 이미 끝났으면(누가 차지했거나 꽉 참) 아직 안 끝난 작은 판 어디든 둘 수 있어요. 첫 수는 아무 데나예요.',
    '작은 판에서 셋을 이으면 그 판을 차지해요. 끝난 작은 판에는 더 못 둬요.',
    '차지한 작은 판 셋을 큰 판에서 한 줄로 이으면 이겨요. 더 둘 곳이 없으면 비겨요.',
  ],
  create(rng, first) {
    return {
      first, cells: Array.from({ length: 9 }, () => Array(9).fill(-1)), small: Array(9).fill(OPEN),
      next: -1, turn: first, ply: 0, last: null, line: null, over: false, winner: null, reason: null,
    };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || typeof a !== 'object' || a.type !== 'place') return err('둘 칸을 골라 주세요.');
    if (!isInt(a.b, 0, 8) || !isInt(a.i, 0, 8)) return err('둘 칸을 골라 주세요.');
    const { b, i } = a;
    if (!allowedBoards(s).includes(b)) return err(s.small[b] !== OPEN ? '이미 끝난 작은 판이에요.' : '밝게 표시된 작은 판에 둬야 해요.');
    if (s.cells[b][i] !== -1) return err('이미 둔 칸이에요.');
    s.cells[b][i] = seat;
    s.small[b] = smallStatus(s.cells[b]);
    s.ply++;
    s.last = { seat, b, i };
    s.next = i;
    const big = s.small[b] === seat ? lineOf(s.small, seat) : null;
    if (big) { s.line = big; end(s, seat, '차지한 판 셋을 한 줄로 이었어요.'); return OK; }
    if (!allowedBoards(s).length) { end(s, -1, '더 둘 곳이 없어 비겼어요.'); return OK; }
    s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat);
    const rel = x => (x === seat ? 'me' : x === op ? 'opp' : null);
    return {
      over: s.over, myTurn: !s.over && s.turn === seat,
      iFirst: s.first === seat, myMark: s.first === seat ? 'X' : 'O', oppMark: s.first === seat ? 'O' : 'X',
      cells: s.cells.map(row => row.map(rel)),                                     // 작은 판 b의 칸 i: 'me' | 'opp' | null
      boards: s.small.map(x => (x === OPEN ? 'open' : x === FULL ? 'full' : rel(x))), // 작은 판 상태: 'open' | 'full' | 'me' | 'opp'
      allowed: s.over ? [] : allowedBoards(s),                                    // 지금 차례인 사람이 둘 수 있는 작은 판
      free: !s.over && !(s.next >= 0 && s.small[s.next] === OPEN),                // 아무 판에나 둘 수 있는지
      last: s.last && { b: s.last.b, i: s.last.i, mine: s.last.seat === seat },
      line: s.line ? s.line.slice() : null,                                       // 이긴 큰 줄(작은 판 번호 셋)
      counts: { me: s.small.filter(x => x === seat).length, opp: s.small.filter(x => x === op).length },
      ply: s.ply,
      winner: s.over ? s.winner : null, reason: s.over ? s.reason : null,
    };
  },
  result(s) { return s.over ? { winner: s.winner, reason: s.reason } : null; },
};
