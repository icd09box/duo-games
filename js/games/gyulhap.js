// 셋 맞추기: 카드마다 모양·색·바탕이 하나씩(각 3가지, 27종). 9장을 3×3으로 깔고,
// 속성마다 "셋 다 같거나 셋 다 다른" 세 장(합)을 먼저 외치는 빨리 하기. 남은 합이 없으면 "결".
// 둘 다 아무 때나 행동할 수 있고, 방장이 먼저 받은 행동부터 처리한다.
import { OK, err, isInt, shuffle, range, winnerByPoints } from './util.js';

const ROUNDS = 5, LIMIT = 60, N = 9;

/** 카드 번호(0~26) → 모양·색·바탕(각 0~2) */
export const attrsOf = k => ({ shape: Math.floor(k / 9), color: Math.floor(k / 3) % 3, fill: k % 3 });
/** 세 장이 합인지: 속성마다 셋 다 같거나 셋 다 다름(0~2 값이면 합이 3의 배수) */
export function isHap(a, b, c) {
  const x = attrsOf(a), y = attrsOf(b), z = attrsOf(c);
  return ['shape', 'color', 'fill'].every(k => (x[k] + y[k] + z[k]) % 3 === 0);
}
/** 판(카드 번호 9개)의 모든 합: 작은 자리 번호부터 [i, j, k] */
export function hapsOf(board) {
  const out = [];
  for (let i = 0; i < board.length; i++) for (let j = i + 1; j < board.length; j++) for (let k = j + 1; k < board.length; k++) {
    if (isHap(board[i], board[j], board[k])) out.push([i, j, k]);
  }
  return out;
}
const sameSet = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** 27종 중 서로 다른 9장. 합이 하나도 없는 판은 다시 뽑는다 */
function newBoard(rng) {
  let b = null;
  for (let tries = 0; tries < 100; tries++) {
    b = shuffle(range(0, 26), rng).slice(0, N);
    if (hapsOf(b).length) return b;
  }
  return [0, 1, 2, 3, 4, 5, 6, 7, 8];   // 여기까지 올 일은 거의 없음(이 판은 합이 있음)
}

function endRound(s, end, by) {
  const board = s.boards[s.round - 1];
  s.history.push({ round: s.round, board, haps: hapsOf(board), found: s.found, end, by });
  s.round++; s.found = []; s.moves = 0;
  if (s.round > ROUNDS) s.over = true;
}
function countMove(s) { s.moves++; if (s.moves >= LIMIT) endRound(s, 'limit', null); }

export default {
  id: 'gyulhap', title: '셋 맞추기', icon: '🔷', tagline: '조건에 맞는 카드 세 장을 먼저 외치기(빨리 하기)', kind: '눈치',
  rules: [
    '카드마다 모양(원·세모·네모), 색(빨강·노랑·파랑), 바탕(흰색·회색·검정)이 하나씩 있어요. 27종 중 9장을 3×3으로 깔아요.',
    '세 장이 모양·색·바탕 각각 "셋 다 같거나 셋 다 다르면" 합이에요.',
    '합을 찾으면 아무 때나 "합!": 처음 나온 합이면 +1점, 이미 나왔거나 합이 아니면 −1점이에요(0점 아래로는 안 내려가요).',
    '남은 합이 없다고 생각하면 "결!": 정말 없으면 +3점과 다음 라운드, 아직 남아 있으면 −1점이에요.',
    `라운드마다 새 9장, ${ROUNDS}라운드 뒤 점수가 많은 쪽이 이겨요. 한 라운드에 둘이 합쳐 ${LIMIT}번 행동하면 남은 합을 공개하고 넘어가요.`,
  ],
  create(rng) {
    return { boards: Array.from({ length: ROUNDS }, () => newBoard(rng)), round: 1, pts: [0, 0], found: [], moves: 0, last: null, history: [], over: false };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    const board = s.boards[s.round - 1];
    if (a.type === 'hap') {
      const c = a.cards;
      if (!Array.isArray(c) || c.length !== 3 || !c.every(i => isInt(i, 0, N - 1)) || new Set(c).size !== 3) return err('서로 다른 카드 3장을 골라 주세요.');
      const cards = c.slice().sort((x, y) => x - y);
      const dup = s.found.some(f => sameSet(f.cards, cards));
      const why = dup ? 'dup' : isHap(board[cards[0]], board[cards[1]], board[cards[2]]) ? 'new' : 'no';
      const gain = why === 'new' ? 1 : s.pts[seat] > 0 ? -1 : 0;
      if (why === 'new') s.found.push({ cards, seat });
      s.pts[seat] += gain;
      s.last = { seat, type: 'hap', cards, why, gain, round: s.round };
      countMove(s);
      return OK;
    }
    if (a.type === 'gyul') {
      const left = hapsOf(board).length - s.found.length;
      if (left <= 0) {
        s.pts[seat] += 3;
        s.last = { seat, type: 'gyul', cards: null, why: 'clear', gain: 3, round: s.round };
        endRound(s, 'gyul', seat);
        return OK;
      }
      const gain = s.pts[seat] > 0 ? -1 : 0;
      s.pts[seat] += gain;
      s.last = { seat, type: 'gyul', cards: null, why: 'left', gain, round: s.round };
      countMove(s);
      return OK;
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const rel = x => (x == null ? null : x === seat ? 'me' : 'opp');
    const h = s.history[s.history.length - 1];
    const whoFound = (hist, t) => { const f = hist.found.find(x => sameSet(x.cards, t)); return f ? rel(f.seat) : null; };
    const cur = s.boards[Math.min(s.round, ROUNDS) - 1];
    return {
      over: s.over, myTurn: !s.over,                       // 빨리 하기: 끝나기 전엔 둘 다 언제든 할 수 있어요
      round: Math.min(s.round, ROUNDS), rounds: ROUNDS,
      cards: s.over ? null : cur.map(attrsOf),             // 이번 라운드 9장(공개). 다음 라운드 판은 안 보냄
      pts: s.pts.slice(),                                  // [자리0, 자리1]
      found: s.over ? [] : s.found.map(f => ({ cards: f.cards.slice(), by: rel(f.seat) })),   // 이번 라운드에 나온 합
      movesLeft: s.over ? 0 : LIMIT - s.moves, limit: LIMIT,
      last: s.last && { by: rel(s.last.seat), type: s.last.type, cards: s.last.cards && s.last.cards.slice(), why: s.last.why, gain: s.last.gain, round: s.last.round },
      // 끝난 라운드만 그 판과 합 전체 공개(이번 라운드의 남은 합 개수는 숨김)
      lastRound: h ? { round: h.round, end: h.end, by: rel(h.by), cards: h.board.map(attrsOf), haps: h.haps.map(t => ({ cards: t.slice(), by: whoFound(h, t) })) } : null,
      history: s.history.map(x => ({
        round: x.round, total: x.haps.length, end: x.end, by: rel(x.by),
        mine: x.found.filter(f => f.seat === seat).length, opp: x.found.filter(f => f.seat !== seat).length,
      })),
    };
  },
  result(s) { return s.over ? { winner: winnerByPoints(s.pts), score: s.pts.slice(), unit: '점' } : null; },
};
