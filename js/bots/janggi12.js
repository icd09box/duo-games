// 열두 칸 장기 컴퓨터(보통): 숨긴 정보가 없는 판이라 미리 둬 보기(3수 앞 알파베타)로 고른다.
// 평가 = 말 값(판 위·손 모두) + 자 전진·왕이 상대 끝줄에 다가감 − 내 왕을 노리는 상대 말 수. 비슷한 수끼리는 섞는다.
import G, { legalMoves, dropCells, farRow, ROWS, COLS } from '../games/janggi12.js';

const VAL = { jang: 5, sang: 4, ja: 1.5, hu: 5.5, wang: 0 };
const HAND = { jang: 4.6, sang: 3.8, ja: 1.6 };
const WIN = 10000, DEPTH = 3;

const clone = s => ({
  board: s.board.map(row => row.map(p => p && { o: p.o, p: p.p })),
  hands: [s.hands[0].slice(), s.hands[1].slice()],
  turn: s.turn, ply: s.ply, over: s.over, winner: s.winner, reason: s.reason, last: null,
});

/** 그 자리가 둘 수 있는 행동(잡는 수 먼저) */
function actions(s, seat) {
  const caps = [], quiet = [];
  for (const m of legalMoves(s, seat)) for (const to of m.to) {
    const a = { type: 'move', from: m.from, to };
    (s.board[to[0]][to[1]] ? caps : quiet).push(a);
  }
  const drops = [];
  const kinds = [...new Set(s.hands[seat])];
  if (kinds.length) for (const to of dropCells(s, seat)) for (const piece of kinds) drops.push({ type: 'drop', piece, to });
  return [...caps, ...quiet, ...drops];
}

/** (r,c)를 노리는 seat 말 수 */
function attackers(s, seat, r, c) {
  let n = 0;
  for (const m of legalMoves(s, seat)) if (m.to.some(t => t[0] === r && t[1] === c)) n++;
  return n;
}

/** seat 기준 점수 */
function evaluate(s, seat) {
  if (s.over) return s.winner === seat ? WIN : s.winner === -1 ? 0 : -WIN;
  let sc = 0;
  const kings = [null, null];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = s.board[r][c]; if (!p) continue;
    const sign = p.o === seat ? 1 : -1;
    sc += sign * VAL[p.p];
    const adv = p.o === 0 ? ROWS - 1 - r : r;       // 앞으로 나간 칸 수
    if (p.p === 'ja') sc += sign * 0.25 * adv;
    if (p.p === 'wang') { kings[p.o] = [r, c]; sc += sign * 0.3 * adv; }
  }
  for (const k of s.hands[seat]) sc += HAND[k];
  for (const k of s.hands[1 - seat]) sc -= HAND[k];
  // 왕을 노리는 말: 둘 차례인 쪽이 노리면 거의 잡히므로 크게, 아니면 조금
  for (const o of [0, 1]) {
    const k = kings[o]; if (!k) continue;
    const att = attackers(s, 1 - o, k[0], k[1]);
    if (!att) continue;
    const w = s.turn === 1 - o ? 40 : 1.2 * att;
    sc += (o === seat ? -1 : 1) * w;
  }
  // 왕이 상대 끝줄 바로 앞(들어갈 수 있는 자리)이면 조금 더
  for (const o of [0, 1]) {
    const k = kings[o]; if (!k) continue;
    if (Math.abs(k[0] - farRow(o)) === 1) sc += (o === seat ? 1 : -1) * 0.6;
  }
  return sc;
}

function search(s, depth, alpha, beta, seat, budget) {
  if (s.over || depth === 0 || budget.n <= 0) return evaluate(s, seat);
  budget.n--;
  const me = s.turn === seat;
  let best = me ? -Infinity : Infinity;
  for (const a of actions(s, s.turn)) {
    const t = clone(s);
    if (!G.act(t, s.turn, a).ok) continue;
    let v = search(t, depth - 1, alpha, beta, seat, budget);
    if (Math.abs(v) >= WIN - 100) v -= Math.sign(v) * (DEPTH - depth + 1);   // 빨리 이기고 늦게 지기
    if (me) { if (v > best) best = v; if (best > alpha) alpha = best; }
    else { if (v < best) best = v; if (best < beta) beta = best; }
    if (alpha >= beta) break;
  }
  return best === Infinity || best === -Infinity ? evaluate(s, seat) : best;
}

export default {
  perfect: true,
  cands: false,          // 화면 버튼 목록 없이 스스로 수를 만든다(엔진이 화면 따라가기를 건너뜀)
  pick(v, cands, ctx) {
    if (!v.myTurn || !ctx.state) return null;
    const s = ctx.state(), seat = ctx.seat;
    if (s.turn !== seat || s.over) return null;
    const budget = { n: 20000 };
    const scored = [];
    for (const a of actions(s, seat)) {
      const t = clone(s);
      if (!G.act(t, seat, a).ok) continue;
      let sc = t.over ? evaluate(t, seat) : search(t, DEPTH - 1, -Infinity, Infinity, seat, budget);
      sc += ctx.rnd() * 0.4;                       // 비슷한 수끼리 섞기
      scored.push({ a, sc });
    }
    if (!scored.length) return null;
    scored.sort((x, y) => y.sc - x.sc);
    return scored.map(x => x.a);
  },
};
