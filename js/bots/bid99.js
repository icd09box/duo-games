// 99 입찰 컴퓨터(보통).
// 1) 상대가 지금까지 쓴 점수의 범위를 지난 판 기록(한 자리/두 자리 + 내 금액과 비긴·이긴·진 결과)과 남은 점수 불(20점 단위)로 좁힌다.
//    상대가 먼저 걸었으면 '처음 가진 점수 − 지금 불 범위'로 이번 금액 범위까지 좁힌다.
// 2) 판세 = (내 남은 점수 ÷ 더 이겨야 할 판 수)를 상대 것과 견준 값. 거는 금액마다 이번 판을 이기거나 졌을 때의 판세를
//    확률로 섞어 보고(한 수 앞보기) 가장 나은 금액을 건다. 남는 점수는 끝나면 쓸모없으니 아끼기만 하지 않는다.
// 3) 먼저 걸 땐 가끔 10(두 자리 최소)이나 9(한 자리 최대)로 떠보고, 비슷한 금액 중에서 섞는다.

const ROUNDS = 9, START = 99;
const lampRange = L => (L <= 0 ? [0, 0] : [(L - 1) * 20 + 1, Math.min(START, L * 20)]);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** 상대가 이번 판 전에 가진 점수 범위 [lo, hi] */
function oppBefore(v, seat) {
  let lo = 0, hi = 0;   // 지금까지 쓴 점수
  for (const h of v.history) {
    let a = h.oppDigits === 'black' ? 10 : 0, b = h.oppDigits === 'black' ? START : 9;
    if (h.opp != null) a = b = h.opp;
    if (h.winner === -1) { a = Math.max(a, h.mine); b = Math.min(b, h.mine); }
    else if (h.winner === seat) b = Math.min(b, h.mine - 1);
    else a = Math.max(a, h.mine + 1);
    if (a > b) b = a;
    lo += a; hi += b;
  }
  return [Math.max(0, START - hi), Math.max(0, START - lo)];
}

/** 이기려면 남은 판에서 몇 판을 더 이겨야 하나(비김 없이 셈, left+1이면 못 이김) */
const needOf = (mine, theirs, left) => Math.max(0, Math.floor((theirs + left - mine) / 2) + 1);

/** 판세 0~1: 남은 점수 ÷ 더 이겨야 할 판 수를 서로 견준다 */
function evalPos(my, op, myPts, opPts, left) {
  if (left <= 0 || Math.abs(myPts - opPts) > left) return myPts > opPts ? 1 : myPts === opPts ? 0.5 : 0;
  const mn = needOf(myPts, opPts, left), on = needOf(opPts, myPts, left);
  if (mn > left) return 0.1;
  if (on > left) return 0.9;
  const r = (((my + 1) / mn) / ((op + 1) / on)) ** 2;
  return r / (1 + r);
}

/** 균등분포 [lo, hi]를 확률 배열(길이 START+1)에 w만큼 더한다 */
function addUniform(dist, lo, hi, w) {
  lo = clamp(Math.round(lo), 0, START); hi = clamp(Math.round(hi), lo, START);
  const p = w / (hi - lo + 1);
  for (let x = lo; x <= hi; x++) dist[x] += p;
}

export default {
  perfect: false,
  pick(v, cands, { rnd, seat }) {
    if (!v || v.over || !v.myTurn) return null;
    const my = v.myLeft, left = ROUNDS - v.round + 1;
    const myPts = v.pts[seat], opPts = v.pts[1 - seat];
    const bid = n => ({ type: 'bid', n: clamp(Math.round(n), 0, my) });
    if (left <= 1) return bid(my);   // 마지막 판: 남겨 봐야 소용없다
    const [bLo, bHi] = oppBefore(v, seat);
    const [lLo, lHi] = lampRange(v.oppLamps);
    const scored = [];

    if (v.pending) {
      // 상대가 이미 걸었다: 금액 범위 = (처음 가진 점수) − (지금 남은 점수 불 범위), 그리고 자리 수
      const black = v.pending === 'black';
      let pLo = Math.max(black ? 10 : 0, bLo - lHi), pHi = Math.min(black ? START : 9, bHi - lLo);
      if (pLo > pHi) { pLo = black ? 10 : 0; pHi = black ? Math.max(10, bHi) : 9; }
      // 금액 분포: 반은 범위 안 아무 값, 반은 범위 아래쪽(사람은 보통 조금씩 건다)
      const dist = Array(START + 1).fill(0);
      addUniform(dist, pLo, pHi, 0.5); addUniform(dist, pLo, Math.min(pHi, pLo + 20), 0.5);
      const after = p => { const lo = Math.max(bLo - p, lLo), hi = Math.min(bHi - p, lHi); return lo <= hi ? (lo + hi) / 2 : (lLo + lHi) / 2; };
      for (let n = 0; n <= Math.min(my, pHi + 1); n++) {
        let ev = 0;
        for (let p = pLo; p <= pHi; p++) {
          if (!dist[p]) continue;
          ev += dist[p] * evalPos(my - n, after(p), myPts + (n > p ? 1 : 0), opPts + (p > n ? 1 : 0), left - 1);
        }
        scored.push({ n, ev });
      }
    } else {
      // 내가 먼저: 상대 남은 점수 범위
      let oLo = Math.max(bLo, lLo), oHi = Math.min(bHi, lHi);
      if (oLo > oHi) { oLo = lLo; oHi = lHi; }
      const need = needOf(myPts, opPts, left), oppNeed = Math.max(1, Math.min(left, needOf(opPts, myPts, left)));
      // 이길 판을 다 상대가 못 넘을 금액으로 살 수 있으면 확정
      if (need >= 1 && need <= left && (oHi + 1) * need <= my) return bid(oHi + 1);
      const oMid = Math.round((oLo + oHi) / 2);
      const smartHi = Math.max(10, Math.min(oMid, Math.round(2 * oMid / oppNeed)));
      // 상대 모형(반반): 아무렇게나 거는 사람 / 색 보고 받는 사람(한 자리면 10으로 이기고, 두 자리면 반은 버리고 반은 예산 안에서)
      const randDist = Array(START + 1).fill(0); addUniform(randDist, 0, oMid, 0.5);
      const smartWhite = Array(START + 1).fill(0), smartBlack = Array(START + 1).fill(0);
      if (oMid >= 10) smartWhite[10] = 0.5; else addUniform(smartWhite, 0, oMid, 0.5);
      if (oMid >= 10) { smartBlack[0] = 0.25; addUniform(smartBlack, 10, smartHi, 0.25); } else addUniform(smartBlack, 0, oMid, 0.5);
      for (let n = 0; n <= my; n++) {
        const smart = n <= 9 ? smartWhite : smartBlack;
        let ev = 0;
        for (let q = 0; q <= oMid; q++) {
          const w = randDist[q] + smart[q];
          if (!w) continue;
          ev += w * evalPos(my - n, Math.max(0, oMid - q), myPts + (n > q ? 1 : 0), opPts + (q > n ? 1 : 0), left - 1);
        }
        scored.push({ n, ev });
      }
    }
    if (!scored.length) return null;
    const best = scored.reduce((a, b) => (b.ev > a.ev + 1e-9 ? b : a));
    // 먼저 걸 때 가끔 떠보기: 10(두 자리 최소)으로 상대가 버리길 노리거나, 9로 싸게(크게 손해가 아니면)
    if (!v.pending) {
      const r = rnd(), at = n => scored.find(x => x.n === n);
      if (r < 0.08 && at(10) && at(10).ev >= best.ev - 0.05) return [bid(10), bid(best.n)];
      if (r < 0.13 && at(9) && at(9).ev >= best.ev - 0.05) return [bid(9), bid(best.n)];
    }
    // 흔들림: 거의 같은 금액 중에서 가끔 고른다
    if (rnd() < 0.25) {
      const close = scored.filter(x => x.ev >= best.ev - 0.01);
      const c = close[Math.floor(rnd() * close.length)];
      return [bid(c.n), bid(best.n)];
    }
    return bid(best.n);
  },
};
