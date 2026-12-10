// 오목: 15×15 판, 먼저 하는 사람(first)이 흑. 번갈아 한 수씩 놓고 가로·세로·대각선으로 5개 이상 이으면 승(자유 규칙, 6개 이상도 승).
// 균형을 위해 흑만 3·3 금지. 판이 다 차면 무승부.
//
// ■ 열린 3(이 게임의 정의)
//   방금 놓은 흑 돌을 지나는 한 방향 줄에서, 빈 칸 하나에 흑 돌을 더 놓으면 '열린 4'가 되는 모양.
//   열린 4 = 흑 돌 4개가 빈틈 없이 이어지고 그 양 끝 칸이 둘 다 판 안의 빈 칸(·●●●●·).
//   그 열린 4에는 방금 놓은 돌과 더 놓는 돌이 둘 다 들어 있어야 한다.
//   예: ··●●●·, ·●●●··(붙은 3), ·●·●●·(한 칸 띈 3)은 열린 3. 한쪽 끝이 상대 돌이나 판 끝으로 막혀 열린 4를 못 만드는 3은 아니다.
//   한 방향 줄에서는 열린 3이 몇 개로 보여도 하나로 센다.
// ■ 3·3 금지: 한 수로 두 방향 이상에 열린 3이 생기는 자리는 흑이 못 둔다. 단 그 수로 5개 이상이 이어지면 둘 수 있다(바로 이김).
//   정식 렌주와 달리 4·4, 4·3, 6목은 흑도 괜찮고, 열린 4를 만드는 그 빈 칸이 다시 금지 자리인지는 따지지 않는다.
// ■ 흑이 둘 곳이 금지 자리뿐인 일은 없다: 열린 3은 그 줄에서 놓는 칸 양쪽에 빈 칸(열린 4의 두 끝)이 있어야 하는데,
//   빈 칸 중 맨 위 줄의 맨 왼쪽 칸은 가로(왼쪽)·세로·두 대각선(위쪽) 어느 줄로도 한쪽에 빈 칸이 없어서 늘 둘 수 있다.
//   그래서 판이 다 찰 때까지 두 사람 다 늘 둘 곳이 있고, 게임은 반드시 끝난다.
import { OK, err, other, isInt } from './util.js';
import { DIRS, lineReason } from './omok-util.js';

export const SIZE = 15;
const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const OFF = -1;   // 판 밖(빈 칸 null과 구분)

/** (r, c)에 놓인 돌과 같은 주인 돌이 한 줄로 5개 이상이면 그 줄 칸 전부(방향 순서), 아니면 null */
export function fiveAt(board, r, c) {
  const who = board[r][c];
  if (who == null) return null;
  for (const [dr, dc] of DIRS) {
    const line = [[r, c]];
    for (let i = r + dr, j = c + dc; inside(i, j) && board[i][j] === who; i += dr, j += dc) line.push([i, j]);
    for (let i = r - dr, j = c - dc; inside(i, j) && board[i][j] === who; i -= dr, j -= dc) line.unshift([i, j]);
    if (line.length >= 5) return line;
  }
  return null;
}

/** (r, c)에 놓인 who 돌을 지나는 (dr, dc) 방향 줄에 열린 3이 있는지(위 정의). 판은 바꾸지 않는다 */
export function openThreeOn(board, r, c, dr, dc, who) {
  // 줄을 -5..5칸 잘라 L[k + 5]에 담는다: null 빈 칸 · 0/1 돌 · OFF 판 밖
  const L = [];
  for (let k = -5; k <= 5; k++) { const i = r + dr * k, j = c + dc * k; L.push(inside(i, j) ? board[i][j] : OFF); }
  const at = k => L[k + 5];
  for (let e = -3; e <= 3; e++) {
    if (e === 0 || at(e) !== null) continue;
    // e에 하나 더 놓았을 때, 0과 e를 모두 품은 4칸 [t+1 .. t+4]가 전부 who이고 양 끝 t, t+5가 빈 칸인가
    for (let t = Math.min(0, e) - 1; t >= Math.max(0, e) - 4; t--) {
      if (at(t) !== null || at(t + 5) !== null) continue;
      let all = true;
      for (let k = t + 1; k <= t + 4; k++) if (k !== e && at(k) !== who) { all = false; break; }
      if (all) return true;
    }
  }
  return false;
}

/** 빈 칸 (r, c)에 who가 두면 열린 3이 생기는 방향 수(그 수로 5가 되면 0). 판은 잠깐 바꿨다가 되돌린다.
 *  need보다 적게 나올 게 뻔하면 일찍 0을 돌려준다(3·3 판정을 빠르게 하려고) */
function threeDirs(board, r, c, who, need) {
  if (board[r][c] != null) return 0;
  // 빠른 거르기: 그 방향 ±3칸 안에 내 돌이 2개 이상 있어야 열린 3이 될 수 있다
  const cand = DIRS.filter(([dr, dc]) => {
    let n = 0;
    for (let k = -3; k <= 3; k++) { const i = r + dr * k, j = c + dc * k; if (k && inside(i, j) && board[i][j] === who) n++; }
    return n >= 2;
  });
  if (cand.length < need) return 0;
  board[r][c] = who;
  try {
    if (fiveAt(board, r, c)) return 0;
    return cand.filter(([dr, dc]) => openThreeOn(board, r, c, dr, dc, who)).length;
  } finally { board[r][c] = null; }
}
export const openThreeCount = (board, r, c, who) => threeDirs(board, r, c, who, 1);

/** 흑(who)이 (r, c)에 두면 3·3 금지인지 */
export const isDoubleThree = (board, r, c, who) => threeDirs(board, r, c, who, 2) >= 2;

/** who 기준 3·3 금지 자리 전부 [[r, c], ...] (위→아래, 왼→오) */
export function forbiddenCells(board, who) {
  const out = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (board[r][c] == null && isDoubleThree(board, r, c, who)) out.push([r, c]);
  return out;
}

export default {
  id: 'omok', title: '오목', icon: '🖐️', tagline: '15줄 판에 다섯 개를 먼저 잇기', kind: '전략',
  rules: [
    '15×15 판에 흑과 백이 번갈아 한 수씩 놓아요. 먼저 하는 사람이 흑이에요.',
    '가로·세로·대각선으로 내 돌 5개 이상을 먼저 이으면 이겨요(6개 이상도 이겨요).',
    '흑만 3·3 금지예요. 한 수로 열린 3이 두 개 생기는 자리에는 못 놓아요. 단 그 수로 5개가 되면 놓을 수 있어요.',
    '열린 3은 돌 하나를 더 놓으면 양 끝이 빈 4(·●●●●·)가 되는 3이에요. 금지 자리는 판에 ×로 보여요.',
    '4·4, 4·3은 흑도 괜찮아요. 백은 금지가 없어요.',
    '판이 다 차면 비겨요. 마지막 수는 빨간 점, 이긴 다섯 줄은 노란 테두리로 보여요.',
  ],
  create(rng, first) {
    const black = first === 1 ? 1 : 0;
    return {
      board: Array.from({ length: SIZE }, () => Array(SIZE).fill(null)),
      black, turn: black, placed: 0, ban: [], last: null,
      over: false, winner: null, line: null, reason: '',
    };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type !== 'place') return err('알 수 없는 행동이에요.');
    if (seat !== s.turn) return err('상대 차례예요.');
    if (!isInt(a.r, 0, SIZE - 1) || !isInt(a.c, 0, SIZE - 1)) return err('놓을 칸을 골라 주세요.');
    const { r, c } = a;
    if (s.board[r][c] != null) return err('빈 칸에만 놓을 수 있어요.');
    if (seat === s.black && isDoubleThree(s.board, r, c, seat)) return err('흑은 3·3 자리에 놓을 수 없어요(열린 3이 두 개 생겨요).');
    s.board[r][c] = seat;
    s.placed++;
    s.last = { seat, at: [r, c] };
    const line = fiveAt(s.board, r, c);
    if (line) { s.over = true; s.winner = seat; s.line = line; s.reason = lineReason(line); s.ban = []; return OK; }
    if (s.placed >= SIZE * SIZE) { s.over = true; s.winner = -1; s.reason = '판이 다 찼어요.'; s.ban = []; return OK; }
    s.ban = forbiddenCells(s.board, s.black);   // 지금 판에서 흑이 못 두는 자리(누구 차례든 화면에 보여 줌)
    s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat);
    const color = x => (x === s.black ? 'black' : 'white');
    return {
      over: s.over, myTurn: !s.over && s.turn === seat,
      size: SIZE,
      myColor: color(seat), oppColor: color(op),
      board: s.board.map(row => row.map(x => (x == null ? 0 : x === seat ? 1 : 2))),   // 0 빈 칸 · 1 내 돌 · 2 상대 돌
      ban: s.over ? [] : s.ban.map(p => p.slice()),        // 흑이 지금 못 두는 자리(3·3). 두 사람 다 봄
      placed: s.placed,                                     // 지금까지 놓인 돌 수
      last: s.last && { mine: s.last.seat === seat, at: s.last.at.slice() },
      line: s.over && s.line ? s.line.map(p => p.slice()) : null,               // 이긴 줄
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: s.reason };
  },
};
