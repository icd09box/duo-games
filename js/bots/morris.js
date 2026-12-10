// 모리스 '보통': 숨긴 정보가 없어 미리 둬 본다(perfect).
// 내 수(sim) → 상대 응수까지 두 수를 본다. 그래서 바로 한 줄(밀)을 만드는 수는 하고, 상대가 다음 수에
// 한 줄을 만들 자리는 막는다. 한 줄을 만들면 뗄 말은 '상대가 곧 한 줄을 만들 말 > 내 줄을 막는 말 > 잘 움직이는 말' 순.
// 점수 = 말 수 차이(손 + 판) + 셋째 칸이 빈 두 개 줄(내 것 +, 상대 것 −) + 옮기기 단계 움직일 곳 차이.
import { MILLS, ADJ } from '../games/morris.js';

const SIZE = 24;
const MILLS_OF = Array.from({ length: SIZE }, (_, p) => MILLS.filter(m => m.includes(p)));
// 판: 0 빈 점 · 1 나 · 2 상대. hand = [안 씀, 내 손, 상대 손]
const toB = board => board.map(x => (x === 'me' ? 1 : x === 'opp' ? 2 : 0));
const count = (b, w) => { let n = 0; for (let p = 0; p < SIZE; p++) if (b[p] === w) n++; return n; };
const inMill = (b, p) => { const w = b[p]; return !!w && MILLS_OF[p].some(m => b[m[0]] === w && b[m[1]] === w && b[m[2]] === w); };
const placing = hand => hand[1] + hand[2] > 0;

function removable(b, w) {
  const all = [], free = [];
  for (let p = 0; p < SIZE; p++) if (b[p] === w) { all.push(p); if (!inMill(b, p)) free.push(p); }
  return free.length ? free : all;
}
function mobility(b, w) {
  const fly = count(b, w) === 3;
  let n = 0;
  for (let p = 0; p < SIZE; p++) if (b[p] === w) {
    if (fly) { for (let q = 0; q < SIZE; q++) if (!b[q]) n++; } else for (const q of ADJ[p]) if (!b[q]) n++;
  }
  return n;
}
function actions(b, hand, w) {
  const out = [];
  if (placing(hand)) { for (let p = 0; p < SIZE; p++) if (!b[p]) out.push({ type: 'place', p }); return out; }
  const fly = count(b, w) === 3;
  for (let p = 0; p < SIZE; p++) if (b[p] === w) {
    const to = fly ? [...Array(SIZE).keys()].filter(q => !b[q]) : ADJ[p].filter(q => !b[q]);
    for (const q of to) out.push({ type: 'move', from: p, to: q });
  }
  return out;
}
/** remover가 한 줄을 만들었을 때 뗄 상대 말(빠른 어림) */
function removeChoice(b, remover) {
  const victim = 3 - remover;
  let best = -1, bestV = -Infinity;
  for (const p of removable(b, victim)) {
    let s = 0;
    for (const m of MILLS_OF[p]) {
      let v = 0, r = 0, e = 0;
      for (const q of m) { if (b[q] === victim) v++; else if (b[q] === remover) r++; else e++; }
      if (v === 2 && e === 1) s += 6;   // 상대가 곧 한 줄을 만들 말
      if (r === 2) s += 4;              // 내 줄을 막고 있는 말
    }
    for (const q of ADJ[p]) if (!b[q]) s += 1;
    if (s > bestV) { bestV = s; best = p; }
  }
  return best;
}
/** 다음 차례(next)로 넘길 때 끝났나: 이긴 쪽 1|2, 비김 -1, 아니면 null(게임의 endTurn과 같은 규칙) */
function judge(b, hand, next) {
  if (placing(hand)) return null;
  const c1 = count(b, 1), c2 = count(b, 2);
  if (c1 <= 2 && c2 <= 2) return -1;
  if (c1 <= 2) return 2;
  if (c2 <= 2) return 1;
  if (!mobility(b, next)) return 3 - next;
  return null;
}
/** w가 a를 두고(한 줄이면 어림으로 하나 떼고) 상대에게 넘긴 판 */
function turn(b, hand, w, a) {
  const nb = b.slice(), nh = hand.slice();
  let to;
  if (a.type === 'place') { nb[a.p] = w; nh[w]--; to = a.p; } else { nb[a.from] = 0; nb[a.to] = w; to = a.to; }
  if (inMill(nb, to) && count(nb, 3 - w) > 0) nb[removeChoice(nb, w)] = 0;
  return { b: nb, hand: nh, over: judge(nb, nh, 3 - w) };
}
/** 나(1) 쪽에서 본 판세 */
function evaluate(b, hand) {
  let s = 40 * (count(b, 1) + hand[1] - count(b, 2) - hand[2]);
  for (const m of MILLS) {
    let me = 0, op = 0, e = 0;
    for (const q of m) { if (b[q] === 1) me++; else if (b[q] === 2) op++; else e++; }
    if (e === 1) { if (me === 2) s += 5; else if (op === 2) s -= 6; }
  }
  if (!placing(hand)) s += 1.5 * (Math.min(mobility(b, 1), 12) - Math.min(mobility(b, 2), 12));
  return s;
}
const overVal = w => (w === 1 ? 1000 : w === 2 ? -1000 : 0);
/** 상대(2)가 가장 아프게 받는 수의 값 */
function worstReply(b, hand) {
  let val = Infinity;
  for (const o of actions(b, hand, 2)) {
    const t = turn(b, hand, 2, o);
    const e = t.over != null ? overVal(t.over) : evaluate(t.b, t.hand);
    if (e < val) val = e;
  }
  return val === Infinity ? evaluate(b, hand) : val;
}

export default {
  perfect: true,
  pick(v, cands, ctx) {
    if (!v || !v.myTurn) return null;
    const b = toB(v.board), hand = [0, v.myHand, v.oppHand];
    const scored = [];
    if (v.removing) {
      // 뗄 말: 떼어 본 뒤 상대 응수까지
      for (const p of v.removable) {
        const nb = b.slice(); nb[p] = 0;
        const over = judge(nb, hand, 2);
        scored.push({ a: { type: 'remove', p }, val: (over != null ? overVal(over) : worstReply(nb, hand)) + ctx.rnd() * 0.5 });
      }
    } else {
      const acts = v.phase === 'place' ? v.places.map(p => ({ type: 'place', p }))
        : v.movable.flatMap(m => m.to.map(to => ({ type: 'move', from: m.from, to })));
      for (const a of acts) {
        const r = ctx.sim(a);
        if (!r.ok) continue;
        let val;
        if (r.result) val = overVal(r.result.winner === ctx.seat ? 1 : r.result.winner === -1 ? 0 : 2);
        else {
          const nb = toB(r.view.board), nh = [0, r.view.myHand, r.view.oppHand];
          if (r.view.removing) {
            nb[removeChoice(nb, 1)] = 0;
            const over = judge(nb, nh, 2);
            val = over != null ? overVal(over) : worstReply(nb, nh);
          } else val = worstReply(nb, nh);
        }
        scored.push({ a, val: val + ctx.rnd() * 0.5 });
      }
    }
    if (!scored.length) return null;
    scored.sort((x, y) => y.val - x.val);
    return scored.map(x => x.a);
  },
};
