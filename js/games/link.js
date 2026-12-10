// 선 긋기: 7×7 판(바위 5개)에 번갈아 빈 칸만 지나는 선(4~6칸)을 긋는다.
// 차례가 왔는데 4칸짜리 선을 그을 곳이 하나도 없으면 그 사람이 진다. 숨긴 정보는 없다.
import { OK, err, other, isInt, shuffle } from './util.js';

export const SIZE = 7, ROCKS = 5, MIN_LEN = 4, MAX_LEN = 6;
/** 칸 상태: 0 빈 칸 · 1 바위 · 2 자리0 선 · 3 자리1 선 */
export const EMPTY = 0, ROCK = 1;
const lineCode = seat => 2 + seat;

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const touches = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
const neighbors = ([r, c]) => DIRS.map(([dr, dc]) => [r + dr, c + dc]).filter(([y, x]) => y >= 0 && y < SIZE && x >= 0 && x < SIZE);

/** path(빈 칸들, 마지막 칸이 끝)를 빈 칸으로 need칸까지 늘릴 수 있나 */
export function canGrow(grid, path, need) {
  if (path.length >= need) return true;
  for (const p of neighbors(path[path.length - 1])) {
    if (grid[p[0]][p[1]] !== EMPTY || path.some(q => same(q, p))) continue;
    if (canGrow(grid, [...path, p], need)) return true;
  }
  return false;
}
/** 4칸짜리 선을 그을 곳이 하나라도 있나 */
export function canDraw(grid) {
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] === EMPTY && canGrow(grid, [[r, c]], MIN_LEN)) return true;
  return false;
}

// ---- 화면 데이터(view)만 보고 계산하는 도우미: 화면과 테스트가 같이 쓴다 ----

/** 지금까지 고른 path 다음에 누를 수 있는 칸(비었으면 선을 시작할 수 있는 칸). 4칸을 못 채우는 칸은 뺀다 */
export function nextCells(v, path = []) {
  if (!path.length) {
    const out = [];
    for (let r = 0; r < v.size; r++) for (let c = 0; c < v.size; c++) if (v.grid[r][c] === EMPTY && canGrow(v.grid, [[r, c]], v.minLen)) out.push([r, c]);
    return out;
  }
  if (path.length >= v.maxLen) return [];
  return neighbors(path[path.length - 1]).filter(p => v.grid[p[0]][p[1]] === EMPTY && !path.some(q => same(q, p))
    && canGrow(v.grid, [...path, p], v.minLen));
}
/** 화면 상태에 남은 고른 칸이 지금 판에 맞으면 정리해서, 안 맞으면 [] */
export function cleanPath(v, path) {
  if (!Array.isArray(path) || path.length > v.maxLen) return [];
  const out = [];
  for (const p of path) {
    if (!Array.isArray(p) || !nextCells(v, out).some(q => same(q, p))) return [];
    out.push([p[0], p[1]]);
  }
  return out;
}

export default {
  id: 'link', title: '선 긋기', icon: '〰️', tagline: '빈 칸에 선을 긋다가 못 긋는 사람이 지는 게임', kind: '수 싸움',
  rules: [
    '7×7 판에 바위 5개가 무작위로 놓여요.',
    `내 차례엔 빈 칸만 지나는 선을 하나 그어요. 선은 상하좌우로 이어진 ${MIN_LEN}~${MAX_LEN}칸이고, 같은 칸을 두 번 지날 수 없어요.`,
    '그은 칸은 내 색으로 채워지고 다시 못 써요.',
    `내 차례가 왔는데 ${MIN_LEN}칸짜리 선을 그을 곳이 하나도 없으면 내가 져요.`,
    '길게 그어 상대 자리를 뺏을지, 짧게 그어 내 자리를 남길지 잘 골라 보세요.',
  ],
  create(rng, first) {
    const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
    const all = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) all.push([r, c]);
    for (const [r, c] of shuffle(all, rng).slice(0, ROCKS)) grid[r][c] = ROCK;
    return { grid, lines: [], turn: first === 1 ? 1 : 0, over: false, winner: null };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || a.type !== 'draw') return err('선을 그을 칸을 골라 주세요.');
    if (!Array.isArray(a.cells) || a.cells.length < MIN_LEN || a.cells.length > MAX_LEN) return err(`선은 ${MIN_LEN}~${MAX_LEN}칸으로 그어 주세요.`);
    const cells = [];
    for (const p of a.cells) {
      if (!Array.isArray(p) || p.length !== 2 || !isInt(p[0], 0, SIZE - 1) || !isInt(p[1], 0, SIZE - 1)) return err('판 안의 칸을 골라 주세요.');
      const q = [p[0], p[1]];
      if (s.grid[q[0]][q[1]] !== EMPTY || cells.some(x => same(x, q))) return err('빈 칸으로만, 같은 칸은 한 번만 지나요.');
      if (cells.length && !touches(cells[cells.length - 1], q)) return err('선은 상하좌우로 붙은 칸끼리 이어야 해요.');
      cells.push(q);
    }
    for (const [r, c] of cells) s.grid[r][c] = lineCode(seat);
    s.lines.push({ seat, cells });
    if (!canDraw(s.grid)) { s.over = true; s.winner = seat; }   // 다음 사람이 그을 곳이 없다 → 방금 그은 사람이 이김
    else s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), last = s.lines[s.lines.length - 1];
    return {
      size: SIZE, minLen: MIN_LEN, maxLen: MAX_LEN,
      grid: s.grid.map(row => row.slice()),        // 0 빈 칸 · 1 바위 · 2 자리0 선 · 3 자리1 선
      lines: s.lines.map(l => ({ seat: l.seat, cells: l.cells.map(p => p.slice()) })),
      myLines: s.lines.filter(l => l.seat === seat).length,
      oppLines: s.lines.filter(l => l.seat === op).length,
      lastOpp: last && last.seat === op ? last.cells.map(p => p.slice()) : null,
      myTurn: !s.over && s.turn === seat, over: s.over,
      iWon: s.over ? s.winner === seat : null,
    };
  },
  result(s) { return s.over ? { winner: s.winner, reason: '더 그을 곳이 없어요' } : null; },
};
