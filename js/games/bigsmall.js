// 크다 작다: 기준 카드 하나가 펼쳐지고, 숨기는 사람만 본 비밀 카드가 기준보다 큰지 작은지 말한다(거짓말 가능). 상대는 믿을지 의심할지 고르고 점수를 건다.
import { OK, err, other, isInt, shuffle, range, winnerByPoints } from './util.js';

const ROUNDS = 10, START = 10, MAX_STAKE = 3;
const freshDeck = rng => shuffle([...range(1, 13), ...range(1, 13)], rng);
const role = s => (s.stage === 'claim' ? s.hider : other(s.hider));

function deal(s, rng) {
  if (s.deck.length < 4) s.deck = freshDeck(rng);
  s.open = s.deck.pop();
  let i = s.deck.findIndex(n => n !== s.open);   // 기준과 같은 수는 피한다
  s.hidden = s.deck.splice(i, 1)[0];
  s.claim = null; s.stage = 'claim';
}
export const stakeMax = s => Math.min(MAX_STAKE, s.pts[0], s.pts[1]);

export default {
  id: 'bigsmall', title: '크다 작다', icon: '⚖️', tagline: '비밀 카드가 큰지 작은지, 믿을까 말까', kind: '심리전',
  rules: [
    `각자 ${START}점으로 ${ROUNDS}판. 판마다 숨기는 사람과 맞히는 사람이 번갈아 바뀌어요.`,
    '1~13 카드 중 기준 카드 한 장이 펼쳐져요. 숨기는 사람만 비밀 카드 한 장을 봐요(기준과 같은 수는 안 나와요).',
    '숨기는 사람이 "기준보다 크다" 또는 "작다"고 말해요. 거짓말해도 돼요.',
    `맞히는 사람은 믿을지 의심할지 고르고 1~${MAX_STAKE}점을 걸어요. 맞히면 숨긴 사람이 건 만큼 주고, 틀리면 맞히는 사람이 줘요.`,
    `${ROUNDS}판 뒤(또는 누가 0점이 되면) 점수가 많은 쪽이 이겨요.`,
  ],
  create(rng, first) {
    const s = { deck: freshDeck(rng), pts: [START, START], round: 1, hider: first, stage: 'claim', last: null, over: false };
    deal(s, rng);
    return s;
  },
  act(s, seat, a, rng) {
    if (seat !== role(s)) return err('상대 차례예요.');
    if (s.stage === 'claim') {
      if (a.type !== 'claim' || typeof a.big !== 'boolean') return err('크다/작다를 골라 주세요.');
      s.claim = a.big; s.stage = 'guess'; return OK;
    }
    if (a.type !== 'guess' || typeof a.believe !== 'boolean' || !isInt(a.stake, 1, stakeMax(s))) return err(`믿을지 정하고 1~${stakeMax(s)}점을 걸어 주세요.`);
    const big = s.hidden > s.open, guessBig = a.believe ? s.claim : !s.claim, right = guessBig === big;
    const guesser = seat, from = right ? s.hider : guesser, to = other(from);
    s.pts[from] -= a.stake; s.pts[to] += a.stake;
    s.last = { round: s.round, hider: s.hider, open: s.open, hidden: s.hidden, claim: s.claim, lied: s.claim !== big, believe: a.believe, stake: a.stake, right };
    s.round++; s.hider = other(s.hider);
    if (s.round > ROUNDS || s.pts[0] <= 0 || s.pts[1] <= 0) { s.over = true; s.stage = null; return OK; }
    deal(s, rng);
    return OK;
  },
  view(s, seat) {
    const l = s.last;
    return {
      round: Math.min(s.round, ROUNDS), rounds: ROUNDS, pts: s.pts, over: s.over,
      iHide: s.hider === seat, stage: s.stage, myTurn: !s.over && role(s) === seat,
      open: s.over ? null : s.open, hidden: !s.over && s.hider === seat ? s.hidden : null,
      claim: s.stage === 'guess' ? s.claim : null, stakeMax: stakeMax(s),
      last: l && { ...l, iHid: l.hider === seat, iWon: (l.hider === seat) !== l.right },
    };
  },
  result(s) { return s.over ? { winner: winnerByPoints(s.pts), score: s.pts, unit: '점' } : null; },
};
