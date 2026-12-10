// 양면 카드 컴퓨터(보통): 카드는 1~10 중 두 수의 짝 45장(한 판에 다 안 씀). 내 앞면 F와 상대 뒷면 B만 보인다.
// 내 뒷면 x, 상대 앞면 y를 아직 안 나온 짝 중에서 모두 세어 이길·비길 확률과 완승 보너스(±3) 기대값을 낸다.
// 지난 판 공개 카드는 mem에 적어 두고(가끔 잊음) 남은 짝에서 뺀다. 칩 걸기는 chipBet.
import { chipBet, remember } from './indian.js';

const BONUS = 3;
const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

const SEE = o => ({ list: [key(o.mine.front, o.mine.back), key(o.opp.front, o.opp.back)] });

export default {
  perfect: false,
  /** 차례가 아닐 때도 지난 판 공개 카드를 적어 둔다 */
  observe(v, { rnd, mem }) { if (v && !v.over) remember(mem, v, rnd, SEE); },
  pick(v, cands, { rnd, seat, mem }) {
    if (!v || v.over) return null;
    const cards = remember(mem, v, rnd, SEE);
    if (!v.bet || !v.bet.myTurn || v.myFront == null || v.oppBack == null) return null;
    const used = new Set();
    for (const [h, r] of Object.entries(cards)) if (Number(h) < v.hand) r.list.forEach(k => used.add(k));
    const F = v.myFront, B = v.oppBack;
    let total = 0, win = 0, tie = 0, extra = 0;
    for (let x = 1; x <= 10; x++) {           // 내 뒷면
      if (x === F || used.has(key(F, x))) continue;
      for (let y = 1; y <= 10; y++) {         // 상대 앞면
        if (y === B || used.has(key(B, y))) continue;
        if (x === B && y === F) continue;     // 같은 카드 두 장은 없다
        total++;
        const c = F !== y ? F - y : x - B;
        if (c > 0) { win++; if (Math.min(F, x) > Math.max(y, B)) extra += BONUS; }
        else if (c < 0) { if (Math.min(y, B) > Math.max(F, x)) extra -= BONUS; }
        else tie++;
      }
    }
    if (!total) return null;
    return chipBet(v, cands, rnd, seat, { win: win / total, tie: tie / total, extra: extra / total });
  },
};
