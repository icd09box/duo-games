// 리버시: 8×8 판, 가운데 네 칸에 두 색을 엇갈려 놓고 시작. 먼저 하는 사람(first)이 검은 돌.
// 상대 돌을 내 돌 사이에 한 줄 이상 끼우는 빈 칸에만 두고, 끼운 돌은 8방향 모두 뒤집는다.
// 둘 곳이 없으면 자동으로 넘어가고(기록에 남김), 둘 다 없으면 끝. 돌이 많은 쪽 승, 같으면 무승부.
import { OK, err, other, isInt } from './util.js';

export const SIZE = 8;
export const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

/** (r, c)에 who가 두면 뒤집히는 칸 목록. 빈 칸이 아니거나 하나도 못 뒤집으면 [] */
export function flipsAt(board, r, c, who) {
  if (!inside(r, c) || board[r][c] != null) return [];
  const op = other(who), out = [];
  for (const [dr, dc] of DIRS) {
    const line = [];
    let y = r + dr, x = c + dc;
    while (inside(y, x) && board[y][x] === op) { line.push([y, x]); y += dr; x += dc; }
    if (line.length && inside(y, x) && board[y][x] === who) out.push(...line);
  }
  return out;
}
/** who가 둘 수 있는 칸 [[r, c], ...] (위→아래, 왼→오 순서) */
export function legalMoves(board, who) {
  const out = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (flipsAt(board, r, c, who).length) out.push([r, c]);
  return out;
}
export const countOf = (board, who) => board.reduce((n, row) => n + row.filter(x => x === who).length, 0);

function finish(s) {
  const n0 = countOf(s.board, 0), n1 = countOf(s.board, 1);
  s.over = true;
  s.winner = n0 === n1 ? -1 : n0 > n1 ? 0 : 1;
  s.reason = n0 + n1 === SIZE * SIZE ? '판이 다 찼어요.' : !n0 || !n1 ? '한쪽 돌이 모두 뒤집혔어요.' : '둘 다 둘 곳이 없어요.';
}

export default {
  id: 'reversi', title: '리버시', icon: '🔘', tagline: '상대 돌을 끼워 뒤집고 더 많이 차지하기', kind: '전략',
  rules: [
    '8×8 판 가운데에 검은 돌·흰 돌 두 개씩을 엇갈려 놓고 시작해요. 먼저 하는 사람이 검은 돌이에요.',
    '상대 돌을 내 돌 사이에 한 줄(가로·세로·대각선) 이상 끼우는 빈 칸에만 둘 수 있어요.',
    '끼운 상대 돌은 모두 내 색으로 뒤집혀요. 여러 방향이 한꺼번에 끼면 다 뒤집혀요.',
    '둘 곳이 없으면 차례가 자동으로 상대에게 넘어가요.',
    '둘 다 둘 곳이 없으면(판이 다 차도) 끝나요. 돌이 많은 쪽이 이기고, 같으면 비겨요.',
  ],
  create(rng, first) {
    const black = first === 1 ? 1 : 0, white = other(black);
    const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    board[3][3] = white; board[3][4] = black; board[4][3] = black; board[4][4] = white;
    return { board, black, turn: black, placed: 0, last: null, log: [], over: false, winner: null, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type !== 'place') return err('알 수 없는 행동이에요.');
    if (seat !== s.turn) return err('상대 차례예요.');
    if (!isInt(a.r, 0, SIZE - 1) || !isInt(a.c, 0, SIZE - 1)) return err('놓을 칸을 골라 주세요.');
    if (s.board[a.r][a.c] != null) return err('빈 칸에만 놓을 수 있어요.');
    const flips = flipsAt(s.board, a.r, a.c, seat);
    if (!flips.length) return err('상대 돌을 하나 이상 끼워 뒤집는 자리에만 둘 수 있어요.');
    s.board[a.r][a.c] = seat;
    for (const [r, c] of flips) s.board[r][c] = seat;
    s.placed++;
    s.last = { seat, at: [a.r, a.c], flipped: flips };
    s.log.push({ n: s.placed, seat, at: [a.r, a.c], flips: flips.length, pass: false });
    // 다음 차례: 상대가 둘 곳이 없으면 자동으로 넘김, 둘 다 없으면 끝
    const op = other(seat);
    if (legalMoves(s.board, op).length) s.turn = op;
    else if (legalMoves(s.board, seat).length) { s.log.push({ n: null, seat: op, at: null, flips: 0, pass: true }); s.turn = seat; }
    else finish(s);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), my = !s.over && s.turn === seat;
    const rel = x => (x == null ? 0 : x === seat ? 1 : 2);
    const tail = s.log[s.log.length - 1];
    const color = x => (x === s.black ? 'black' : 'white');
    return {
      over: s.over, myTurn: my,
      myColor: color(seat), oppColor: color(op),
      board: s.board.map(row => row.map(rel)),          // 0 빈 칸 · 1 내 돌 · 2 상대 돌
      moves: my ? legalMoves(s.board, seat) : [],        // 지금 내가 둘 수 있는 칸 [[r, c], ...]
      myCount: countOf(s.board, seat), oppCount: countOf(s.board, op),
      placed: s.placed,                                  // 지금까지 둔 수(넘김 제외)
      last: s.last && { mine: s.last.seat === seat, at: s.last.at, flipped: s.last.flipped },
      passed: !s.over && tail && tail.pass ? (tail.seat === seat ? 'me' : 'opp') : null,   // 방금 자동으로 넘어간 사람
      log: s.log.map(e => ({ n: e.n, mine: e.seat === seat, at: e.at, flips: e.flips, pass: e.pass })),
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: [countOf(s.board, 0), countOf(s.board, 1)], unit: '개', reason: s.reason };
  },
};
