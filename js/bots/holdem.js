// 인디언 홀덤 컴퓨터(보통): 남은 카드를 세서 '내 카드가 x일 때' 족보를 상대 족보와 하나씩 겨뤄 이길 확률을 낸다.
// 공개된 지난 판 카드는 mem에 적어 두고(가끔 잊음), 같은 덱(10판마다 새로 섞음)에서 나온 카드는 뺀다.
// 상대가 올리면 '내 족보가 어떨 때 잘 올리는 상대인지'(mem) 만큼 가중한다.
// 칩 걸기는 인디언 포커와 같은 chipBet(좋으면 올리고, 손해면 접고, 가끔 블러프). 스트레이트 이상 포기 벌칙도 셈한다.
import { handValue, compareValues } from '../games/holdem.js';
import { chipBet, remember, raiseReads } from './indian.js';

const CYCLE = 10;   // 40장 덱, 판당 4장 → 10판마다 새로 섞인다
const SEE = o => ({ list: [o.mine, o.opp, ...(o.board || [])] });
const tier = val => Math.min(2, val[0]);   // 내 족보 등급: 높은 수 / 페어 / 스트레이트 이상
const tierOfOpen = o => tier(handValue([o.mine, ...(o.board || [])]));

export default {
  perfect: false,
  /** 차례가 아닐 때도 지난 판 공개 카드·상대가 올렸는지를 적어 둔다 */
  observe(v, { rnd, mem }) { if (v && !v.over) { remember(mem, v, rnd, SEE); raiseReads(mem, v, tierOfOpen); } },
  pick(v, cands, { rnd, seat, mem }) {
    if (!v || v.over) return null;
    const cards = remember(mem, v, rnd, SEE);
    const reads = raiseReads(mem, v, tierOfOpen);
    if (!v.bet || !v.bet.myTurn || v.oppCard == null || !v.board) return null;
    const cnt = Array(11).fill(4); cnt[0] = 0;
    const cyc = Math.floor((v.hand - 1) / CYCLE);
    for (const [h, r] of Object.entries(cards)) {
      if (Number(h) >= v.hand || Math.floor((Number(h) - 1) / CYCLE) !== cyc) continue;
      for (const n of r.list) if (cnt[n] > 0) cnt[n]--;
    }
    for (const n of [v.oppCard, ...v.board]) if (cnt[n] > 0) cnt[n]--;
    const opp = handValue([v.oppCard, ...v.board]);
    let total = 0, win = 0, tie = 0, strong = 0;
    for (let x = 1; x <= 10; x++) {
      if (!cnt[x]) continue;
      const mine = handValue([x, ...v.board]), c = compareValues(mine, opp);
      const w = cnt[x] * (reads && v.bet.need > 0 ? reads(tier(mine)) : 1);   // 상대가 올렸으면 상대 읽기로 가중
      total += w;
      if (c > 0) win += w; else if (c === 0) tie += w;
      if (mine[0] >= 2) strong += w;
    }
    if (!total) return null;
    return chipBet(v, cands, rnd, seat, { win: win / total, tie: tie / total, foldCost: 5 * strong / total });
  },
};
