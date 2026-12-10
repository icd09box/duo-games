// 거울 레이저 컴퓨터(보통): 판이 다 보이는 게임이라 화면 데이터의 판으로 두 수 앞(내 수 → 상대 응수)을 직접 계산한다.
// 1) 상대 왕을 맞히는 수는 바로 둔다. 2) 내 왕을 맞히는 수, 상대가 바로 내 왕을 맞힐 수 있게 되는 수는 피한다.
// 3) 나머지는 말 값(거울·방패)과 "다음에 내 빛이 상대 왕을 겨누나"로 점수를 매기고, 비슷한 수끼리는 섞는다.
import { actionsOf, play, fire } from '../games/laser.js';

const VAL = { mirror: 3, shield: 2.5, king: 0, laser: 0 };
const BIG = 1000;

/** 그 자리가 할 수 있는 행동 전부 */
function allActions(board, seat) {
  const out = [];
  for (const x of actionsOf(board, seat)) {
    for (const to of x.to) out.push({ type: 'move', from: x.at, to });
    for (const dir of x.rot) out.push({ type: 'rotate', at: x.at, dir });
  }
  return out;
}
const kingHit = (shot, owner) => !!(shot && shot.hit && shot.hit.cap && shot.hit.k === 'king' && shot.hit.o === owner);

/** 판의 말 값 차이(me 기준) */
function material(board, me) {
  let sc = 0;
  for (const row of board) for (const p of row) if (p) sc += (p.o === me ? 1 : -1) * VAL[p.k];
  return sc;
}
/** 왕 둘레가 내 말로 막혀 있으면 조금 더(빛이 들어올 길이 적음) */
function guard(board, me) {
  let sc = 0;
  for (let r = 0; r < board.length; r++) for (let c = 0; c < board.length; c++) {
    const p = board[r][c];
    if (!p || p.k !== 'king') continue;
    let n = 0;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const q = board[r + dr]?.[c + dc];
      if (q === undefined || (q && q.o === p.o)) n++;
    }
    sc += (p.o === me ? 1 : -1) * 0.3 * n;
  }
  return sc;
}

/** 상대 차례 판(b1)에서 상대의 가장 좋은 응수 뒤 점수(me 기준). 상대가 바로 이기면 −BIG */
function worstReply(b1, me, cutoff) {
  const op = 1 - me;
  let worst = Infinity;
  for (const r of allActions(b1, op)) {
    const p = play(b1, op, r);
    if (p.error) continue;
    if (kingHit(p.shot, me)) return -BIG;
    let sc;
    if (kingHit(p.shot, op)) sc = BIG;     // 상대가 자기 왕을 맞힘
    else {
      sc = material(p.board, me) + guard(p.board, me);
      if (kingHit(fire(p.board, me), op)) sc += 6;     // 내 빛이 이미 상대 왕을 겨눔(건드리지 않고 두면 이김)
      if (kingHit(fire(p.board, op), me)) sc -= 4;     // 상대 빛이 내 왕을 겨눔(막아야 함)
    }
    if (sc < worst) worst = sc;
    if (worst <= cutoff) return worst;      // 이미 다른 수보다 나쁨
  }
  return worst === Infinity ? material(b1, me) : worst;
}

export default {
  perfect: true,
  cands: false,          // 화면 버튼 목록 없이 스스로 수를 만든다(엔진이 화면 따라가기를 건너뜀)
  pick(v, cands, ctx) {
    if (!v.myTurn) return null;
    const me = ctx.seat, op = 1 - me, board = v.board;
    const mine = allActions(board, me);
    const scored = [];
    for (const a of mine) {
      const p = play(board, me, a);
      if (p.error) continue;
      if (kingHit(p.shot, op)) return a;                       // 바로 이김
      if (kingHit(p.shot, me)) { scored.push({ a, sc: -2 * BIG, p }); continue; }
      scored.push({ a, sc: material(p.board, me) + guard(p.board, me), p });
    }
    if (!scored.length) return null;
    // 두 수 앞: 좋아 보이는 수부터 상대 응수를 확인(이미 찾은 가장 좋은 값보다 나빠지면 그만 본다)
    scored.sort((x, y) => y.sc - x.sc);
    let best = -Infinity;
    for (const x of scored) {
      if (x.sc <= -2 * BIG) continue;
      const w = worstReply(x.p.board, me, best - 0.01);
      x.sc = w + ctx.rnd() * 0.5;
      if (w > best) best = w;
    }
    scored.sort((x, y) => y.sc - x.sc);
    return scored.map(x => x.a);
  },
};
