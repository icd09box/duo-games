// 만칼라 '보통': 숨긴 정보가 없어 미리 뿌려 본다(perfect).
// 내 구멍마다 뿌려 보고(sim) → 상대가 가장 아프게 받는 수까지 두 수를 본다. 창고에 끝나 한 번 더 하면
// 같은 사람이 이어서 고르는 것으로 따라가므로 '한 번 더'와 '잡기'가 저절로 높게 나온다.
// 점수 = 창고 차이 + 내 쪽 남은 씨앗 조금(끝나면 주인 창고로 가니까). 판이 끝나면 최종 점수 차이를 크게 본다.
import { sow } from '../games/mancala.js';

const sum = (b, lo) => b[lo] + b[lo + 1] + b[lo + 2] + b[lo + 3] + b[lo + 4] + b[lo + 5];
// 판은 내 기준(view.board): 0~5 내 구멍 · 6 내 창고 · 7~12 상대 구멍 · 13 상대 창고. sow의 자리 0 = 나, 1 = 상대
function ended(b) {
  const mine = sum(b, 0), theirs = sum(b, 7);
  if (mine && theirs) return null;
  const d = b[6] + mine - (b[13] + theirs);
  return d * 10 + Math.sign(d) * 100;
}
const evaluate = b => b[6] - b[13] + 0.15 * (sum(b, 0) - sum(b, 7));

/** side(0 나 · 1 상대)가 둘 차례인 판의 값(내 쪽 점수). plies = 남은 수(한 번 더는 같은 수로 친다) */
function search(b, side, plies, chain = 0) {
  let best = side === 0 ? -Infinity : Infinity;
  const base = side * 7;
  for (let pit = 0; pit < 6; pit++) {
    if (!b[base + pit]) continue;
    const r = sow(b, side, pit), end = ended(r.board);
    let val;
    if (end != null) val = end;
    else if (r.again && chain < 6) val = search(r.board, side, plies, chain + 1);
    else if (plies <= 1) val = evaluate(r.board);
    else val = search(r.board, 1 - side, plies - 1);
    if (side === 0 ? val > best : val < best) best = val;
  }
  return best === Infinity || best === -Infinity ? evaluate(b) : best;
}

export default {
  perfect: true,
  pick(v, cands, ctx) {
    if (!v || !v.myTurn || !v.can.length) return null;
    const scored = [];
    for (const pit of v.can) {
      const r = ctx.sim({ type: 'sow', pit });
      if (!r.ok) continue;
      let val;
      if (r.result) { const d = r.view.myStore - r.view.oppStore; val = d * 10 + Math.sign(d) * 100; }
      else if (r.view.myTurn) val = search(r.view.board, 0, 2, 1) + 0.5;   // 한 번 더: 이어서 내가 고른다
      else val = search(r.view.board, 1, 1);                               // 상대가 가장 아프게 받는 수
      scored.push({ pit, val: val + ctx.rnd() * 0.3 });
    }
    if (!scored.length) return null;
    scored.sort((a, b) => b.val - a.val);
    return scored.map(x => ({ type: 'sow', pit: x.pit }));
  },
};
