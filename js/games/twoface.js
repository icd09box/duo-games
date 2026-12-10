// 양면 카드: 카드 앞뒤에 서로 다른 숫자. 나는 내 카드 앞면만, 상대는 내 카드 뒷면만 본다. 앞면끼리 겨룬다.
import { shuffle, range, other } from './util.js';
import { makeCardPoker } from './cardpoker.js';

/** 1~10에서 서로 다른 두 수의 모든 짝(45장), 어느 쪽이 앞면인지는 무작위 */
function freshDeck(rng) {
  const cards = [];
  for (const a of range(1, 10)) for (const b of range(a + 1, 10)) cards.push(rng() < 0.5 ? { front: a, back: b } : { front: b, back: a });
  return shuffle(cards, rng);
}
const BONUS = 3;

export default makeCardPoker({
  id: 'twoface', title: '양면 카드', icon: '🔄', tagline: '내 앞면, 상대 뒷면만 보이는 칩 승부', kind: '심리전',
  start: 20, hands: 15,
  rules: [
    '카드 앞뒤에 1~10 중 서로 다른 숫자가 적혀 있어요. 한 장씩 받아서, 나는 내 카드의 앞면만, 상대는 내 카드의 뒷면만 봐요.',
    '그러니까 내 화면에는 "내 앞면"과 "상대 뒷면"이 보여요.',
    '칩 20개로 시작, 판마다 참가비 1개. 번갈아 따라가기 · 올리기 · 포기. 둘 다 따라가면 앞면끼리 비교해 큰 쪽이 판돈을 가져가요(앞면이 같으면 뒷면으로, 그것도 같으면 다음 판으로).',
    `완승 보너스: 이긴 카드의 앞뒤 숫자가 둘 다 진 카드의 앞뒤 숫자보다 크면, 진 쪽이 칩 ${BONUS}개를 더 줘요.`,
    '15판 뒤(또는 누가 칩을 다 잃으면) 칩이 많은 쪽이 이겨요.',
  ],
  deal(s, rng) {
    if (!s.deck || s.deck.length < 2) s.deck = freshDeck(rng);
    s.cards = [s.deck.pop(), s.deck.pop()];
  },
  judge(s) {
    const [a, b] = s.cards;
    const c = a.front !== b.front ? a.front - b.front : a.back - b.back;
    if (c === 0) return { winner: -1 };
    const w = c > 0 ? 0 : 1, W = s.cards[w], L = s.cards[other(w)];
    const sweep = Math.min(W.front, W.back) > Math.max(L.front, L.back);
    return { winner: w, bonus: sweep ? { from: other(w), n: BONUS, why: '완승 보너스' } : null };
  },
  secret: (s, seat) => ({ myFront: s.over ? null : s.cards[seat].front, oppBack: s.over ? null : s.cards[other(seat)].back }),
  reveal: s => ({ cards: s.cards.map(c => ({ ...c })) }),
  openFor: (o, seat) => ({ mine: o.cards[seat], opp: o.cards[other(seat)] }),
});
