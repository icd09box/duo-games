// 해달별 컵: 컵 9개에 해·달·별이 3개씩 숨어 있다. 처음에 각자 컵 3개를 몰래 본다(서로 겹치지 않음, 상대가 어느 컵을 봤는지는 앎).
// 1번 컵부터 차례로, 칩이 적은 사람이 먼저 기호 하나에 X칩, 다른 사람은 2X칩(모자라면 전부)을 건다.
// 컵을 열어 맞히면 건 칩의 2배를 더 받고, 틀리면 건 칩을 잃는다(두 사람 사이가 아니라 은행과의 내기).
import { OK, err, other, isInt, shuffle, range, winnerByPoints } from './util.js';

export const SYMS = ['sun', 'moon', 'star'];
export const SYM_KO = { sun: '해', moon: '달', star: '별' };
export const SYM_ICON = { sun: '☀️', moon: '🌙', star: '⭐' };
export const CUPS = 9;
const EACH = 3, PEEK = 3, START = 10;

/** 이번 컵에서 먼저 거는 사람: 칩이 적은 쪽, 같으면 직전 컵에서 나중에 건 사람(첫 컵은 first) */
export const leaderOf = s => (s.chips[0] < s.chips[1] ? 0 : s.chips[1] < s.chips[0] ? 1 : s.tieLead);
/** 먼저 거는 칩의 최대: 상대 칩의 절반(내림, 최소 1), 내 칩 이하 */
export const maxLead = s => Math.min(s.chips[s.leader], Math.max(1, Math.floor(s.chips[other(s.leader)] / 2)));
/** 나중에 거는 칩: 정확히 2X, 모자라면 전부 */
const followNeed = s => Math.min(2 * s.lead.n, s.chips[other(s.leader)]);

function historyFor(h, seat) {
  return { cup: h.cup, sym: h.sym, iLed: h.leader === seat, mine: { ...h.bets[seat] }, opp: { ...h.bets[other(seat)] } };
}

export default {
  id: 'sunmoon', title: '해달별 컵', icon: '☀️', tagline: '컵 속 해·달·별에 칩을 거는 눈치 싸움', kind: '심리',
  rules: [
    `컵 ${CUPS}개에 해·달·별이 ${EACH}개씩 숨어 있어요. 처음에 각자 컵 ${PEEK}개를 몰래 봐요(서로 겹치지 않아요). 상대가 어느 컵을 봤는지는 보이지만 무엇인지는 몰라요.`,
    `각자 칩 ${START}개. 1번 컵부터 하나씩, 칩이 적은 사람이 먼저 기호 하나에 걸어요(같으면 직전 컵에서 나중에 건 사람이 먼저).`,
    '먼저 거는 칩은 1개부터 상대 칩의 절반까지예요(최소 1개, 내 칩 이하).',
    '다른 사람은 꼭 그 두 배를 기호 하나에 걸어요. 칩이 모자라면 전부, 같은 기호도 괜찮아요.',
    '컵을 열어 맞힌 사람은 건 칩의 2배를 더 받고, 틀린 사람은 건 칩을 잃어요.',
    `${CUPS}컵을 다 열거나 누가 칩이 0개가 되면 끝. 칩이 많은 쪽이 이겨요.`,
  ],
  create(rng, first) {
    const cups = shuffle(SYMS.flatMap(x => Array(EACH).fill(x)), rng);
    const order = shuffle(range(0, CUPS - 1), rng);
    const byNum = (x, y) => x - y;
    const seen = [order.slice(0, PEEK).sort(byNum), order.slice(PEEK, 2 * PEEK).sort(byNum)];
    return { cups, seen, chips: [START, START], at: 0, tieLead: first, leader: first, stage: 'lead', lead: null, history: [], over: false, end: null };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    const turn = s.stage === 'lead' ? s.leader : other(s.leader);
    if (seat !== turn) return err('상대 차례예요.');
    if (!a || a.type !== 'bet' || !SYMS.includes(a.sym)) return err('해·달·별 중 하나를 골라 걸어 주세요.');
    if (s.stage === 'lead') {
      const max = maxLead(s);
      if (!isInt(a.n, 1, max)) return err(max === 1 ? '이번엔 1칩만 걸 수 있어요.' : `1~${max}칩을 걸 수 있어요.`);
      s.lead = { sym: a.sym, n: a.n };
      s.stage = 'follow';
      return OK;
    }
    // 나중에 거는 사람: 칩 수는 정해져 있다(보낸 n은 보지 않음). 걸고 나면 컵 공개·정산
    const L = s.leader, sym = s.cups[s.at];
    const bets = [null, null];
    bets[L] = s.lead; bets[seat] = { sym: a.sym, n: followNeed(s) };
    const rec = bets.map(b => ({ sym: b.sym, n: b.n, gain: b.sym === sym ? 2 * b.n : -b.n }));
    rec.forEach((b, p) => { s.chips[p] += b.gain; });
    s.history.push({ cup: s.at, sym, leader: L, bets: rec });
    s.at++; s.tieLead = seat; s.lead = null;
    if (s.at >= CUPS || s.chips[0] <= 0 || s.chips[1] <= 0) {
      s.over = true; s.stage = null; s.end = s.chips[0] <= 0 || s.chips[1] <= 0 ? 'broke' : 'all';
      return OK;
    }
    s.leader = leaderOf(s); s.stage = 'lead';
    return OK;
  },
  view(s, seat) {
    const op = other(seat), opened = s.history.length;
    const turn = s.over ? -1 : s.stage === 'lead' ? s.leader : other(s.leader);
    const cups = s.cups.map((sym, i) => {
      const open = i < opened, iSaw = s.seen[seat].includes(i), oppSaw = s.seen[op].includes(i);
      return { sym: open || iSaw || s.over ? sym : null, open, iSaw, oppSaw };
    });
    // 남은 기호 = 3 − 이미 열린 수(열린 컵만 보고 센다)
    const left = Object.fromEntries(SYMS.map(x => [x, EACH - s.history.filter(h => h.sym === x).length]));
    const history = s.history.map(h => historyFor(h, seat));
    return {
      over: s.over, myTurn: turn === seat, total: CUPS,
      at: s.at, stage: s.stage, iLead: !s.over && s.leader === seat,
      chips: s.chips.slice(), cups, left,
      lead: s.lead ? { ...s.lead } : null,
      maxLead: s.over ? null : maxLead(s),
      need: s.stage === 'follow' ? followNeed(s) : null,
      history, last: history.length ? history[history.length - 1] : null,
      end: s.end,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: winnerByPoints(s.chips), score: s.chips.slice(), unit: '칩', reason: s.end === 'broke' ? '칩이 0개가 된 사람이 나와서 끝났어요' : `${CUPS}컵을 다 열었어요` };
  },
};
