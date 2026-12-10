// 사목: 가로 7 × 세로 6 세운 판. 번갈아 열을 고르면 돌이 그 열의 가장 아래 빈 칸으로 떨어진다.
// 가로·세로·대각선으로 내 돌 넷을 먼저 이으면 승, 42칸이 다 차면 무승부. 숨긴 정보는 없다.
import { OK, err, other, isInt } from './util.js';

export const COLS = 7, ROWS = 6, NEED = 4;
export const EMPTY = -1;
// 판 grid[r][c]: r 0 = 맨 위 줄, r 5 = 맨 아래 줄. 값은 돌 주인 자리(0|1), 빈 칸은 -1
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const inside = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;

/** 이 열에 넣으면 돌이 멈출 줄(꽉 찼으면 -1) — 상태·view 둘 다 됨 */
export function landRow(grid, c) {
  for (let r = ROWS - 1; r >= 0; r--) if (grid[r][c] === EMPTY) return r;
  return -1;
}
/** 지금 넣을 수 있는 열 */
export const openCols = grid => Array.from({ length: COLS }, (_, c) => c).filter(c => grid[0][c] === EMPTY);

/** (r,c)에 놓인 돌로 이어진 넷 이상의 줄에 든 칸 전부(없으면 []) */
export function winCells(grid, r, c) {
  const who = grid[r][c];
  if (who === EMPTY) return [];
  const out = [];
  for (const [dr, dc] of DIRS) {
    const run = [[r, c]];
    for (const sgn of [1, -1]) {
      let y = r + dr * sgn, x = c + dc * sgn;
      while (inside(y, x) && grid[y][x] === who) { run.push([y, x]); y += dr * sgn; x += dc * sgn; }
    }
    if (run.length >= NEED) for (const p of run) if (!out.some(q => q[0] === p[0] && q[1] === p[1])) out.push(p);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

export default {
  id: 'four', title: '사목', icon: '🟡', tagline: '세운 판에 돌을 떨어뜨려 넷을 먼저 잇기', kind: '전략',
  rules: [
    `가로 ${COLS}칸 × 세로 ${ROWS}칸의 세운 판이에요. 번갈아 열 하나를 골라 내 돌을 넣어요.`,
    '돌은 그 열의 가장 아래 빈 칸까지 떨어져요. 꽉 찬 열에는 못 넣어요.',
    `내 돌 ${NEED}개를 가로·세로·대각선 한 줄로 먼저 이으면 이겨요.`,
    `${COLS * ROWS}칸이 다 찰 때까지 아무도 못 이으면 비겨요.`,
    '돌은 아래부터 쌓이니, 상대가 다음 수에 넷을 이을 자리가 있는지 늘 살펴보세요.',
  ],
  create(rng, first) {
    const f = first === 1 ? 1 : 0;
    return { grid: Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY)), turn: f, first: f, moves: [], over: false, winner: null, win: null };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || a.type !== 'drop') return err('돌을 넣을 열을 골라 주세요.');
    if (!isInt(a.col, 0, COLS - 1)) return err('판 안의 열을 골라 주세요.');
    const c = a.col, r = landRow(s.grid, c);
    if (r < 0) return err('꽉 찬 열이에요. 다른 열을 골라 주세요.');
    s.grid[r][c] = seat;
    s.moves.push({ seat, r, c });
    const win = winCells(s.grid, r, c);
    if (win.length) { s.over = true; s.winner = seat; s.win = win; }
    else if (!openCols(s.grid).length) { s.over = true; s.winner = -1; }   // 42칸이 다 참
    else s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), last = s.moves[s.moves.length - 1] || null;
    return {
      rows: ROWS, cols: COLS, need: NEED,
      grid: s.grid.map(row => row.slice()),       // 돌 주인 자리 · -1 = 빈 칸 (0줄이 맨 위)
      open: s.over ? [] : openCols(s.grid),        // 지금 넣을 수 있는 열
      iFirst: s.first === seat,
      myStones: s.moves.filter(m => m.seat === seat).length,
      oppStones: s.moves.filter(m => m.seat === op).length,
      last: last && { r: last.r, c: last.c, mine: last.seat === seat },
      win: s.win ? s.win.map(p => p.slice()) : null,   // 이긴 줄의 칸들
      myTurn: !s.over && s.turn === seat, over: s.over,
      iWon: s.over ? s.winner === seat : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: s.winner === -1 ? '판이 다 찼어요' : '넷을 이었어요' };
  },
};
