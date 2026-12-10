// 99 입찰: 99점을 9판에 나눠 몰래 건다. 먼저 거는 사람의 금액은 한 자리(흰)인지 두 자리(검정)인지만 보인다.
import { OK, err, other, isInt, decided, winnerByPoints } from './util.js';

const ROUNDS = 9, START = 99;
const turnOf = s => (s.over ? null : s.bid == null ? s.lead : other(s.lead));
const digits = n => (n >= 10 ? 'black' : 'white');
/** 남은 점수 단계(불 5칸): 0이면 0칸, 1~20은 1칸 … 81~99는 5칸 */
export const lamps = n => Math.ceil(n / 20);

export default {
  id: 'bid99', title: '99 입찰', icon: '💯', tagline: '99점을 9판에 나눠 거는 눈치 싸움', kind: '심리전',
  rules: [
    '각자 99점을 가지고 9판을 해요. 판마다 0점 이상 남은 점수 안에서 몰래 걸어요.',
    '먼저 거는 사람이 걸면, 상대는 그 금액이 한 자리(0~9, 흰색)인지 두 자리(10 이상, 검정)인지만 보고 걸어요.',
    '많이 건 쪽이 그 판을 가져가요. 같으면 아무도 못 가져가요. 건 점수는 이기든 지든 사라져요.',
    '상대의 남은 점수는 불 5칸으로만 보여요(1칸 = 20점 단위).',
    '이긴 사람이 다음 판에 먼저 걸어요. 9판 뒤 많이 가져간 쪽이 이겨요.',
  ],
  create(rng, first) { return { left: [START, START], pts: [0, 0], lead: first, bid: null, history: [], round: 1, over: false }; },
  act(s, seat, a) {
    if (seat !== turnOf(s)) return err('상대 차례예요.');
    if (a.type !== 'bid' || !isInt(a.n, 0, s.left[seat])) return err(`0~${s.left[seat]}점 사이로 걸어 주세요.`);
    s.left[seat] -= a.n;
    if (s.bid == null) { s.bid = a.n; return OK; }
    const lead = s.lead, ln = s.bid, fn = a.n;
    const winner = ln === fn ? -1 : ln > fn ? lead : other(lead);
    if (winner >= 0) s.pts[winner]++;
    const bids = []; bids[lead] = ln; bids[other(lead)] = fn;
    s.history.push({ round: s.round, lead, bids, winner });
    s.bid = null; if (winner >= 0) s.lead = winner; s.round++;
    if (s.round > ROUNDS || decided(s.pts, ROUNDS - s.round + 1)) s.over = true;
    return OK;
  },
  view(s, seat) {
    const op = other(seat), t = turnOf(s);
    return {
      round: Math.min(s.round, ROUNDS), rounds: ROUNDS, pts: s.pts, myTurn: t === seat, leading: t === seat && s.bid == null,
      myLeft: s.left[seat], oppLamps: lamps(s.left[op]), oppLeft: s.over ? s.left[op] : null,
      pending: s.bid != null && seat !== s.lead ? digits(s.bid) : null,
      myPending: s.bid != null && seat === s.lead ? s.bid : null,
      history: s.history.map(h => ({ round: h.round, iLed: h.lead === seat, mine: h.bids[seat], oppDigits: digits(h.bids[op]), opp: s.over ? h.bids[op] : null, winner: h.winner })),
      over: s.over,
    };
  },
  result(s) { return s.over ? { winner: winnerByPoints(s.pts), score: s.pts, unit: '판' } : null; },
};
