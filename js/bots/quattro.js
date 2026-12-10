// 네 장 모으기 컴퓨터(보통): 펼친 카드는 못 바꾸고 마지막 카드는 늘 마지막 보따리에서 오므로,
// "앞 세 장을 숫자·색이 다 다르게 지키고, 남은 보따리에서 맞는 카드가 나올 확률"로 패를 평가한다.
// 바꾸기: (내 숨긴 카드 × 보따리 카드) 모두 해 보고 평가가 가장 높은 것, 펼치기: 지킬 카드 중 하나를 먼저 펼친다.
// 내가 본 보따리 카드는 mem에 적어 두고(다시 열 수 없으니 남은 카드 셈에서 뺀다), 상대에게 맞을 카드는 되도록 안 넘긴다.
// 상대 패·보따리 속은 모른다(perfect: false).
import { COLORS } from '../games/quattro.js';

const ALL = [...COLORS.flatMap(col => Array.from({ length: 10 }, (_, k) => ({ n: k + 1, col }))), { n: 0, col: 'black' }];
const ck = c => `${c.col}${c.n}`;
const black = c => c.col === 'black';
function valid(cards) {
  const ns = new Set(), cs = new Set();
  for (const c of cards) { if (black(c) || ns.has(c.n) || cs.has(c.col)) return false; ns.add(c.n); cs.add(c.col); }
  return true;
}
const total = cards => cards.reduce((t, c) => t + c.n, 0);

/** 숨긴 카드 중 cap장까지 골라 펼친 카드와 함께 지킬 수 있는 가장 좋은 묶음(장수, 합 순) */
function bestKeep(locked, downs, cap) {
  let best = [], bs = -1;
  for (let m = 0; m < 1 << downs.length; m++) {
    const S = downs.filter((_, i) => m & (1 << i));
    if (S.length > cap || !valid([...locked, ...S])) continue;
    const s = S.length * 100 + total(S);
    if (s > bs) { bs = s; best = S; }
  }
  return best;
}
const fitsOf = (K, pool) => {
  const ns = new Set(K.map(c => c.n)), cs = new Set(K.map(c => c.col));
  return pool.filter(c => !black(c) && !ns.has(c.n) && !cs.has(c.col)).length;
};
/** 모르는 카드 U장 중 맞는 게 f장일 때, 보따리 3장에 하나라도 있을 확률 */
function anyOf3(U, f) {
  if (f <= 0) return 0;
  if (U - f < 3) return 1;
  return 1 - ((U - f) * (U - f - 1) * (U - f - 2)) / (U * (U - 1) * (U - 2));
}
function atLeast(n, p, k) {
  if (k <= 0) return 1;
  let s = 0;
  for (let i = k; i <= n; i++) { let c = 1; for (let j = 1; j <= i; j++) c = (c * (n - i + j)) / j; s += c * p ** i * (1 - p) ** (n - i); }
  return s;
}

/** 펼친 카드(locked)·숨긴 카드(downs)·남은 차례(tf, 이번 차례 뒤)·모르는 카드(pool)로 패 평가 */
function value(locked, downs, tf, pool) {
  if (locked.some(black)) return -5000;
  if (!valid(locked)) return -2000;
  if (tf === 0) return 1000 + 10 * total(locked);   // 네 장이 다 펼쳐졌고 모두 다름 = 완성
  const cap = tf - 1;                              // 숨긴 카드 중 끝까지 지킬 수 있는 장수(마지막 한 장은 꼭 바뀜)
  const S = bestKeep(locked, downs, cap), K = [...locked, ...S];
  const U = Math.max(1, pool.length);
  const need = cap - S.length;                     // 마지막 전 보따리에서 더 찾아 펼쳐야 할 장수
  const pMid = need > 0 ? atLeast(cap, anyOf3(U, fitsOf(K, pool)), need) : 1;
  const fLast = K.length >= 3 ? fitsOf(K, pool) : 7 * U / 37;
  const p = pMid * anyOf3(U, fLast);
  return p * (1000 + 10 * (total(K) + (4 - K.length) * 5.5)) + K.length * 3 + total(K) * 0.3;
}

/** 지금 내가 모르는 카드: 전체 − 내 패 − 본 보따리 카드 − 상대가 펼친 카드 − 다시 받기로 빠진 내 카드 */
function poolOf(v, hand, mem) {
  const known = new Set([...hand.map(ck), ...(mem.seen || []), ...v.oppHand.filter(c => c.up && c.col).map(ck), ...(v.myGone || []).map(ck)]);
  if (Array.isArray(v.openCards)) v.openCards.forEach(c => known.add(ck(c)));
  return ALL.filter(c => !known.has(ck(c)));
}

/** 손패(펼침 표시 포함)에서 이번에 r번을 펼친다고 할 때 평가(마지막 차례면 그대로 최종) */
function afterReveal(hand, tf, pool) {
  const downIdx = hand.map((c, i) => (c.up ? -1 : i)).filter(i => i >= 0);
  if (tf === 0) return { r: downIdx[0] ?? null, s: value(hand, [], 0, pool) };
  let best = { r: null, s: -Infinity };
  for (const r of downIdx) {
    const locked = hand.filter((c, i) => c.up || i === r), downs = hand.filter((c, i) => !c.up && i !== r);
    const s = value(locked, downs, tf, pool);
    if (s > best.s) best = { r, s };
  }
  return best;
}

export default {
  perfect: false,
  cands: false,   // 수를 스스로 만들므로 화면 따라가기(후보 목록)를 건너뛴다
  pick(v, cands, { rnd, mem }) {
    if (!v || v.over || !v.myTurn) return null;
    mem.seen = mem.seen || [];
    if (Array.isArray(v.openCards)) for (const c of v.openCards) if (!mem.seen.includes(ck(c))) mem.seen.push(ck(c));
    const tf = v.turnsLeft - 1;

    if (v.stage === 'open') {
      const free = v.bundles.map((b, i) => (b.mine ? -1 : i)).filter(i => i >= 0);
      for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
      const opens = free.map(b => ({ type: 'open', b }));
      if (v.canRedraw) {
        // 지킬 만한 카드(숫자·색이 다 다른 묶음)가 두 장 이하면 대개 새로 받는다
        const keep = bestKeep([], v.hand, 4).length;
        if (keep <= 2 && rnd() < 0.85) return [{ type: 'redraw' }, ...opens];
      }
      return opens;
    }

    if (v.stage === 'swap' && Array.isArray(v.openCards)) {
      const oppUp = v.oppHand.filter(c => c.up && c.col);
      const oppMayTake = !(v.bundles[v.openB] && v.bundles[v.openB].opp);   // 상대가 아직 이 보따리를 안 바꿨으면 내 카드를 가져갈 수 있다
      const opts = [];
      v.hand.forEach((c, i) => {
        if (c.up) return;
        v.openCards.forEach((t, j) => {
          const hand = v.hand.map((x, k) => (k === i ? { ...t, up: false } : x));
          const handUp = tf === 0 ? hand.map(x => ({ ...x, up: true })) : hand;
          const pool = poolOf(v, hand, mem).filter(x => ck(x) !== ck(c));
          let s = afterReveal(handUp, tf, pool).s;
          if (oppMayTake && !black(c) && oppUp.length && valid([...oppUp, c])) s -= 15;   // 상대에게 맞는 카드 넘기기는 피함
          if (black(c)) s += 5;
          opts.push({ a: { type: 'swap', mine: i, take: j }, s: s + rnd() * 2 });
        });
      });
      opts.sort((x, y) => y.s - x.s);
      return opts.slice(0, 4).map(o => o.a);
    }

    if (v.stage === 'reveal') {
      const pool = poolOf(v, v.hand, mem);
      const { r } = afterReveal(v.hand, tf, pool);
      return r == null ? null : { type: 'reveal', i: r };
    }
    return null;
  },
};
