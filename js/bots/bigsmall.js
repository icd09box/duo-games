// 크다 작다 컴퓨터(보통).
// 맞힐 때: 남은 카드(1~13 두 장씩 − 지난 판에 나온 카드 − 기준 카드)를 세서 '비밀 카드가 기준보다 클 확률'을 내고,
//   상대가 숨길 때 거짓말한 비율(mem)을 섞어 말의 참·거짓을 가늠한다. 확신이 클수록 많이 건다.
// 숨길 때: 상대가 잘 믿는 사람이면 거짓말을 늘리고, 잘 의심하면 참말을 늘린다. 매번 같지 않게 섞는다.

const ALL = 2;   // 1~13 각 두 장

function track(mem, v, rnd) {
  mem.rounds = mem.rounds || {};
  mem.lies = mem.lies || [0, 0];       // 상대가 숨길 때 [거짓말, 판 수]
  mem.believes = mem.believes || [0, 0];   // 내가 숨길 때 상대가 [믿음, 판 수]
  const l = v.last;
  if (l && !mem.rounds[l.round]) {
    mem.rounds[l.round] = rnd() < 0.1 ? { forgot: true } : { cards: [l.open, l.hidden] };   // 카드는 가끔 잊음
    if (l.iHid) { mem.believes[1]++; if (l.believe) mem.believes[0]++; }
    else { mem.lies[1]++; if (l.lied) mem.lies[0]++; }
  }
}

export default {
  perfect: false,
  /** 차례가 아닐 때도 지난 판(카드·거짓말·믿음)을 적어 둔다 */
  observe(v, { rnd, mem }) { if (v && !v.over) track(mem, v, rnd); },
  pick(v, cands, { rnd, seat, mem }) {
    if (!v || v.over || !v.myTurn) return null;
    track(mem, v, rnd);
    const cnt = Array(14).fill(ALL); cnt[0] = 0;
    for (const r of Object.values(mem.rounds)) for (const n of r.cards || []) if (cnt[n] > 0) cnt[n]--;
    if (cnt[v.open] > 0) cnt[v.open]--;
    let big = 0, small = 0;
    for (let n = 1; n <= 13; n++) { if (n > v.open) big += cnt[n]; else if (n < v.open) small += cnt[n]; }
    const q = big + small ? big / (big + small) : 0.5;   // 비밀 카드가 클 확률(말 듣기 전)

    if (v.stage === 'claim') {
      const truth = v.hidden > v.open;
      const [bel, n] = mem.believes;
      const believeRate = (bel + 1) / (n + 2);
      // 잘 믿는 상대면 거짓말을 늘린다. 진실이 뻔한 쪽(기준으로 보아 그럴 법한 쪽)이면 거짓말을 조금 더 섞는다
      const likely = truth ? q : 1 - q;
      let pLie = 0.15 + 0.45 * believeRate + (likely > 0.65 ? 0.1 : likely < 0.35 ? -0.1 : 0);
      pLie = Math.min(0.65, Math.max(0.1, pLie));
      const big2 = rnd() < pLie ? !truth : truth;
      return { type: 'claim', big: big2 };
    }
    if (v.stage !== 'guess' || typeof v.claim !== 'boolean') return null;
    const [lies, m] = mem.lies;
    const L = (lies + 1.6) / (m + 4);    // 처음엔 40% 정도 거짓말한다고 본다
    const pc = v.claim ? q : 1 - q;      // 말한 쪽이 참일 확률(말 듣기 전)
    const pTrue = pc * (1 - L) / (pc * (1 - L) + (1 - pc) * L);
    let believe = pTrue >= 0.5;
    if (Math.abs(pTrue - 0.5) < 0.06 && rnd() < 0.5) believe = !believe;   // 반반이면 섞는다
    const pRight = believe ? pTrue : 1 - pTrue;
    const max = v.stakeMax;
    let stake = pRight >= 0.72 ? max : pRight >= 0.6 ? Math.min(2, max) : 1;
    if (rnd() < 0.12) stake = Math.max(1, Math.min(max, stake + (rnd() < 0.5 ? -1 : 1)));   // 매번 같지 않게
    // 막판: 앞서 있으면 애매할 때 몸을 사리고, 뒤처져 있으면 크게
    const roundsLeft = v.rounds - v.round + 1, lead = v.pts[seat] - v.pts[1 - seat];
    if (roundsLeft <= 2 && lead > 0 && pRight < 0.62) stake = 1;
    if (roundsLeft <= 2 && lead < 0 && pRight >= 0.55) stake = max;
    return { type: 'guess', believe, stake };
  },
};
