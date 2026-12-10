// 같은 그림 찾기: 그림 12쌍(24장)을 엎어 6×4로 깔고, 차례에 2장을 하나씩 뒤집어 짝을 찾는 기억력 대결.
// 짝이면 가져가고 한 번 더, 아니면 두 장은 상대가 첫 카드를 뒤집을 때까지 둘 다에게 보였다가 다시 엎어진다.
// 엎어진 카드의 그림은 화면 데이터에 넣지 않는다.
import { OK, err, other, isInt, shuffle, range, winnerByPoints } from './util.js';

export const PICS = ['🐶', '🐱', '🐰', '🦊', '🐻', '🐼', '🐸', '🐵', '🦁', '🐷', '🐧', '🐙'];
const N = PICS.length * 2, MAX_MISSES = 100;

export default {
  id: 'pairs', title: '같은 그림 찾기', icon: '🧩', tagline: '뒤집힌 카드에서 짝을 찾는 기억력 대결', kind: '기억',
  rules: [
    `그림 ${PICS.length}쌍, 카드 ${N}장을 엎어서 6×4로 깔아요.`,
    '내 차례에 카드 2장을 하나씩 뒤집어요.',
    '두 장이 같은 그림이면 1쌍을 가져가고(앞면 그대로 둬요) 한 번 더 해요.',
    '다르면 두 장은 상대가 첫 카드를 뒤집을 때까지 둘 다 볼 수 있다가 다시 엎어지고, 차례가 넘어가요.',
    `다 찾으면 쌍이 많은 쪽이 이겨요(같으면 비겨요). 짝을 못 찾고 차례가 넘어간 게 둘이 합쳐 ${MAX_MISSES}번이면 그때 쌍 수로 정해요.`,
  ],
  create(rng, first) {
    const cards = shuffle([...range(0, PICS.length - 1), ...range(0, PICS.length - 1)], rng);
    return { cards, owner: cards.map(() => null), turn: first, pts: [0, 0], up: null, miss: null, misses: 0, last: null, over: false, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type !== 'flip') return err('알 수 없는 행동이에요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!isInt(a.i, 0, N - 1)) return err('뒤집을 카드를 골라 주세요.');
    const i = a.i;
    if (s.owner[i] != null) return err('이미 찾은 카드예요.');
    if (s.up === i) return err('이미 뒤집은 카드예요.');
    if (s.up == null) {            // 첫 장: 지난번에 보이던 두 장은 다시 엎는다
      s.miss = null; s.up = i;
      return OK;
    }
    const j = s.up;
    s.up = null;
    if (s.cards[i] === s.cards[j]) {
      s.owner[i] = s.owner[j] = seat; s.pts[seat]++;
      s.last = { seat, cards: [j, i], match: true };
      if (s.owner.every(o => o != null)) { s.over = true; s.reason = '모든 짝을 찾았어요.'; }
      return OK;
    }
    s.miss = [j, i]; s.last = { seat, cards: [j, i], match: false };
    s.misses++;
    if (s.misses >= MAX_MISSES) { s.over = true; s.reason = `짝을 못 찾은 차례가 ${MAX_MISSES}번이라 쌍 수로 정했어요.`; }
    else s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const rel = x => (x === seat ? 'me' : 'opp');
    const missed = i => !!(s.miss && s.miss.includes(i));
    return {
      over: s.over, myTurn: !s.over && s.turn === seat,
      pts: s.pts.slice(),                                // [자리0, 자리1] 찾은 쌍
      left: s.owner.filter(o => o == null).length / 2,   // 남은 쌍
      second: !s.over && s.up != null,                   // 지금 두 번째 카드를 뒤집을 차례
      // 칸마다: down(엎어짐, 그림 없음) · up(지금 보임) · found(찾음 + 누가). 그림은 보이는 카드에만 넣는다
      cards: s.cards.map((p, i) => {
        if (s.owner[i] != null) return { state: 'found', pic: PICS[p], by: rel(s.owner[i]) };
        if (s.over || i === s.up || missed(i)) return { state: 'up', pic: PICS[p], miss: missed(i) };
        return { state: 'down', pic: null };
      }),
      last: s.last && { by: rel(s.last.seat), cards: s.last.cards.slice(), match: s.last.match },   // 자리만, 그림은 안 넣음
      missesLeft: MAX_MISSES - s.misses,
      reason: s.over ? s.reason : '',
    };
  },
  result(s) {
    if (!s.over) return null;
    const r = { winner: winnerByPoints(s.pts), score: s.pts.slice(), unit: '쌍' };
    if (s.misses >= MAX_MISSES) r.reason = s.reason;
    return r;
  },
};
