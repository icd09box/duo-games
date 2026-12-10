// 네 장 모으기: 1~10 숫자 × 빨·노·초·파 4색 + 검은 0 한 장 = 41장. 각자 4장, 가운데에 3장씩 엎어 둔 보따리 4개.
// 번갈아 각자 4번: 아직 안 바꾼 보따리를 열어(나만 봄) 내 안 펼친 카드 1장과 꼭 바꾸고, 안 펼친 카드 1장을 펼친다.
// 끝에 숫자 4개·색 4개가 모두 다른 네 장(완성)을 겨룬다. 검은 0을 들고 끝나면 무조건 진다.
import { OK, err, other, isInt, shuffle, range } from './util.js';

export const COLORS = ['red', 'yellow', 'green', 'blue'];
export const COLOR_KO = { red: '빨강', yellow: '노랑', green: '초록', blue: '파랑', black: '검정' };
export const ZERO = 40;                 // 카드 번호: 0~39 = 색 × 10 + (숫자 − 1), 40 = 검은 0
export const HAND = 4, BUNDLES = 4, PER_BUNDLE = 3, TURNS = 4;

export const cardOf = id => (id === ZERO ? { n: 0, col: 'black' } : { n: (id % 10) + 1, col: COLORS[Math.floor(id / 10)] });

/** 네 장 평가: 숫자·색 종류 수, 완성(검은 0 없이 숫자 4개·색 4개가 모두 다름), 합, 가장 큰 수, 검은 0 */
export function check(cards) {
  const nums = new Set(cards.map(c => c.n)).size, cols = new Set(cards.map(c => c.col)).size;
  const zero = cards.some(c => c.col === 'black');
  return {
    nums, cols, zero, complete: !zero && cards.length === HAND && nums === HAND && cols === HAND,
    sum: cards.reduce((t, c) => t + c.n, 0), max: Math.max(0, ...cards.map(c => c.n)),
  };
}

/** 끝났을 때 승패: 검은 0 → 완성 여부 → 합 → 가장 큰 한 장 */
export function outcome(s) {
  const ev = [0, 1].map(p => check(s.hands[p].map(cardOf)));
  const z = ev.findIndex(e => e.zero);
  if (z >= 0) return { winner: other(z), why: 'zero', ev };
  const [a, b] = ev;
  if (a.complete && b.complete) {
    if (a.sum !== b.sum) return { winner: a.sum > b.sum ? 0 : 1, why: 'sum', ev };
    if (a.max !== b.max) return { winner: a.max > b.max ? 0 : 1, why: 'max', ev };
    return { winner: -1, why: 'same', ev };
  }
  if (a.complete !== b.complete) return { winner: a.complete ? 0 : 1, why: 'one', ev };
  return { winner: -1, why: 'none', ev };
}
const REASON = {
  zero: '검은 0을 든 쪽이 졌어요',
  sum: '둘 다 완성해서 합으로 겨뤘어요',
  same: '합도 가장 큰 카드도 같아 비겼어요',
  one: '한쪽만 네 장을 완성했어요',
  none: '둘 다 완성하지 못해 비겼어요',
};
export const reasonText = why => REASON[why] || '';

export const canRedraw = (s, seat) => !s.over && s.turn === seat && s.stage === 'open' && s.done[seat] === 0 && !s.redrawn[seat];

/** 펼친 카드 하나로 차례를 마친다 */
function finishTurn(s, seat, i) {
  s.up[seat][i] = true;
  s.history.push({ by: seat, type: 'turn', b: s.cur.b, gave: s.cur.gave, took: s.cur.took, shown: s.hands[seat][i] });
  s.done[seat]++; s.cur = null; s.openB = null;
  if (s.done[0] >= TURNS && s.done[1] >= TURNS) { s.over = true; s.stage = null; return OK; }
  s.turn = other(seat); s.stage = 'open';
  return OK;
}

function play(s, seat, a) {
  if (s.over) return err('게임이 끝났어요.');
  if (seat !== s.turn) return err('상대 차례예요.');
  if (!a || typeof a.type !== 'string') return err('잘못된 요청이에요.');
  const hand = s.hands[seat], up = s.up[seat];
  if (s.stage === 'open') {
    if (a.type === 'redraw') {
      if (!canRedraw(s, seat)) return err('패 다시 받기는 내 첫 차례를 시작할 때 한 번만 할 수 있어요.');
      s.gone[seat].push(...hand);
      s.hands[seat] = s.deck.splice(0, HAND);
      s.redrawn[seat] = true;
      s.history.push({ by: seat, type: 'redraw' });
      return OK;
    }
    if (a.type !== 'open' || !isInt(a.b, 0, BUNDLES - 1)) return err('열 보따리를 골라 주세요.');
    if (s.swapped[seat][a.b]) return err('이미 바꾼 보따리예요. 다른 보따리를 골라 주세요.');
    s.openB = a.b; s.stage = 'swap';
    return OK;
  }
  if (s.stage === 'swap') {
    if (a.type !== 'swap' || !isInt(a.mine, 0, HAND - 1) || !isInt(a.take, 0, PER_BUNDLE - 1)) return err('바꿀 내 카드와 보따리 카드를 하나씩 골라 주세요.');
    if (up[a.mine]) return err('펼친 카드는 바꿀 수 없어요.');
    const bun = s.bundles[s.openB], gave = hand[a.mine], took = bun[a.take];
    hand[a.mine] = took; bun[a.take] = gave;
    s.swapped[seat][s.openB] = true;
    s.cur = { b: s.openB, i: a.mine, gave, took };
    const down = range(0, HAND - 1).filter(i => !up[i]);
    if (down.length === 1) return finishTurn(s, seat, down[0]);   // 마지막 차례: 남은 한 장은 저절로 펼침
    s.stage = 'reveal';
    return OK;
  }
  if (a.type !== 'reveal' || !isInt(a.i, 0, HAND - 1)) return err('펼칠 카드를 골라 주세요.');
  if (up[a.i]) return err('이미 펼친 카드예요.');
  return finishTurn(s, seat, a.i);
}

export default {
  id: 'quattro', title: '네 장 모으기', icon: '🌈', tagline: '숫자도 색도 다 다른 네 장, 보따리에서 바꿔 모으기', kind: '심리',
  rules: [
    '카드는 1~10 숫자 × 빨·노·초·파 4색과 검은 0 한 장(41장). 각자 4장을 받고, 가운데에 3장씩 엎어 둔 보따리 4개가 있어요.',
    `번갈아 각자 ${TURNS}번 해요. 내 차례엔 아직 안 바꾼 보따리 하나를 열어(나만 봐요) 내 안 펼친 카드 1장과 꼭 바꾸고, 안 펼친 카드 1장을 펼쳐 보여요.`,
    '펼친 카드는 다시 못 바꿔요. 보따리마다 한 번씩만 바꿀 수 있고, 내가 넣은 카드는 상대가 그 보따리를 열면 가져갈 수 있어요.',
    '처음 내 차례를 시작할 때 한 번, 손패 4장을 남은 더미에서 새로 받을 수 있어요(원래 4장은 빠져요).',
    '끝나면 숫자 4개와 색 4개가 모두 다른 네 장(완성)을 겨뤄요. 완성한 쪽이 이기고, 둘 다면 합이 큰 쪽(같으면 가장 큰 한 장). 둘 다 못 하면 비겨요.',
    '검은 0을 들고 끝나면 무조건 져요.',
  ],
  create(rng, first) {
    const deck = shuffle(range(0, ZERO), rng);
    const hands = [deck.splice(0, HAND), deck.splice(0, HAND)];
    const bundles = range(1, BUNDLES).map(() => deck.splice(0, PER_BUNDLE));
    const no = n => Array(n).fill(false);
    return {
      hands, up: [no(HAND), no(HAND)], bundles, swapped: [no(BUNDLES), no(BUNDLES)], deck, gone: [[], []],
      turn: first, stage: 'open', openB: null, cur: null, done: [0, 0], redrawn: [false, false], step: 0, history: [], over: false,
    };
  },
  act(s, seat, a) {
    const r = play(s, seat, a);
    if (r.ok) s.step++;
    return r;
  },
  view(s, seat) {
    const op = other(seat), show = s.over, mineNow = !s.over && s.turn === seat;
    const hand = s.hands[seat].map((id, i) => ({ ...cardOf(id), up: s.up[seat][i] }));
    const oppHand = s.hands[op].map((id, i) => (s.up[op][i] || show ? { ...cardOf(id), up: s.up[op][i] } : { n: null, col: null, up: false }));
    const fin = show ? outcome(s) : null;
    return {
      over: s.over, myTurn: mineNow, stage: s.stage, step: s.step,
      hand, oppHand,
      bundles: s.bundles.map((b, i) => ({ mine: s.swapped[seat][i], opp: s.swapped[op][i], open: s.openB === i, cards: show ? b.map(cardOf) : null })),
      openB: s.openB,
      openCards: mineNow && s.openB != null ? s.bundles[s.openB].map(cardOf) : null,
      cur: mineNow && s.cur ? { b: s.cur.b, i: s.cur.i, gave: cardOf(s.cur.gave), took: cardOf(s.cur.took) } : null,
      canRedraw: canRedraw(s, seat), iRedrew: s.redrawn[seat], oppRedrew: s.redrawn[op],
      turnsLeft: TURNS - s.done[seat], oppTurnsLeft: TURNS - s.done[op],
      check: check(hand), oppCheck: show ? check(oppHand) : null,
      myGone: s.gone[seat].map(cardOf), oppGone: show ? s.gone[op].map(cardOf) : null,
      history: s.history.map(h => {
        const by = h.by === seat ? 'me' : 'opp';
        if (h.type === 'redraw') return { by, type: 'redraw' };
        const known = h.by === seat || show;
        return { by, type: 'turn', b: h.b, shown: cardOf(h.shown), gave: known ? cardOf(h.gave) : null, took: known ? cardOf(h.took) : null };
      }),
      final: fin && { winner: fin.winner === -1 ? 'draw' : fin.winner === seat ? 'me' : 'opp', why: fin.why },
    };
  },
  result(s) {
    if (!s.over) return null;
    const o = outcome(s), [a, b] = o.ev;
    const r = { winner: o.winner, reason: reasonText(o.why) };
    if (a.complete && b.complete) {
      r.score = [a.sum, b.sum]; r.unit = '합';
      if (o.why === 'max') { r.tiebreak = [a.max, b.max]; r.tiebreakWhy = '합이 같아 가장 큰 한 장으로'; delete r.reason; }
    }
    return r;
  },
};
