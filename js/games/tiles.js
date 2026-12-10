// 흑백 숫자패: 0~8 숫자패 9장씩. 먼저 내는 사람이 엎어 내면 상대는 색만 보고 받아 낸다. 큰 수가 1점, 숫자는 끝날 때까지 비공개.
import { OK, err, other, isInt, range, tileColor, decided, winnerByPoints } from './util.js';

const ROUNDS = 9;
const turnOf = s => (s.over ? null : s.played == null ? s.lead : other(s.lead));

export default {
  id: 'tiles', title: '흑백 숫자패', icon: '⚫', tagline: '숫자는 숨기고 색만 보이는 9판 승부', kind: '심리전',
  rules: [
    '각자 0~8 숫자패 9장으로 시작해요. 짝수(0·2·4·6·8)는 검정, 홀수(1·3·5·7)는 흰색이에요.',
    '먼저 내는 사람이 패 1장을 엎어서 내면, 상대는 그 패의 색만 보고 자기 패 1장을 내요.',
    '숫자가 큰 쪽이 1점, 같으면 둘 다 0점. 낸 숫자는 끝날 때까지 공개되지 않고 누가 이겼는지만 알려 줘요.',
    '이긴 사람이 다음 판에 먼저 내요(비기면 그대로).',
    '9판 뒤 점수가 많은 쪽이 이겨요. 남은 판을 다 이겨도 못 따라잡으면 바로 끝나요.',
  ],
  create(rng, first) { return { hands: [range(0, 8), range(0, 8)], pts: [0, 0], lead: first, played: null, history: [], round: 1, over: false }; },
  act(s, seat, a) {
    if (a.type !== 'play' || !isInt(a.n, 0, 8)) return err('낼 패를 골라 주세요.');
    if (seat !== turnOf(s)) return err('상대 차례예요.');
    const h = s.hands[seat], i = h.indexOf(a.n);
    if (i < 0) return err('이미 낸 패예요.');
    h.splice(i, 1);
    if (s.played == null) { s.played = a.n; return OK; }
    const lead = s.lead, ln = s.played, fn = a.n;
    const winner = ln === fn ? -1 : ln > fn ? lead : other(lead);
    if (winner >= 0) s.pts[winner]++;
    const nums = []; nums[lead] = ln; nums[other(lead)] = fn;
    s.history.push({ round: s.round, lead, nums, winner });
    s.played = null; if (winner >= 0) s.lead = winner; s.round++;
    if (s.round > ROUNDS || decided(s.pts, ROUNDS - s.round + 1)) s.over = true;
    return OK;
  },
  view(s, seat) {
    const op = other(seat), t = turnOf(s);
    return {
      round: Math.min(s.round, ROUNDS), rounds: ROUNDS, pts: s.pts, myTurn: t === seat,
      leading: t === seat && s.played == null,
      hand: s.hands[seat],
      oppLeft: { black: s.hands[op].filter(n => n % 2 === 0).length, white: s.hands[op].filter(n => n % 2 === 1).length },
      pendingColor: s.played != null && seat !== s.lead ? tileColor(s.played) : null,
      myPending: s.played != null && seat === s.lead ? s.played : null,
      history: s.history.map(h => ({ round: h.round, iLed: h.lead === seat, mine: h.nums[seat], oppColor: tileColor(h.nums[op]), opp: s.over ? h.nums[op] : null, winner: h.winner })),
      over: s.over,
    };
  },
  result(s) { return s.over ? { winner: winnerByPoints(s.pts), score: s.pts, unit: '점' } : null; },
};
