// 레일 잇기: 7×7 판 가운데 역(레일 3칸)에서 시작해, 번갈아 레일 한쪽 끝을 1~3칸씩 늘린다.
// 레일을 한 바퀴로 닫는 사람이 이기고, 더 닫을 수 없게 길을 막은 사람은 진다. 숨긴 정보는 없다.
import { OK, err, other, isInt, shuffle } from './util.js';

export const SIZE = 7, MAX_STEP = 3, ROCKS = 4;
/** 고리를 닫을 때 레일이 이 칸 수 이상이어야 한다(역 3칸 포함). 없으면 선이 첫 수에 바로 닫아 이긴다 */
export const MIN_LOOP = 8;
export const STATION = [[3, 2], [3, 3], [3, 4]];
/** 칸 상태: 0 빈 칸 · 1 바위 · 2 레일 */
export const EMPTY = 0, ROCK = 1, RAIL = 2;

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
export const touches = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
export const neighbors = ([r, c]) => DIRS.map(([dr, dc]) => [r + dr, c + dc]).filter(([y, x]) => y >= 0 && y < SIZE && x >= 0 && x < SIZE);
const endsOf = path => [path[0], path[path.length - 1]];

/** 끝 a에 붙은 빈 칸에서 빈 칸만 지나 끝 b에 붙은 빈 칸까지 갈 수 있나(= 아직 닫을 수 있나) */
export function canStillClose(grid, a, b) {
  const seen = grid.map(row => row.map(() => false)), q = [];
  for (const [r, c] of neighbors(a)) if (grid[r][c] === EMPTY) { seen[r][c] = true; q.push([r, c]); }
  for (let i = 0; i < q.length; i++) {
    if (touches(q[i], b)) return true;
    for (const [r, c] of neighbors(q[i])) if (grid[r][c] === EMPTY && !seen[r][c]) { seen[r][c] = true; q.push([r, c]); }
  }
  return false;
}

// ---- 화면 데이터(view)만 보고 계산하는 도우미: 화면과 테스트가 같이 쓴다 ----

/** 끝 end에서 cells(이번 차례에 고른 칸들) 다음에 놓을 수 있는 칸 */
export function nextChoices(v, end, cells = []) {
  const ends = endsOf(v.path), opp = ends[1 - end];
  const tip = cells.length ? cells[cells.length - 1] : ends[end];
  if (cells.length >= v.maxStep || (cells.length && touches(tip, opp))) return [];
  return neighbors(tip).filter(p => v.grid[p[0]][p[1]] === EMPTY && !cells.some(q => same(q, p))
    && (!touches(p, opp) || v.path.length + cells.length + 1 >= v.minLoop));
}
/** 아직 아무것도 안 골랐을 때 누를 수 있는 칸: [{ end, cell }] */
export const startChoices = v => [0, 1].flatMap(end => nextChoices(v, end).map(cell => ({ end, cell })));
/** 화면 상태에 남은 고른 칸({ end, cells })이 지금 판에 맞으면 정리해서, 안 맞으면 null */
export function cleanPick(v, pick) {
  if (!pick || typeof pick !== 'object' || (pick.end !== 0 && pick.end !== 1)) return null;
  if (!Array.isArray(pick.cells) || !pick.cells.length || pick.cells.length > v.maxStep) return null;
  const cells = [];
  for (const p of pick.cells) {
    if (!Array.isArray(p) || !nextChoices(v, pick.end, cells).some(q => same(q, p))) return null;
    cells.push([p[0], p[1]]);
  }
  return { end: pick.end, cells };
}
/** 고른 칸을 놓으면 어떻게 되나: 'loop'(닫혀서 이김) · 'blocked'(더 못 닫게 돼서 짐) · null */
export function pickOutcome(v, pick) {
  const opp = endsOf(v.path)[1 - pick.end], tip = pick.cells[pick.cells.length - 1];
  if (touches(tip, opp)) return 'loop';
  const grid = v.grid.map(row => row.slice());
  for (const [r, c] of pick.cells) grid[r][c] = RAIL;
  return canStillClose(grid, tip, opp) ? null : 'blocked';
}

const REASON = {
  loop: '레일을 한 바퀴로 닫았어요',
  blocked: '레일을 더 닫을 수 없게 만든 쪽이 졌어요',
  stuck: '더 이을 곳이 없는 쪽이 졌어요',
};
const asView = s => ({ grid: s.grid, path: s.path, maxStep: MAX_STEP, minLoop: MIN_LOOP });

export default {
  id: 'rail', title: '레일 잇기', icon: '🚃', tagline: '레일을 이어 한 바퀴를 닫는 사람이 승리', kind: '수 싸움',
  rules: [
    '7×7 판 가운데에 역(레일 3칸)이 있고, 바위 4개가 무작위로 놓여요.',
    '내 차례엔 레일의 한쪽 끝을 골라 빈 칸으로 1~3칸 이어요. 꺾어도 돼요.',
    `이은 칸이 반대쪽 끝에 닿으면 레일이 한 바퀴로 닫히고 그 사람이 이겨요. 단, 레일이 ${MIN_LOOP}칸 이상이어야 닫을 수 있어요.`,
    '닫는 칸은 그 차례의 마지막 칸이어야 해요.',
    '놓고 나서 두 끝이 빈 칸으로 더는 이어질 수 없게 되면, 그렇게 만든 사람이 져요.',
  ],
  create(rng, first) {
    const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
    for (const [r, c] of STATION) grid[r][c] = RAIL;
    const near = STATION.flatMap(p => [p, ...neighbors(p)]);
    const free = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!near.some(p => same(p, [r, c]))) free.push([r, c]);
    for (const [r, c] of shuffle(free, rng).slice(0, ROCKS)) grid[r][c] = ROCK;
    return { grid, path: STATION.map(p => p.slice()), turn: first === 1 ? 1 : 0, over: false, winner: null, how: null, last: null, moves: 0 };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || a.type !== 'extend') return err('레일을 이을 칸을 골라 주세요.');
    if (a.end !== 0 && a.end !== 1) return err('어느 끝에서 이을지 골라 주세요.');
    if (!Array.isArray(a.cells) || a.cells.length < 1 || a.cells.length > MAX_STEP) return err(`1~${MAX_STEP}칸을 골라 주세요.`);
    const cells = [];
    for (const p of a.cells) {
      if (!Array.isArray(p) || p.length !== 2 || !isInt(p[0], 0, SIZE - 1) || !isInt(p[1], 0, SIZE - 1)) return err('판 안의 칸을 골라 주세요.');
      cells.push([p[0], p[1]]);
    }
    const ends = endsOf(s.path), opp = ends[1 - a.end];
    let tip = ends[a.end];
    for (let i = 0; i < cells.length; i++) {
      const p = cells[i];
      if (s.grid[p[0]][p[1]] !== EMPTY || cells.slice(0, i).some(q => same(q, p))) return err('빈 칸으로만 이을 수 있어요.');
      if (!touches(tip, p)) return err('레일 끝에 붙은 칸부터 차례로 이어 주세요.');
      if (touches(p, opp)) {
        if (i < cells.length - 1) return err('한 바퀴가 닫히는 칸은 마지막에 놓아야 해요.');
        if (s.path.length + cells.length < MIN_LOOP) return err(`레일이 ${MIN_LOOP}칸 이상이 돼야 닫을 수 있어요.`);
      }
      tip = p;
    }
    for (const [r, c] of cells) s.grid[r][c] = RAIL;
    if (a.end === 0) s.path = [...cells.slice().reverse(), ...s.path];
    else s.path.push(...cells);
    s.last = { seat, cells }; s.moves++;
    const end = (winner, how) => { s.over = true; s.winner = winner; s.how = how; };
    if (touches(tip, opp)) end(seat, 'loop');
    else if (!canStillClose(s.grid, tip, opp)) end(other(seat), 'blocked');
    else if (!startChoices(asView(s)).length) end(seat, 'stuck');   // 다음 사람이 둘 곳이 없으면 그 사람이 진다
    else s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    return {
      size: SIZE, maxStep: MAX_STEP, minLoop: MIN_LOOP,
      grid: s.grid.map(row => row.slice()),        // 0 빈 칸 · 1 바위 · 2 레일
      path: s.path.map(p => p.slice()),            // 레일 순서(맨 앞 = 끝 0, 맨 뒤 = 끝 1)
      ends: endsOf(s.path).map(p => p.slice()),
      station: STATION.map(p => p.slice()),
      last: s.last ? { mine: s.last.seat === seat, cells: s.last.cells.map(p => p.slice()) } : null,
      moves: s.moves,
      myTurn: !s.over && s.turn === seat, over: s.over,
      closed: s.over && s.how === 'loop',
      how: s.over ? s.how : null,
      iWon: s.over ? s.winner === seat : null,
    };
  },
  result(s) { return s.over ? { winner: s.winner, reason: REASON[s.how] } : null; },
};
