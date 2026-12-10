// 숫자패 베팅: 0~9 숫자패를 한 장씩 몰래 고르고, 서로 색만 본 채 칩을 건다. 큰 수가 판돈을 가져간다.
import { OK, err, other, isInt, range, tileColor } from './util.js';
import { newBetting, startHand, bet, settle, noMoreBetting, bettingView, chipResult, closeOut } from './betting.js';

const HANDS = 10, START = 15;

function finishHand(s, winner, folded) {
  const p = s.pick.slice();
  const pot = settle(s.b, winner);
  s.last = { hand: s.hand, picks: folded != null ? null : p, folded, winner, pot, carried: winner < 0 ? s.b.pot : 0, mineIfFolded: p };
  s.hand++; s.first = other(s.first); s.pick = [null, null]; s.stage = 'pick';
  if (s.hand > HANDS || !startHand(s.b, s.first)) { s.over = true; closeOut(s.b); }
}
function show(s) {
  const [a, b] = s.pick;
  finishHand(s, a === b ? -1 : a > b ? 0 : 1, null);
}

export default {
  id: 'tilebet', title: '숫자패 베팅', icon: '🎴', tagline: '색만 보고 거는 10판 칩 승부', kind: '심리전',
  rules: [
    `각자 0~9 숫자패 10장과 칩 ${START}개로 시작해요. 판마다 참가비 1개를 내요.`,
    '둘 다 숫자패 1장을 몰래 고르면 서로의 색만 보여요(짝수 검정, 홀수 흰색).',
    '번갈아 따라가기(같은 만큼 내기) · 올리기 · 포기를 해요. 둘 다 따라가면 공개해서 큰 수가 판돈을 가져가요. 같으면 판돈은 다음 판으로 넘어가요.',
    '포기하면 그 판 판돈은 상대 것이고, 내 숫자는 공개되지 않아요. 한 번 낸 패는 다시 못 써요.',
    '10판 뒤(또는 누가 칩을 다 잃으면) 칩이 많은 쪽이 이겨요.',
  ],
  create(rng, first) {
    const s = { b: newBetting(START), hands: [range(0, 9), range(0, 9)], pick: [null, null], stage: 'pick', first, hand: 1, last: null, over: false };
    startHand(s.b, first);
    return s;
  },
  act(s, seat, a) {
    if (s.stage === 'pick') {
      if (a.type !== 'pick' || !isInt(a.n, 0, 9)) return err('낼 숫자패를 골라 주세요.');
      if (s.pick[seat] != null) return err('이미 골랐어요. 상대를 기다려요.');
      const i = s.hands[seat].indexOf(a.n); if (i < 0) return err('이미 쓴 패예요.');
      s.hands[seat].splice(i, 1); s.pick[seat] = a.n;
      if (s.pick[0] != null && s.pick[1] != null) {
        s.stage = 'bet'; s.b.turn = s.first; s.b.acted = 0;
        if (noMoreBetting(s.b)) show(s);
      }
      return OK;
    }
    const r = bet(s.b, seat, a);
    if (!r.ok) return r;
    if (r.end === 'fold') finishHand(s, other(seat), seat);
    else if (r.end === 'show') show(s);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), l = s.last;
    return {
      hand: s.hand > HANDS ? HANDS : s.hand, hands: HANDS, stage: s.stage, over: s.over,
      myTiles: s.hands[seat], myPick: s.pick[seat], oppPicked: s.pick[op] != null,
      oppColor: s.stage === 'bet' ? tileColor(s.pick[op]) : null,
      oppTilesLeft: s.hands[op].length,
      bet: bettingView(s.b, seat),
      last: l && { hand: l.hand, mine: l.mineIfFolded[seat], opp: l.picks ? l.picks[op] : null, iFolded: l.folded === seat, oppFolded: l.folded === op, won: l.winner === seat, lost: l.winner === op, pot: l.pot, carried: l.carried },
    };
  },
  result(s) { return s.over ? { ...chipResult(s.b, 0), score: s.b.chips, unit: '칩' } : null; },
};
