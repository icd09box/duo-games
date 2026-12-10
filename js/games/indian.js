// 인디언 포커: 내 카드는 못 보고 상대 카드만 보면서 칩을 건다.
import { shuffle, range, other } from './util.js';
import { makeCardPoker } from './cardpoker.js';

const freshDeck = rng => shuffle([...range(1, 10), ...range(1, 10)], rng);

export default makeCardPoker({
  id: 'indian', title: '인디언 포커', icon: '🪶', tagline: '내 카드만 안 보이는 칩 승부', kind: '심리전',
  start: 20, hands: 15, foldWhy: '10을 들고 포기',
  rules: [
    '1~10 카드 두 벌(20장)을 섞어 한 장씩 받아요. 내 카드는 안 보이고 상대 카드만 보여요.',
    '칩 20개로 시작, 판마다 참가비 1개. 번갈아 따라가기 · 올리기 · 포기를 해요.',
    '둘 다 따라가면 카드를 공개해 큰 수가 판돈을 가져가요. 같으면 판돈은 다음 판으로 넘어가요.',
    '10을 들고 포기하면 벌칙으로 칩 5개를 상대에게 더 줘요.',
    '15판 뒤(또는 누가 칩을 다 잃으면) 칩이 많은 쪽이 이겨요. 카드가 2장 아래로 남으면 새로 섞어요.',
  ],
  deal(s, rng) {
    if (!s.deck || s.deck.length < 2) s.deck = freshDeck(rng);
    s.cards = [s.deck.pop(), s.deck.pop()];
  },
  judge(s) { const [a, b] = s.cards; return { winner: a === b ? -1 : a > b ? 0 : 1 }; },
  foldPenalty: (s, seat) => (s.cards[seat] === 10 ? 5 : 0),
  secret: (s, seat) => ({ oppCard: s.over ? null : s.cards[other(seat)], deckLeft: s.deck.length }),
  reveal: s => ({ cards: s.cards.slice() }),
  openFor: (o, seat) => ({ mine: o.cards[seat], opp: o.cards[other(seat)] }),
});
