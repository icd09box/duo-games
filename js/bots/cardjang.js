// 이동 카드 장기 컴퓨터(보통): 상대 손패가 숨겨져 있어 화면 데이터(view)만 쓴다(perfect: false).
// 상대 손패는 "상대 버린 더미에 없는 카드(oppPool)" 중 손패 장수만큼이라고 보고, 가능한 손패 조합을 모두 세어
// 내 수 뒤에 상대가 얻을 수 있는 것(왕 잡기·★ 들어가기·졸 잡기)의 기대값을 뺀다.
// 바로 이기는 수는 바로 두고, 남은 카드로 상대 왕을 노리는 수·왕을 목표 칸 쪽으로 보내는 수에 조금 더 준다.
import { CARDS, cardTargets } from '../games/cardjang.js';

const N = 5, WIN = 1000, PAWN = 3;

const toBoard = (vb, me) => vb.map(row => row.map(p => p && { o: p.mine ? me : 1 - me, k: p.k }));
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
function kingOf(board, seat) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = board[r][c]; if (p && p.o === seat && p.k === 'king') return [r, c]; }
  return null;
}
function moved(board, from, to) {
  const b = board.map(row => row.slice());
  b[to[0]][to[1]] = b[from[0]][from[1]]; b[from[0]][from[1]] = null;
  return b;
}
/** seat가 카드 id 하나로 얻을 수 있는 가장 큰 것: 왕 잡기·목표 칸 들어가기 = WIN, 졸 잡기 = PAWN */
function bestGain(board, seat, id, goal) {
  let best = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const p = board[r][c];
    if (!p || p.o !== seat) continue;
    for (const t of cardTargets(board, seat, id, [r, c])) {
      const q = board[t[0]][t[1]];
      let g = 0;
      if (q && q.k === 'king') g = WIN;
      else if (p.k === 'king' && same(t, goal)) g = WIN;
      else if (q) g = PAWN;
      if (g > best) best = g;
      if (best === WIN) return best;
    }
  }
  return best;
}
/** pool에서 h장을 고르는 모든 경우에 대해 그 손패로 얻는 최대값의 평균 */
function expectedBest(gains, h) {
  const n = gains.length;
  if (!n || h <= 0) return 0;
  if (n <= h) return Math.max(...gains);
  let sum = 0, cnt = 0;
  const pick = (start, left, cur) => {
    if (!left) { sum += cur; cnt++; return; }
    for (let i = start; i <= n - left; i++) pick(i + 1, left - 1, Math.max(cur, gains[i]));
  };
  pick(0, h, 0);
  return sum / cnt;
}

export default {
  perfect: false,
  cands: false,          // 화면 버튼 목록 없이 스스로 수를 만든다(엔진이 화면 따라가기를 건너뜀)
  pick(v, cands, ctx) {
    if (!v.myTurn) return null;
    const me = ctx.seat, op = 1 - me, rnd = ctx.rnd;
    if (v.canPass) {
      // 어떤 카드로도 못 움직일 때만: 다음에 쓸 만한 카드를 남기고 아무거나 버림
      const hand = v.hand.slice();
      return hand.map(card => ({ type: 'pass', card })).sort(() => rnd() - 0.5);
    }
    const board = toBoard(v.board, me);
    const pool = v.oppPool.slice(), h = v.oppHandCount;
    const scored = [];
    for (const m of v.moves) for (const to of m.to) {
      const a = { type: 'move', card: m.card, from: m.from, to };
      const piece = board[m.from[0]][m.from[1]], cap = board[to[0]][to[1]];
      if (cap && cap.k === 'king') return a;                                   // 왕 잡기
      if (piece.k === 'king' && same(to, v.goal)) return a;                   // 목표 칸 들어가기
      const b = moved(board, m.from, to);
      let sc = cap ? PAWN : 0;
      // 상대 응수: 상대 손패 후보 카드마다 얻을 수 있는 것 → 가능한 손패 조합 평균
      const gains = pool.map(id => bestGain(b, op, id, v.oppGoal));
      sc -= expectedBest(gains, h);
      // 남은 내 카드로 다음에 노릴 수 있는 것(상대가 안 막는다면)
      const rest = v.hand.filter((id, i) => i !== v.hand.indexOf(m.card));
      const threat = Math.max(0, ...rest.map(id => bestGain(b, me, id, v.goal)));
      sc += threat >= WIN ? 6 : threat > 0 ? 1 : 0;
      // 왕 위치: 목표 칸에 가까울수록 조금, 내 왕 곁에 내 말이 있으면 조금
      const k = kingOf(b, me);
      if (k) {
        sc += (4 - dist(k, v.goal)) * 0.35;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = b[r][c]; if (p && p.o === me && p.k === 'pawn' && dist([r, c], k) === 1) sc += 0.25; }
      }
      // 내 왕 자리(☆)를 상대 왕이 노리는지(거리)
      const ok = kingOf(b, op);
      if (ok) sc -= (4 - dist(ok, v.oppGoal)) * 0.25;
      sc += rnd() * 0.6;
      scored.push({ a, sc });
    }
    if (!scored.length) return null;
    scored.sort((x, y) => y.sc - x.sc);
    return scored.map(x => x.a);
  },
};
