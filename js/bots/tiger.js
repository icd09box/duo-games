// 호랑이와 염소 '보통'(어느 편이든): 숨긴 정보가 없어 미리 둬 본다(perfect).
// 내 수(sim) → 상대 응수까지 두 수를 보고 호랑이 쪽 판세 점수로 고른다(호랑이는 높게, 염소는 낮게).
// 점수 = 잡은 염소(크게) + 지금 뛰어 잡을 수 있는 염소 수 + 호랑이가 갈 수 있는 곳 수 − 못 움직이는 호랑이.
// 그래서 호랑이는 잡을 수 있으면 잡고 다음 잡을 거리를 늘리며, 염소는 뛰어 잡힐 자리를 막고 호랑이 길을 좁혀 가둔다.
import { ADJ, JUMPS, CAPTURE_WIN } from '../games/tiger.js';

const SIZE = 25;
function tigerActs(b) {
  const out = [];
  for (let p = 0; p < SIZE; p++) if (b[p] === 't') {
    for (const q of ADJ[p]) if (b[q] === null) out.push({ type: 'move', from: p, to: q });
    for (const [o, l] of JUMPS[p]) if (b[o] === 'g' && b[l] === null) out.push({ type: 'move', from: p, to: l, over: o });
  }
  return out;
}
function goatActs(b, hand) {
  const out = [];
  if (hand > 0) { for (let p = 0; p < SIZE; p++) if (b[p] === null) out.push({ type: 'place', p }); return out; }
  for (let p = 0; p < SIZE; p++) if (b[p] === 'g') for (const q of ADJ[p]) if (b[q] === null) out.push({ type: 'move', from: p, to: q });
  return out;
}
/** 호랑이 쪽에서 본 판세(염소 차례인 판·호랑이 차례인 판 모두) */
function evaluate(b, captured) {
  if (captured >= CAPTURE_WIN) return 1000;
  let mob = 0, stuck = 0;
  const hit = new Set();
  for (let p = 0; p < SIZE; p++) if (b[p] === 't') {
    let m = 0;
    for (const q of ADJ[p]) if (b[q] === null) m++;
    for (const [o, l] of JUMPS[p]) if (b[o] === 'g' && b[l] === null) { m++; hit.add(o); }
    mob += m;
    if (!m) stuck++;
  }
  if (!mob) return -1000;   // 호랑이가 갇힘
  return 100 * captured + 14 * hit.size + 1.5 * mob - 6 * stuck;
}
// s = { b, hand, captured }
function tigerTurn(s, a) {
  const b = s.b.slice();
  b[a.from] = null; b[a.to] = 't';
  let captured = s.captured;
  if (a.over != null) { b[a.over] = null; captured++; }
  return { b, hand: s.hand, captured };
}
function goatTurn(s, a) {
  const b = s.b.slice();
  if (a.type === 'place') { b[a.p] = 'g'; return { b, hand: s.hand - 1, captured: s.captured }; }
  b[a.from] = null; b[a.to] = 'g';
  return { b, hand: s.hand, captured: s.captured };
}
/** 호랑이가 막 두고 염소 차례인 판의 값: 염소가 가장 아프게(낮게) 받는 수 */
function goatBest(s) {
  if (s.captured >= CAPTURE_WIN) return 1000;
  const acts = goatActs(s.b, s.hand);
  if (!acts.length) return 1000;   // 염소가 못 움직임 → 호랑이 승
  let val = Infinity;
  for (const a of acts) { const e = evaluate(goatTurn(s, a).b, s.captured); if (e < val) val = e; }
  return val;
}
/** 염소가 막 두고 호랑이 차례인 판의 값: 호랑이가 가장 좋게(높게) 받는 수 */
function tigerBest(s) {
  const acts = tigerActs(s.b);
  if (!acts.length) return -1000;   // 호랑이가 갇힘 → 염소 승
  let val = -Infinity;
  for (const a of acts) {
    const t = tigerTurn(s, a);
    const e = t.captured >= CAPTURE_WIN ? 1000 : (t.hand === 0 && !goatActs(t.b, 0).length) ? 1000 : evaluate(t.b, t.captured);
    if (e > val) val = e;
  }
  return val;
}

export default {
  perfect: true,
  pick(v, cands, ctx) {
    if (!v || !v.myTurn) return null;
    const tiger = v.role === 'tiger';
    const acts = v.places.length ? v.places.map(p => ({ type: 'place', p }))
      : v.moves.flatMap(m => m.to.map(to => ({ type: 'move', from: m.from, to })));
    const scored = [];
    for (const a of acts) {
      const r = ctx.sim(a);
      if (!r.ok) continue;
      let val;   // 호랑이 쪽 점수
      if (r.result) val = r.result.winner === -1 ? 0 : (r.result.winner === ctx.seat) === tiger ? 1000 : -1000;
      else {
        const s = { b: r.view.board, hand: r.view.hand, captured: r.view.captured };
        val = tiger ? goatBest(s) : tigerBest(s);
      }
      scored.push({ a, val: (tiger ? val : -val) + ctx.rnd() * 1.5 });
    }
    if (!scored.length) return null;
    scored.sort((x, y) => y.val - x.val);
    return scored.map(x => x.a);
  },
};
