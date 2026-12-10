// 흑백 숫자패 컴퓨터(보통).
// 1) 지난 판 기록(상대 패 색 + 내 패와 비교한 승패)으로 상대가 낸 숫자를 맞춰 볼 수 있는 경우를 모두 세어
//    '상대에게 남은 패' 분포를 만든다(남은 패 세기). 상대가 먼저 냈으면 그 색 중 하나라고 본다.
// 2) 그 분포에서 상대 패를 뽑아 내 패마다 남은 판을 빠르게 끝까지 굴려 보고(몬테카를로) 이길 확률이 큰 패를 낸다.
//    굴릴 때 받는 쪽은 '색을 보고 확실히 이기면 가장 작은 걸로 이기고, 못 이기면 가장 작은 패를 버리는' 요령을 쓴다.
// 3) 비슷한 패 사이에선 가끔 섞어 읽히지 않게 한다.
// 패 묶음은 0~8을 비트(9자리)로 들고 굴린다(빠르고 쓰레기가 안 생김).

const ROUNDS = 9;
const BUDGET = 2400;   // 한 번 고를 때 굴리는 총 횟수
const EVEN = 0x155, ODD = 0x0aa;   // 검정(0·2·4·6·8) / 흰색(1·3·5·7)
const sameColor = x => (x % 2 === 0 ? EVEN : ODD);

const BITS = Array.from({ length: 512 }, (_, m) => { const out = []; for (let x = 0; x <= 8; x++) if (m & (1 << x)) out.push(x); return out; });
const low = m => 31 - Math.clz32(m & -m);
const high = m => 31 - Math.clz32(m);
const any = (m, r) => { const b = BITS[m]; return b[Math.floor(r() * b.length)]; };

/** 상대에게 남은 패(이번에 낸 패 포함) 후보: [mask, 경우의 수][] */
function oppBelief(v, seat) {
  let dp = new Map([[0x1ff, 1]]);
  for (const h of v.history) {
    const parity = h.oppColor === 'black' ? 0 : 1;
    const ok = x => {
      if (x % 2 !== parity) return false;
      if (h.opp != null) return x === h.opp;
      if (h.winner === -1) return x === h.mine;
      return h.winner === seat ? x < h.mine : x > h.mine;
    };
    const next = new Map();
    for (const [m, w] of dp) for (let x = 0; x <= 8; x++) {
      if (!(m & (1 << x)) || !ok(x)) continue;
      const k = m & ~(1 << x);
      next.set(k, (next.get(k) || 0) + w);
    }
    if (!next.size) break;   // 기록이 어긋나면(그럴 일 없음) 거기서 멈춘다
    dp = next;
  }
  return [...dp.entries()];
}

function xorshift(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

/** 받는 쪽 요령: 낸 쪽이 그 색으로 가진 가장 큰 수보다 큰 게 있으면 그중 가장 작은 걸로, 없으면 가장 작은 패를 버린다 */
function follow(hand, leaderColor, r, smart) {
  if (!smart || r() < 0.2) return any(hand, r);
  const above = hand & ~((2 << high(leaderColor)) - 1);
  return above ? low(above) : low(hand);
}

/** 이번 판 이후를 끝까지 굴린다(my·op = 남은 패 비트). 결과: 1 이김 · 0.5 비김 · 0 짐 */
function rollout(my, op, myPts, opPts, iLead, round, r, oppSmart) {
  while (round <= ROUNDS && my && op && Math.abs(myPts - opPts) <= ROUNDS - round + 1) {
    const L = iLead ? my : op, F = iLead ? op : my;
    const lt = any(L, r);
    const ft = follow(F, L & sameColor(lt), r, iLead ? oppSmart : true);
    const mine = iLead ? lt : ft, theirs = iLead ? ft : lt;
    my &= ~(1 << mine); op &= ~(1 << theirs);
    if (mine > theirs) { myPts++; iLead = true; } else if (mine < theirs) { opPts++; iLead = false; }
    round++;
  }
  return myPts > opPts ? 1 : myPts === opPts ? 0.5 : 0;
}

export default {
  perfect: false,
  pick(v, cands, { rnd, seat }) {
    if (!v || v.over || !v.myTurn) return null;
    const plays = cands.filter(a => a.type === 'play' && v.hand.includes(a.n));
    if (plays.length <= 1) return plays[0] || null;
    const belief = oppBelief(v, seat);
    let totalW = 0;
    for (const [, w] of belief) totalW += w;
    const sampleMask = () => { let t = rnd() * totalW; for (const [m, w] of belief) { t -= w; if (t < 0) return m; } return belief[belief.length - 1][0]; };
    let hand = 0;
    for (const x of v.hand) hand |= 1 << x;
    const myPts = v.pts[seat], opPts = v.pts[1 - seat];
    const pendColor = v.pendingColor ? (v.pendingColor === 'black' ? EVEN : ODD) : 0;
    const N = Math.max(80, Math.floor(BUDGET / plays.length));
    const score = new Map(plays.map(a => [a.n, 0]));
    let used = 0;
    for (let s = 0; s < N; s++) {
      let op = sampleMask(), pending = -1;
      if (pendColor) {
        if (!(op & pendColor)) continue;
        pending = any(op & pendColor, rnd);
        op &= ~(1 << pending);
      }
      used++;
      const seed = Math.floor(rnd() * 4294967296), oppSmart = rnd() < 0.6;   // 상대가 색을 보고 똑똑하게 받을지
      for (const a of plays) {
        const r = xorshift(seed);       // 패마다 같은 난수(공정 비교)
        const t = a.n, my = hand & ~(1 << t);
        let o = op, mp = myPts, opp = opPts, iLead;
        if (pending >= 0) {             // 상대가 먼저 냈다: 바로 겨룬다
          if (t > pending) { mp++; iLead = true; } else if (t < pending) { opp++; iLead = false; } else iLead = false;
        } else {                        // 내가 먼저 낸다: 상대가 색을 보고 받는다
          const ft = follow(o, hand & sameColor(t), r, oppSmart);
          o &= ~(1 << ft);
          if (t > ft) { mp++; iLead = true; } else if (t < ft) { opp++; iLead = false; } else iLead = true;
        }
        score.set(t, score.get(t) + rollout(my, o, mp, opp, iLead, v.round + 1, r, oppSmart));
      }
    }
    if (!used) return null;
    const ranked = plays.map(a => ({ a, s: score.get(a.n) / used })).sort((x, y) => y.s - x.s || x.a.n - y.a.n);
    // 가끔(15%) 거의 비슷한 패 중에서 섞는다
    if (rnd() < 0.15) {
      const close = ranked.filter(x => x.s >= ranked[0].s - 0.04);
      const c = close[Math.floor(rnd() * close.length)];
      return [c.a, ...ranked.map(x => x.a)];
    }
    return ranked.map(x => x.a);
  },
};
