// 거짓말 주사위: 각자 주사위 5개를 몰래 굴리고, 번갈아 "두 사람 주사위를 합쳐 ○ 눈이 적어도 N개"라고 부른다.
// 다음 부름은 개수가 더 많거나, 개수가 같으면 눈이 더 커야 한다. 1은 아무 눈으로나 센다(1을 부르면 1만 셈).
// 1로 바꿀 땐 개수를 절반(올림)까지 낮출 수 있고, 1에서 다른 눈으로 갈 땐 두 배 + 1개 이상 불러야 한다.
// "거짓말!"을 외치면 다 열어 보고, 실제 개수가 부른 수 이상이면 외친 사람이, 모자라면 부른 사람이 주사위 1개를 잃는다.
// 잃은 사람이 새로 굴린 다음 판을 먼저 부르고, 주사위를 다 잃으면 진다.
// 부름은 늘 '더 큰 부름'으로만 가고(1로 갔다 돌아오면 개수가 늘어남) 개수는 판 위 주사위 수가 상한이라 판마다 반드시 끝나고,
// 판마다 주사위가 하나씩 줄어 많아야 9판이면 게임이 끝난다.
import { OK, err, other, isInt, range } from './util.js';

export const DICE = 5, FACES = 6;
/** 눈 뒤 조사: 1이, 2가, 3이, 4가, 5가, 6이 */
export const JOSA = ['', '이', '가', '이', '가', '가', '이'];

/** 지금 부름 cur(없으면 null) 다음에 face 눈으로 부를 수 있는 가장 작은 개수. 판 위 주사위(total)보다 많아야 하면 null */
export function minCount(cur, face, total) {
  let n;
  if (!cur) n = 1;                                         // 판 첫 부름은 아무 눈이나 1개부터
  else if (cur.face === 1) n = face === 1 ? cur.n + 1 : cur.n * 2 + 1;
  else if (face === 1) n = Math.ceil(cur.n / 2);           // 1로 갈 땐 절반(올림)까지 낮춰도 됨
  else n = face > cur.face ? cur.n : cur.n + 1;
  return n <= total ? n : null;
}
/** 눈마다 부를 수 있는 가장 작은 개수 [1의, 2의, …, 6의] (못 부르면 null) */
export const minList = (cur, total) => range(1, FACES).map(f => minCount(cur, f, total));
/** 한 단계 위 부름: 1이 아닌 눈 중 (개수, 눈)이 가장 작은 것, 없으면 1, 그것도 없으면 null */
export function nextBid(cur, total) {
  const mins = minList(cur, total);
  let best = null;
  for (let f = 2; f <= FACES; f++) if (mins[f - 1] != null && (!best || mins[f - 1] < best.n)) best = { n: mins[f - 1], face: f };
  return best || (mins[0] != null ? { n: mins[0], face: 1 } : null);
}
/** 주사위들 중 face로 세는 개수(1을 부른 게 아니면 1도 셈) */
export const countFace = (dice, face) => dice.filter(d => d === face || (face !== 1 && d === 1)).length;
export const bidText = b => `${b.face}${JOSA[b.face]} ${b.n}개`;

function roll(s, rng) {
  s.dice = s.count.map(k => Array.from({ length: k }, () => 1 + Math.min(FACES - 1, Math.floor(rng() * FACES))).sort((a, b) => a - b));
}

export default {
  id: 'liardice', title: '거짓말 주사위', icon: '🎲', tagline: '내 주사위만 보고 판 위 개수를 부르는 허세 싸움', kind: '심리',
  rules: [
    `각자 주사위 ${DICE}개를 몰래 굴려요. 내 주사위는 나만 봐요.`,
    '번갈아 "두 사람 주사위를 합쳐 ○ 눈이 적어도 N개"라고 불러요. 다음 부름은 개수가 더 많거나, 개수가 같으면 눈이 더 커야 해요.',
    '1은 어떤 눈으로도 세요(1을 부르면 1만 세요). 1로 바꿀 땐 개수를 절반(올림)까지 낮출 수 있고, 1에서 다른 눈으로 갈 땐 두 배 + 1개 이상 불러야 해요.',
    '부르는 대신 "거짓말!"을 외치면 주사위를 다 열어요. 실제 개수가 부른 수 이상이면 외친 사람이, 모자라면 부른 사람이 주사위 1개를 잃어요.',
    '주사위를 잃은 사람이 새로 굴린 다음 판을 먼저 불러요. 주사위를 다 잃으면 져요.',
  ],
  create(rng, first) {
    const s = { count: [DICE, DICE], dice: [[], []], turn: first, round: 1, starter: first, bid: null, bids: [], rounds: [], over: false, winner: null };
    roll(s, rng);
    return s;
  },
  act(s, seat, a, rng) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type !== 'bid' && a.type !== 'liar') return err('알 수 없는 행동이에요.');
    if (seat !== s.turn) return err('상대 차례예요.');
    const total = s.count[0] + s.count[1];
    if (a.type === 'bid') {
      if (!isInt(a.face, 1, FACES)) return err('부를 눈(1~6)을 골라 주세요.');
      if (!isInt(a.n, 1, total)) return err(`개수는 1~${total}개 중에서 골라 주세요.`);
      const m = minCount(s.bid, a.face, total);
      if (m == null) return err(`${a.face} 눈으로는 더 높게 부를 수 없어요. 다른 눈을 고르거나 "거짓말!"을 외쳐 주세요.`);
      if (a.n < m) return err(`${a.face} 눈은 ${m}개 이상 불러야 해요.`);
      s.bid = { n: a.n, face: a.face, by: seat };
      s.bids.push({ by: seat, n: a.n, face: a.face });
      s.turn = other(seat);
      return OK;
    }
    if (!s.bid) return err('상대가 먼저 불러야 "거짓말!"을 외칠 수 있어요.');
    const actual = countFace([...s.dice[0], ...s.dice[1]], s.bid.face);
    const loser = actual >= s.bid.n ? seat : s.bid.by;
    s.rounds.push({ round: s.round, bids: s.bids, bid: { n: s.bid.n, face: s.bid.face }, by: s.bid.by, caller: seat, actual, loser, dice: s.dice.map(d => d.slice()) });
    s.count[loser]--;
    s.bid = null; s.bids = [];
    if (s.count[loser] === 0) { s.over = true; s.winner = other(loser); return OK; }   // 끝: 마지막 판 주사위는 그대로 둠(공개)
    s.round++; s.starter = loser; s.turn = loser;
    roll(s, rng);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), my = !s.over && s.turn === seat, total = s.count[0] + s.count[1];
    const who = x => x === seat;
    return {
      over: s.over, myTurn: my,
      round: s.round, iStarted: s.starter === seat,
      myDice: s.dice[seat].slice(),                        // 내 주사위(작은 눈부터)
      oppDice: s.over ? s.dice[op].slice() : null,         // 상대 주사위는 끝나야 보임(판마다 공개된 건 rounds에)
      myCount: s.count[seat], oppCount: s.count[op], total,
      bid: s.bid && { n: s.bid.n, face: s.bid.face, mine: who(s.bid.by) },   // 지금 부름
      bids: s.bids.map(b => ({ mine: who(b.by), n: b.n, face: b.face })),   // 이번 판 부름 순서
      minFor: s.over ? [null, null, null, null, null, null] : minList(s.bid, total),   // 눈마다 부를 수 있는 최소 개수(1의 ~ 6의)
      minBid: s.over ? null : nextBid(s.bid, total),       // 한 단계 위 부름(없으면 "거짓말!"뿐)
      canLiar: my && !!s.bid,
      rounds: s.rounds.map(r => ({
        round: r.round, bid: { n: r.bid.n, face: r.bid.face }, bidMine: who(r.by), callerMine: who(r.caller), actual: r.actual, loserMine: who(r.loser),
        bids: r.bids.map(b => ({ mine: who(b.by), n: b.n, face: b.face })),
        myDice: r.dice[seat].slice(), oppDice: r.dice[op].slice(),
      })),
      winner: s.over ? (s.winner === seat ? 'me' : 'opp') : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: s.count.slice(), unit: '남은 주사위', reason: '한쪽 주사위가 다 없어졌어요.' };
  },
};
