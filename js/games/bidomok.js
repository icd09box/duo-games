// 입찰 오목: 9×9 판, 각자 30점. 라운드마다 제안자가 한 줄로 이어진 빈 칸 3개를 고르면 둘이 몰래 점수를 건다.
// 많이 건 쪽이 그 점수를 내고 세 칸 중 하나에 먼저 놓고, 다른 사람은 남은 두 칸 중 하나에 공짜로 놓는다(한 칸은 빈 채로).
import { OK, err, other, isInt } from './util.js';
import { emptyBoard, isCell, sameCell, fiveAt, lineReason, emptyTriples, asTriple } from './omok-util.js';

const START = 30, MAX_ROUNDS = 60;

/** 지금 그 자리가 할 일이 있는지 */
function turnFor(s, seat) {
  if (s.over) return false;
  if (s.stage === 'propose') return s.proposer === seat;
  if (s.stage === 'bid') return s.bids[seat] == null;
  return s.placer === seat;
}

/** 둘 다 걸었으면 공개: 많이 건 쪽이 내고 먼저 놓는다. 같으면 아무도 안 내고 제안자가 아닌 쪽이 먼저 */
function reveal(s) {
  const [b0, b1] = s.bids, tie = b0 === b1;
  const first = tie ? other(s.proposer) : b0 > b1 ? 0 : 1;
  if (!tie) s.pts[first] -= s.bids[first];
  s.history.push({ round: s.round, proposer: s.proposer, bids: [b0, b1], first, tie, placed: [] });
  s.stage = 'place'; s.placer = first;
}

function endRound(s) {
  s.round++; s.proposer = other(s.proposer);
  s.stage = 'propose'; s.cells = null; s.bids = [null, null]; s.placer = null;
  if (s.round > MAX_ROUNDS) { s.over = true; s.winner = -1; s.reason = `${MAX_ROUNDS}라운드가 지났어요.`; }
  else if (!emptyTriples(s.board).length) { s.over = true; s.winner = -1; s.reason = '빈 칸 세 개가 이어진 줄이 더 없어요.'; }
}

export default {
  id: 'bidomok', title: '입찰 오목', icon: '💰', tagline: '세 칸을 걸고 점수로 입찰하는 오목', kind: '심리전',
  rules: [
    `9×9 판에서 각자 ${START}점을 들고 시작해요. 가로·세로·대각선으로 내 돌 5개 이상을 이으면 바로 이겨요.`,
    '라운드마다 제안자가 한 줄로 이어진 빈 칸 3개를 골라요. 제안자는 라운드마다 번갈아 맡아요.',
    '둘 다 몰래 점수를 걸어요(0점도 돼요). 상대가 걸었는지만 보이고 금액은 안 보여요.',
    '많이 건 쪽이 건 점수를 내고 세 칸 중 하나에 먼저 돌을 놓아요. 다른 사람은 남은 두 칸 중 하나에 공짜로 놓아요. 한 칸은 비어요.',
    '같은 금액이면 아무도 안 내고, 제안자가 아닌 쪽이 먼저 놓아요.',
    `빈 칸 3개가 한 줄로 이어진 곳이 더 없거나 ${MAX_ROUNDS}라운드가 지나면 비겨요.`,
  ],
  create(rng, first) {
    return { board: emptyBoard(), pts: [START, START], round: 1, proposer: first, stage: 'propose', cells: null, bids: [null, null], placer: null, history: [], over: false, winner: null, line: null, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type === 'propose') {
      if (s.stage !== 'propose') return err('지금은 칸을 고를 때가 아니에요.');
      if (s.proposer !== seat) return err('이번 라운드는 상대가 칸을 골라요.');
      const t = asTriple(a.cells);
      if (!t) return err('한 줄로 이어진 세 칸을 골라 주세요.');
      if (!t.every(([r, c]) => s.board[r][c] == null)) return err('빈 칸 세 개를 골라 주세요.');
      s.cells = t; s.stage = 'bid'; s.bids = [null, null];
      return OK;
    }
    if (a.type === 'bid') {
      if (s.stage !== 'bid') return err('지금은 점수를 걸 때가 아니에요.');
      if (s.bids[seat] != null) return err('이미 걸었어요.');
      if (!isInt(a.n, 0, s.pts[seat])) return err(`0~${s.pts[seat]}점 사이로 걸어 주세요.`);
      s.bids[seat] = a.n;
      if (s.bids[other(seat)] != null) reveal(s);
      return OK;
    }
    if (a.type === 'pick') {
      if (s.stage !== 'place') return err('지금은 돌을 놓을 때가 아니에요.');
      if (s.placer !== seat) return err('상대가 놓을 차례예요.');
      if (!isCell(a.to)) return err('놓을 칸을 골라 주세요.');
      const [r, c] = a.to;
      if (!s.cells.some(p => sameCell(p, a.to))) return err('고른 세 칸 중에서 놓아 주세요.');
      if (s.board[r][c] != null) return err('이미 돌이 있는 칸이에요.');
      s.board[r][c] = seat;
      const h = s.history[s.history.length - 1];
      h.placed.push({ seat, to: [r, c] });
      const line = fiveAt(s.board, r, c);
      if (line) { s.over = true; s.winner = seat; s.line = line; s.reason = lineReason(line); return OK; }
      if (h.placed.length === 1) s.placer = other(seat);
      else endRound(s);
      return OK;
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat), rel = x => (x == null ? 0 : x === seat ? 1 : 2);
    const last = s.history[s.history.length - 1];
    return {
      over: s.over, myTurn: turnFor(s, seat),
      stage: s.over ? 'over' : s.stage,            // propose | bid | place | over
      round: Math.min(s.round, MAX_ROUNDS), maxRounds: MAX_ROUNDS,
      myLeft: s.pts[seat], oppLeft: s.pts[op], start: START,
      iPropose: s.proposer === seat,
      board: s.board.map(row => row.map(rel)),      // 0 빈 칸 · 1 내 돌 · 2 상대 돌
      cells: s.cells,                                // 이번 라운드에 제안된 세 칸(없으면 null)
      triples: !s.over && s.stage === 'propose' && s.proposer === seat ? emptyTriples(s.board) : null,
      myBid: !s.over && s.stage === 'bid' ? s.bids[seat] : null,
      oppBidDone: !s.over && s.stage === 'bid' && s.bids[op] != null,   // 걸었는지만, 금액은 비공개
      placeStep: !s.over && s.stage === 'place' ? last.placed.length : null,   // 0 먼저 놓기 · 1 공짜로 놓기
      history: s.history.map(h => ({
        round: h.round, iProposed: h.proposer === seat, mine: h.bids[seat], opp: h.bids[op],
        first: h.first === seat ? 'me' : 'opp', tie: h.tie,
      })),
      recent: last ? last.placed.map(p => p.to) : [],  // 가장 최근 라운드에 놓인 돌
      line: s.over ? s.line : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: s.reason };
  },
};
