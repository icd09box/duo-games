// 숫자패 베팅 컴퓨터(보통): 상대가 공개한 숫자(포기한 판은 비공개)를 mem에 적어 두고(가끔 잊음),
// 상대 패 색을 보면 '아직 안 나온 그 색 숫자' 중 하나라고 보고 내 패가 이길·비길 확률을 낸다.
// 패 고르기는 무작위로 섞고(읽히지 않게), 칩 걸기는 chipBet(좋으면 올리고, 손해면 접고, 가끔 블러프).
import { chipBet } from './indian.js';

/** 지난 판에 공개된 상대 숫자를 적는다(가끔 잊음) */
function note(v, mem, rnd) {
  mem.opp = mem.opp || {};
  const l = v.last;
  if (l && l.opp != null && !(l.hand in mem.opp)) mem.opp[l.hand] = rnd() < 0.1 ? null : l.opp;
}

export default {
  perfect: false,
  /** 차례가 아닐 때도 공개된 상대 숫자를 적어 둔다 */
  observe(v, { rnd, mem }) { if (v && !v.over) note(v, mem, rnd); },
  pick(v, cands, { rnd, seat, mem }) {
    if (!v || v.over) return null;
    note(v, mem, rnd);
    if (v.stage === 'pick') {
      const picks = cands.filter(a => a.type === 'pick');
      if (!picks.length) return null;
      return picks[Math.floor(rnd() * picks.length)];
    }
    if (!v.bet || !v.bet.myTurn || v.myPick == null || !v.oppColor) return null;
    const seen = new Set(Object.values(mem.opp).filter(n => n != null));
    const parity = v.oppColor === 'black' ? 0 : 1;
    const pool = [];
    for (let n = 0; n <= 9; n++) if (n % 2 === parity && !seen.has(n)) pool.push(n);
    if (!pool.length) for (let n = parity; n <= 9; n += 2) pool.push(n);   // 기억이 어긋나면 그 색 전부
    const win = pool.filter(n => n < v.myPick).length / pool.length;
    const tie = pool.filter(n => n === v.myPick).length / pool.length;
    return chipBet(v, cands, rnd, seat, { win, tie });
  },
};
