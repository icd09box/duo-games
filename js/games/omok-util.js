// 오목 공용 도구: 9×9 판, 5개 이상 이어졌는지 판정, 빈 칸 세 개짜리 줄 찾기
// 판은 board[r][c] = null(빈 칸) | 0 | 1(자리 번호). JSON으로 저장돼도 그대로 쓸 수 있게 배열만 쓴다.
import { isInt } from './util.js';

export const N = 9;
/** 가로 · 세로 · 대각선(↘) · 대각선(↙) */
export const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

export const emptyBoard = () => Array.from({ length: N }, () => Array(N).fill(null));
export const inBoard = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
/** 들어온 값이 판 안의 칸 [r, c]인지(믿을 수 없는 입력 검사용) */
export const isCell = p => Array.isArray(p) && p.length === 2 && isInt(p[0], 0, N - 1) && isInt(p[1], 0, N - 1);
export const sameCell = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];
export const isFull = board => board.every(row => row.every(x => x != null));

/** 그 주인의 돌 위치 전부 */
export function stonesOf(board, who) {
  const out = [];
  board.forEach((row, r) => row.forEach((x, c) => { if (x === who) out.push([r, c]); }));
  return out;
}

/** (r, c)에 놓인 돌과 같은 주인 돌이 한 줄로 5개 이상 이어졌으면 그 줄 칸 전부(방향 순서), 아니면 null */
export function fiveAt(board, r, c) {
  const who = board[r][c];
  if (who == null) return null;
  for (const [dr, dc] of DIRS) {
    const line = [[r, c]];
    for (let i = r + dr, j = c + dc; inBoard(i, j) && board[i][j] === who; i += dr, j += dc) line.push([i, j]);
    for (let i = r - dr, j = c - dc; inBoard(i, j) && board[i][j] === who; i -= dr, j -= dc) line.unshift([i, j]);
    if (line.length >= 5) return line;
  }
  return null;
}

/** 이긴 줄을 설명하는 짧은 문장(결과 화면용): '가로로 5개 이어졌어요.' */
export function lineReason(line) {
  const dr = line[1][0] - line[0][0], dc = line[1][1] - line[0][1];
  const way = dr === 0 ? '가로로' : dc === 0 ? '세로로' : '대각선으로';
  return `${way} ${line.length}개 이어졌어요.`;
}

/** 빈 칸 3개가 한 줄로 이어진 자리 전부. 각 줄은 위→아래(같은 줄이면 왼→오) 순서 */
export function emptyTriples(board) {
  const out = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of DIRS) {
    const cells = [0, 1, 2].map(k => [r + dr * k, c + dc * k]);
    if (cells.every(([i, j]) => inBoard(i, j) && board[i][j] == null)) out.push(cells);
  }
  return out;
}

/** 세 칸이 한 방향으로 붙어 있으면(순서 무관) emptyTriples와 같은 순서로 정렬해 돌려준다. 아니면 null */
export function asTriple(cells) {
  if (!Array.isArray(cells) || cells.length !== 3 || !cells.every(isCell)) return null;
  const [a, b, c] = cells.map(([r, col]) => [r, col]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const dr = b[0] - a[0], dc = b[1] - a[1];
  if (!DIRS.some(([x, y]) => x === dr && y === dc)) return null;
  if (c[0] - b[0] !== dr || c[1] - b[1] !== dc) return null;
  return [a, b, c];
}
