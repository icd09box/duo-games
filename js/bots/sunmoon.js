// 해달별 컵 컴퓨터(보통): 지금 컵의 기호 확률을 센다(남은 기호 수 − 내가 본 안 열린 컵). 내가 본 컵이면 확실히 안다.
// 나중에 걸 때: 상대가 본 컵이면 상대가 건 기호에 무게를 준다(지난 컵들에서 상대가 본 컵에 정직하게 걸었던 비율만큼).
// 먼저 걸 때: 아는 컵이면 대개 정답에 크게, 가끔(약 25%) 다른 기호로 떠본다(상대가 따라 걸면 2배로 잃으니까).
// 모르는 컵이면 확률이 높을 때만 조금 더, 상대가 본 컵이면 최소로, 끝이 가까운데 뒤지면 크게. 컵 속 기호는 모른다(perfect: false).
import { SYMS } from '../games/sunmoon.js';

/** 지금 컵의 기호 확률(내가 본 컵이면 1·0·0) */
function belief(v) {
  const cup = v.cups[v.at];
  if (cup && cup.sym) return Object.fromEntries(SYMS.map(x => [x, x === cup.sym ? 1 : 0]));
  const rem = { ...v.left };
  v.cups.forEach(c => { if (!c.open && c.iSaw && c.sym) rem[c.sym]--; });
  const tot = SYMS.reduce((t, x) => t + Math.max(0, rem[x]), 0);
  return Object.fromEntries(SYMS.map(x => [x, tot ? Math.max(0, rem[x]) / tot : 1 / 3]));
}

/** 상대가 자기가 본 컵에서 먼저 걸 때 정답에 건 비율(처음엔 반쯤 믿음) */
function oppHonesty(v) {
  let hon = 0, n = 0;
  for (const h of v.history) {
    if (h.iLed || !v.cups[h.cup] || !v.cups[h.cup].oppSaw) continue;
    n++; if (h.opp.sym === h.sym) hon++;
  }
  return (hon + 1.1) / (n + 2);
}

const argmax = (p, rnd) => {
  let best = null, bs = -1;
  for (const x of SYMS) { const s = p[x] + rnd() * 1e-3; if (s > bs) { bs = s; best = x; } }
  return best;
};

export default {
  perfect: false,
  cands: false,   // 수를 스스로 만들므로 화면 따라가기(후보 목록)를 건너뛴다
  pick(v, cands, { rnd, seat }) {
    if (!v || v.over || !v.myTurn) return null;
    const p = belief(v), cup = v.cups[v.at] || {};
    if (v.stage === 'follow' && v.lead) {
      // 상대가 본 컵이면 상대 기호를 믿는 만큼 무게를 준다(본 사람이 정답에 걸 확률 t, 아니면 나머지 둘 중 하나)
      let q = { ...p };
      if (!cup.sym && cup.oppSaw) {
        const t = oppHonesty(v);
        for (const x of SYMS) q[x] = p[x] * (x === v.lead.sym ? t : (1 - t) / 2);
        const s = SYMS.reduce((a, x) => a + q[x], 0) || 1;
        for (const x of SYMS) q[x] /= s;
      }
      return { type: 'bet', sym: argmax(q, rnd) };
    }
    if (v.stage !== 'lead') return null;
    const max = Math.max(1, v.maxLead || 1);
    const best = argmax(p, rnd), pb = p[best];
    const bet = (sym, n) => ({ type: 'bet', sym, n: Math.max(1, Math.min(max, n)) });
    if (pb >= 1) {
      // 아는 컵: 대개 정답에 크게, 가끔 다른 기호로 떠보기(금액은 비슷하게 해서 티가 안 나게)
      const n = max - (rnd() < 0.3 ? 1 : 0);
      if (rnd() < 0.25) {
        const others = SYMS.filter(x => x !== best);
        return bet(others[Math.floor(rnd() * others.length)], n);
      }
      return bet(best, n);
    }
    // 모르는 컵: 끝이 가까운데(남은 컵 2개 이하) 뒤지고 있으면 크게 걸어 뒤집기를 노린다
    const mine = v.chips[seat === 1 ? 1 : 0], theirs = v.chips[seat === 1 ? 0 : 1];
    if (v.total - v.at <= 2 && mine < theirs) return bet(best, max);
    // 상대가 본 컵이면 최소로. 아니면 확률이 높을수록 조금 더
    if (cup.oppSaw) return bet(best, 1);
    const n = pb >= 0.6 ? Math.ceil(max * 0.6) : pb >= 0.45 ? Math.ceil(max * 0.3) : 1;
    return bet(best, n);
  },
};
