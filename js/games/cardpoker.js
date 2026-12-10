// 카드 한 장씩 받고 칩을 거는 게임들(인디언 포커·인디언 홀덤·양면 카드)의 공용 흐름.
// 게임마다 deal(카드 나누기)·judge(승자와 보너스)·foldPenalty·secret(자리마다 보이는 카드)·reveal(판 끝 공개)만 정한다.
import { OK, other } from './util.js';
import { newBetting, startHand, bet, settle, penalty, noMoreBetting, bettingView, chipResult, closeOut } from './betting.js';

export function makeCardPoker(def) {
  const { start, hands } = def;
  function next(s, rng) {
    s.hand++; s.first = other(s.first);
    if (s.hand > hands || !startHand(s.b, s.first)) { s.over = true; closeOut(s.b); return; }
    def.deal(s, rng);
    if (noMoreBetting(s.b)) show(s, rng);
  }
  function finish(s, winner, folded, extra, rng) {
    const pot = settle(s.b, winner);
    let pen = null;
    if (extra && extra.n > 0) pen = { from: extra.from, n: penalty(s.b, extra.from, extra.n), why: extra.why };
    s.last = { hand: s.hand, winner, folded, pot, carried: winner < 0 ? s.b.pot : 0, penalty: pen, open: def.reveal(s) };
    next(s, rng);
  }
  function show(s, rng) {
    const j = def.judge(s);
    finish(s, j.winner, null, j.bonus, rng);
  }
  return {
    id: def.id, title: def.title, icon: def.icon, tagline: def.tagline, kind: def.kind, rules: def.rules,
    create(rng, first) {
      const s = { b: newBetting(start), first, hand: 1, last: null, over: false };
      def.deal(s, rng); startHand(s.b, first);
      if (noMoreBetting(s.b)) show(s, rng);
      return s;
    },
    act(s, seat, a, rng) {
      const r = bet(s.b, seat, a);
      if (!r.ok) return r;
      if (r.end === 'fold') {
        const n = def.foldPenalty ? def.foldPenalty(s, seat) : 0;
        finish(s, other(seat), seat, n ? { from: seat, n, why: def.foldWhy } : null, rng);
      } else if (r.end === 'show') show(s, rng);
      return OK;
    },
    view(s, seat) {
      const op = other(seat), l = s.last;
      return {
        hand: Math.min(s.hand, hands), hands, over: s.over,
        bet: bettingView(s.b, seat),
        ...def.secret(s, seat),
        last: l && {
          hand: l.hand, won: l.winner === seat, lost: l.winner === op, iFolded: l.folded === seat, oppFolded: l.folded === op,
          pot: l.pot, carried: l.carried, open: def.openFor(l.open, seat),
          penalty: l.penalty && { mine: l.penalty.from === seat, n: l.penalty.n, why: l.penalty.why },
        },
      };
    },
    result(s) { return s.over ? { ...chipResult(s.b, 0), score: s.b.chips, unit: '칩' } : null; },
  };
}
