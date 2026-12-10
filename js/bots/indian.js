// 인디언 포커 컴퓨터(보통): 내 카드는 모르니 남은 카드를 세서 '내 카드가 상대 카드보다 클 확률'을 낸다.
// 지난 판 공개 카드를 mem에 적어 두고(가끔 잊음), 같은 덱(10판마다 새로 섞음)에서 나온 카드는 뺀다.
// 상대는 내 카드를 보고 거니, '내 카드가 낮을 때 잘 올리는 상대'인지 mem에 세어 두고 올리면 그만큼 내 카드를 낮게 본다.
// 칩 걸기는 아래 chipBet(숫자패 베팅·인디언 홀덤·양면 카드도 같이 씀): 좋으면 올리고, 판돈 대비 손해면 접고, 가끔 블러프.

const pickAmt = (amts, target) => amts.reduce((b, a) => (Math.abs(a - target) < Math.abs(b - target) ? a : b));

/**
 * 칩 걸기 공용 요령.
 * win·tie = 이번 판 이길·비길 확률, foldCost = 포기하면 더 잃는 칩(벌칙 기대값), extra = 공개하면 더 오가는 칩 기대값(보너스 등)
 * 반환: 선호 순서 배열(앞에서부터 시도)
 */
export function chipBet(v, cands, rnd, seat, { win, tie = 0, foldCost = 0, extra = 0 }) {
  const b = v && v.bet;
  if (!b || !b.myTurn) return null;
  const call = cands.find(a => a.type === 'call');
  const fold = cands.find(a => a.type === 'fold');
  const amts = cands.filter(a => a.type === 'raise').map(a => a.amount).sort((x, y) => x - y);
  const raise = target => (amts.length ? { type: 'raise', amount: pickAmt(amts, target) } : null);
  const e = win + tie / 2;                         // 이길 몫(비기면 판돈이 넘어가니 반으로 침)
  const pot = b.pot + b.put[0] + b.put[1];
  const need = Math.max(0, b.need);
  const allIn = amts.length ? amts[amts.length - 1] : 0;
  const size = () => {                             // 좋을수록 크게, 매번 같지 않게
    if (e >= 0.9) return rnd() < 0.35 ? allIn : 3 + Math.floor(rnd() * 3);
    if (e >= 0.78) return 2 + Math.floor(rnd() * 3);
    return 1 + Math.floor(rnd() * 2);
  };
  const out = [];
  if (need === 0) {
    // 공짜로 볼 수 있으니 포기는 안 한다
    if (e >= 0.72 && amts.length && rnd() < 0.85) out.push(raise(size()));
    else if (e >= 0.58 && amts.length && rnd() < 0.45) out.push(raise(1 + Math.floor(rnd() * 2)));
    else if (e < 0.3 && amts.length && rnd() < 0.1) out.push(raise(1 + Math.floor(rnd() * 3)));   // 블러프
    out.push(call);
  } else {
    const evCall = e * (pot + need) - need + extra;   // 따라가서 공개했을 때 기대 칩(이미 낸 칩은 빼고)
    if (e >= 0.75 && amts.length && rnd() < 0.6) out.push(raise(size()));
    if (evCall >= -foldCost) out.push(call);
    else {
      if (amts.length && need <= 2 && rnd() < 0.06) out.push(raise(1 + Math.floor(rnd() * 2)));   // 가끔 되받아치는 블러프
      out.push(fold);
    }
    out.push(call);
  }
  return out.filter(Boolean);
}

/** 카드 기록: 지난 판 공개 카드(v.last.open을 see로 추린 것)를 판 번호로 적는다. 처음 적을 때 가끔(10%) 잊는다 */
export function remember(mem, v, rnd, see) {
  mem.cards = mem.cards || {};
  mem.forgot = mem.forgot || {};
  const l = v.last;
  if (l && l.open && !mem.cards[l.hand]?.full && !mem.forgot[l.hand]) {
    if (rnd() < 0.1) { mem.forgot[l.hand] = true; delete mem.cards[l.hand]; }
    else mem.cards[l.hand] = { ...see(l.open), full: true };
  }
  return mem.cards;
}

/**
 * 상대 읽기(인디언 포커·홀덤: 상대는 내 카드를 본다). 판마다 '상대가 올렸나'를 적어 두고,
 * 판이 끝나 내 카드가 공개되면 내 카드 등급(bucket)별로 상대가 올린 비율을 센다.
 * 반환: 등급 → 올릴 가능성 함수(기록이 5판 미만이면 null = 안 씀). 아무렇게나 올리는 상대면 등급별로 차이가 없어 영향이 없다.
 */
export function raiseReads(mem, v, bucketOfOpen) {
  mem.raised = mem.raised || {};
  mem.rs = mem.rs || {};
  mem.counted = mem.counted || {};
  const l = v.last;
  if (l && l.open && mem.raised[l.hand] != null && !mem.counted[l.hand]) {
    mem.counted[l.hand] = true;
    const b = bucketOfOpen(l.open), st = mem.rs[b] || (mem.rs[b] = [0, 0]);
    st[1]++; if (mem.raised[l.hand]) st[0]++;
  }
  if (v.bet && v.bet.myTurn) mem.raised[v.hand] = mem.raised[v.hand] || v.bet.need > 0;
  let n = 0;
  for (const st of Object.values(mem.rs)) n += st[1];
  if (n < 5) return null;
  return b => { const st = mem.rs[b] || [0, 0]; return (st[0] + 1) / (st[1] + 2); };
}

const CYCLE = 10;   // 인디언 포커·홀덤 덱은 10판마다 새로 섞인다(20장/판당 2장, 40장/판당 4장)
const bucket = x => (x <= 3 ? 0 : x <= 7 ? 1 : 2);

const SEE = o => ({ list: [o.mine, o.opp] });

export default {
  perfect: false,
  /** 차례가 아닐 때도 지난 판 공개 카드·상대가 올렸는지를 적어 둔다 */
  observe(v, { rnd, mem }) { if (v && !v.over) { remember(mem, v, rnd, SEE); raiseReads(mem, v, o => bucket(o.mine)); } },
  pick(v, cands, { rnd, seat, mem }) {
    if (!v || v.over) return null;
    const cards = remember(mem, v, rnd, SEE);
    const reads = raiseReads(mem, v, o => bucket(o.mine));
    if (!v.bet || !v.bet.myTurn || v.oppCard == null) return null;
    // 남은 카드: 1~10 두 장씩 − 같은 덱에서 지난 판에 나온 카드 − 지금 상대 카드
    const cnt = Array(11).fill(2); cnt[0] = 0;
    const cyc = Math.floor((v.hand - 1) / CYCLE);
    for (const [h, r] of Object.entries(cards)) {
      if (Number(h) >= v.hand || Math.floor((Number(h) - 1) / CYCLE) !== cyc) continue;
      for (const n of r.list) if (cnt[n] > 0) cnt[n]--;
    }
    if (cnt[v.oppCard] > 0) cnt[v.oppCard]--;
    // 상대가 올렸으면, 지금까지 '내 카드가 어떤 등급일 때 올렸나'로 가중(상대 읽기)
    const w = n => cnt[n] * (reads && v.bet.need > 0 ? reads(bucket(n)) : 1);
    let total = 0, win = 0, tie = 0;
    for (let n = 1; n <= 10; n++) { total += w(n); if (n > v.oppCard) win += w(n); else if (n === v.oppCard) tie += w(n); }
    if (!total) return null;
    // 10을 들고 포기하면 5개 벌칙
    return chipBet(v, cands, rnd, seat, { win: win / total, tie: tie / total, foldCost: 5 * w(10) / total });
  },
};
