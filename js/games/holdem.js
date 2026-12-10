// 인디언 홀덤: 내 카드는 안 보이고, 상대 카드 + 가운데 공용 카드 2장으로 족보를 겨룬다.
import { shuffle, range, other } from './util.js';
import { makeCardPoker } from './cardpoker.js';

const freshDeck = rng => shuffle([1, 2, 3, 4].flatMap(() => range(1, 10)), rng);
export const RANK_NAMES = ['높은 수', '페어', '스트레이트', '트리플'];
/** 세 장 족보: [등급, 비교값...] — 트리플 > 스트레이트(연속 세 수) > 페어 > 높은 수 */
export function handValue(cards) {
  const d = cards.slice().sort((x, y) => y - x);
  if (d[0] === d[2]) return [3, d[0]];
  if (d[0] - 1 === d[1] && d[1] - 1 === d[2]) return [2, d[0]];
  if (d[0] === d[1]) return [1, d[0], d[2]];
  if (d[1] === d[2]) return [1, d[1], d[0]];
  return [0, ...d];
}
export function compareValues(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] ?? 0, y = b[i] ?? 0; if (x !== y) return x > y ? 1 : -1; }
  return 0;
}
const valueOf = (s, seat) => handValue([s.cards[seat], ...s.board]);

export default makeCardPoker({
  id: 'holdem', title: '인디언 홀덤', icon: '🃏', tagline: '공용 카드 2장으로 족보를 맞추는 칩 승부', kind: '심리전',
  start: 20, hands: 15, foldWhy: '스트레이트 이상을 들고 포기',
  rules: [
    '1~10 카드 네 벌(40장)을 써요. 각자 한 장씩 받는데 내 카드는 안 보이고 상대 카드만 보여요. 가운데 공용 카드 2장은 둘 다 봐요.',
    '내 카드 + 공용 2장으로 족보를 만들어요: 트리플(세 장 같은 수) > 스트레이트(연속 세 수) > 페어 > 높은 수. 같은 족보면 숫자가 큰 쪽.',
    '칩 20개로 시작, 판마다 참가비 1개. 번갈아 따라가기 · 올리기 · 포기. 둘 다 따라가면 공개해서 이긴 쪽이 판돈을 가져가요. 완전히 같으면 다음 판으로 넘어가요.',
    '스트레이트 이상을 들고 포기하면 벌칙으로 칩 5개를 상대에게 더 줘요.',
    '15판 뒤(또는 누가 칩을 다 잃으면) 칩이 많은 쪽이 이겨요.',
  ],
  deal(s, rng) {
    if (!s.deck || s.deck.length < 4) s.deck = freshDeck(rng);
    s.cards = [s.deck.pop(), s.deck.pop()]; s.board = [s.deck.pop(), s.deck.pop()];
  },
  judge(s) { const c = compareValues(valueOf(s, 0), valueOf(s, 1)); return { winner: c === 0 ? -1 : c > 0 ? 0 : 1 }; },
  foldPenalty: (s, seat) => (valueOf(s, seat)[0] >= 2 ? 5 : 0),
  secret: (s, seat) => {
    const op = other(seat);
    return { oppCard: s.over ? null : s.cards[op], board: s.over ? null : s.board, oppRank: s.over ? null : RANK_NAMES[valueOf(s, op)[0]] };
  },
  reveal: s => ({ cards: s.cards.slice(), board: s.board.slice(), ranks: [0, 1].map(i => RANK_NAMES[valueOf(s, i)[0]]) }),
  openFor: (o, seat) => ({ mine: o.cards[seat], opp: o.cards[other(seat)], board: o.board, myRank: o.ranks[seat], oppRank: o.ranks[other(seat)] }),
});
