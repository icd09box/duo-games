// 거울 레이저: 7×7 판. 각자 구석에 고정된 레이저 1, 왕 1, 꺾는 거울 4, 되받는 방패 2.
// 내 차례엔 말 하나를 한 칸 옮기거나 90° 돌리고, 그다음 내 레이저가 저절로 쏜다. 빛에 맞은 말은 빠지고, 왕이 맞으면 그 왕 주인이 진다.
// 좌표는 [행, 열], 0행이 맨 위. 자리 0은 아래(레이저 왼쪽 아래), 자리 1은 위(레이저 오른쪽 위). 자리 1 배치는 자리 0 배치를 180° 돌린 것.
// 방향·변 번호: 0 위 · 1 오른쪽 · 2 아래 · 3 왼쪽. 시계 방향으로 돌리면 +1.
// 말 { o: 주인 자리, k: 'laser'|'king'|'mirror'|'shield', d: 방향 }
//   레이저 d = 쏘는 방향 · 거울 d = 거울 면이 닿은 두 변 중 앞쪽(d 변과 d+1 변이 거울 면, 나머지 두 변이 뒤쪽)
//   방패 d = 거울 면이 있는 변 · 왕 d = 0(의미 없음)
import { OK, err, other, isInt } from './util.js';

export const N = 7, MAX_PLY = 120;
export const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];
/** 화면에 쓰는 말 이름 */
export const KO = { laser: '레이저', king: '왕', mirror: '거울', shield: '방패' };
const STEPS8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const LOG_MAX = 12;

// 자리 0 처음 배치 [행, 열, 종류, 방향]. 자리 1은 이것을 판 가운데로 180° 돌린 것.
// 레이저는 위(0열)를 겨누고, 옆 거울이 오른쪽으로 돌렸을 때의 빛을 위(1열)로 꺾는다. 왕은 왼쪽 방패·앞 방패·오른쪽 구석 거울이 지킨다.
// 처음 판에선 두 레이저 빛이 모두 판 밖으로 나가고, 첫 수로는 어느 왕도 맞힐 수 없다(테스트로 확인).
export const START = [
  [6, 0, 'laser', 0],
  [6, 1, 'mirror', 3],
  [6, 3, 'shield', 3], [6, 4, 'king', 0], [6, 5, 'mirror', 0],
  [5, 2, 'mirror', 1], [5, 4, 'shield', 0],
  [4, 4, 'mirror', 3],
];

const inBoard = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
const cellArg = x => (Array.isArray(x) && x.length === 2 && isInt(x[0], 0, N - 1) && isInt(x[1], 0, N - 1) ? [x[0], x[1]] : null);
const copyBoard = b => b.map(row => row.map(p => p && { o: p.o, k: p.k, d: p.d }));

/** 처음 판 */
export function startBoard() {
  const b = Array.from({ length: N }, () => Array(N).fill(null));
  for (const [r, c, k, d] of START) {
    b[r][c] = { o: 0, k, d };
    b[N - 1 - r][N - 1 - c] = { o: 1, k, d: k === 'king' ? 0 : (d + 2) % 4 };
  }
  return b;
}

/** 말 p에 inSide 변으로 빛이 들어오면 나가는 변(= 새 진행 방향). 막히거나 맞으면 -1 */
export function bounce(p, inSide) {
  if (p.k === 'mirror') {
    if (inSide === p.d) return (p.d + 1) % 4;
    if (inSide === (p.d + 1) % 4) return p.d;
    return -1;
  }
  if (p.k === 'shield') return inSide === p.d ? inSide : -1;
  return -1;
}

/**
 * 빛 경로(순수 함수): from 칸에서 dir 쪽으로 빛을 내보낸다. board는 칸마다 말 또는 null(화면 데이터의 판도 됨).
 * → { cells: [[행, 열, 들어온 변, 나간 변], …](-1 = 없음, 첫 칸은 쏜 칸), hit: { at, k, o, cap } | null, end }
 *   end: 'out' 판 밖으로 · 'cap' 말을 맞혀 잡음 · 'stop' 레이저에 막힘 · 'loop' 같은 칸을 같은 방향으로 두 번 지나 멈춤
 */
export function trace(board, from, dir) {
  let r = from[0], c = from[1], t = dir;
  const cells = [[r, c, -1, t]], seen = new Set([(r * N + c) * 4 + t]);
  for (;;) {
    r += DR[t]; c += DC[t];
    if (!inBoard(r, c)) return { cells, hit: null, end: 'out' };
    const key = (r * N + c) * 4 + t;
    if (seen.has(key)) return { cells, hit: null, end: 'loop' };
    seen.add(key);
    const inSide = (t + 2) % 4, p = board[r][c];
    if (!p) { cells.push([r, c, inSide, t]); continue; }
    const out = bounce(p, inSide);
    if (out >= 0) { cells.push([r, c, inSide, out]); t = out; continue; }
    cells.push([r, c, inSide, -1]);
    const cap = p.k !== 'laser';
    return { cells, hit: { at: [r, c], k: p.k, o: p.o, cap }, end: cap ? 'cap' : 'stop' };
  }
}

/** 그 자리 레이저 칸 */
export function laserAt(board, seat) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = board[r][c]; if (p && p.o === seat && p.k === 'laser') return [r, c]; }
  return null;
}
/** 그 자리 레이저가 지금 쏘면 지나갈 경로 */
export function fire(board, seat) {
  const at = laserAt(board, seat);
  return at ? trace(board, at, board[at[0]][at[1]].d) : { cells: [], hit: null, end: 'out' };
}
/** 레이저가 겨눌 수 있는 방향인가(판 안쪽) */
const aimsIn = (r, c, d) => inBoard(r + DR[d], c + DC[d]);

/** 그 자리가 할 수 있는 행동: [{ at:[r,c], k, to:[[r,c]…](옮길 빈 칸), rot:[1|-1…](1 시계, -1 반시계) }] */
export function actionsOf(board, seat) {
  const out = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const p = board[r][c];
    if (!p || p.o !== seat) continue;
    const to = [];
    if (p.k !== 'laser') for (const [a, b] of STEPS8) { const nr = r + a, nc = c + b; if (inBoard(nr, nc) && !board[nr][nc]) to.push([nr, nc]); }
    let rot = [];
    if (p.k === 'laser') rot = [1, -1].filter(x => aimsIn(r, c, (p.d + x + 4) % 4));
    else if (p.k !== 'king') rot = [1, -1];
    if (to.length || rot.length) out.push({ at: [r, c], k: p.k, to, rot });
  }
  return out;
}

/** 행동 하나를 적용한 새 판(원래 판은 그대로). 안 되면 { error } */
export function applyAction(board, seat, a) {
  if (!a || typeof a !== 'object') return { error: '잘못된 요청' };
  const nb = copyBoard(board);
  if (a.type === 'move') {
    const f = cellArg(a.from), t = cellArg(a.to);
    if (!f || !t) return { error: '옮길 말과 갈 칸을 골라 주세요.' };
    const p = nb[f[0]][f[1]];
    if (!p || p.o !== seat) return { error: '내 말을 골라 주세요.' };
    if (p.k === 'laser') return { error: '레이저는 옮길 수 없어요. 돌리기만 돼요.' };
    if (Math.max(Math.abs(f[0] - t[0]), Math.abs(f[1] - t[1])) !== 1) return { error: '바로 옆 한 칸으로만 옮길 수 있어요.' };
    if (nb[t[0]][t[1]]) return { error: '빈 칸으로만 옮길 수 있어요.' };
    nb[t[0]][t[1]] = p; nb[f[0]][f[1]] = null;
    return { board: nb };
  }
  if (a.type === 'rotate') {
    const at = cellArg(a.at);
    if (!at) return { error: '돌릴 말을 골라 주세요.' };
    if (a.dir !== 1 && a.dir !== -1) return { error: '돌릴 방향을 골라 주세요.' };
    const p = nb[at[0]][at[1]];
    if (!p || p.o !== seat) return { error: '내 말을 골라 주세요.' };
    if (p.k === 'king') return { error: '왕은 돌릴 수 없어요.' };
    const nd = (p.d + a.dir + 4) % 4;
    if (p.k === 'laser' && !aimsIn(at[0], at[1], nd)) return { error: '레이저는 판 안쪽으로만 겨눌 수 있어요.' };
    p.d = nd;
    return { board: nb };
  }
  return { error: '말을 옮기거나 돌려 주세요.' };
}

/** 행동 + 내 레이저 발사까지(순수 함수, 화면 미리보기에도 씀): { placed: 둔 직후 판, shot, board: 맞은 말을 뺀 판 } 또는 { error } */
export function play(board, seat, a) {
  const r = applyAction(board, seat, a);
  if (r.error) return r;
  const shot = fire(r.board, seat), after = copyBoard(r.board);
  if (shot.hit && shot.hit.cap) after[shot.hit.at[0]][shot.hit.at[1]] = null;
  return { placed: r.board, shot, board: after };
}

function end(s, winner, reason) { s.over = true; s.winner = winner; s.reason = reason; s.turn = null; }

export default {
  id: 'laser', title: '거울 레이저', icon: '🔦', tagline: '거울로 빛을 꺾어 상대 왕을 맞히기', kind: '전략',
  rules: [
    `${N}×${N} 판에서 각자 레이저 1·왕 1·거울 4·방패 2로 해요. 레이저는 내 쪽 구석에 붙어 있어요.`,
    '내 차례엔 말 하나를 8방향 한 칸 빈 칸으로 옮기거나, 말 하나를 90° 돌려요. 레이저는 옮길 수 없고 판 안쪽으로만 돌려요.',
    '두고 나면 내 레이저가 저절로 쏴요. 거울은 거울 면으로 들어온 빛을 90° 꺾고, 방패는 거울 면으로 들어온 빛을 그대로 되돌려 보내요.',
    '거울·방패가 거울 아닌 면으로 맞거나 왕이 맞으면 그 말은 빠져요. 내 빛에 내 말이 맞아도 빠져요. 레이저는 빛을 막기만 해요.',
    '왕이 빛에 맞으면 그 왕 주인이 져요. 내 빛에 내 왕이 맞아도 져요.',
    `두 사람 합쳐 ${MAX_PLY}수가 지나면 비겨요.`,
  ],
  create(rng, first) {
    return { board: startBoard(), turn: first, ply: 0, over: false, winner: null, reason: null, last: null, log: [], lost: [[], []] };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || typeof a !== 'object') return err('잘못된 요청');
    const r = play(s.board, seat, a);
    if (r.error) return err(r.error);
    const at = a.type === 'move' ? cellArg(a.from) : cellArg(a.at);
    const k = s.board[at[0]][at[1]].k, hit = r.shot.hit;
    s.board = r.board;
    s.ply++;
    if (hit && hit.cap) s.lost[hit.o].push(hit.k);
    // 기록 한 줄: n 몇째 수 · k 움직인 말 · dir 돌린 쪽(1 시계, -1 반시계, 옮기면 0) · hit 빛에 맞은 말(없으면 null)
    const entry = { n: s.ply, seat, type: a.type, k, from: at, to: a.type === 'move' ? cellArg(a.to) : at, dir: a.type === 'move' ? 0 : a.dir, hit: hit && { k: hit.k, o: hit.o, cap: hit.cap } };
    s.last = { ...entry, shot: r.shot };
    s.log.push(entry);
    if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX);
    if (hit && hit.cap && hit.k === 'king') end(s, other(hit.o), hit.o === seat ? '자기 빛에 자기 왕이 맞아 끝났어요.' : '빛이 상대 왕을 맞혀 끝났어요.');
    else if (s.ply >= MAX_PLY) end(s, -1, `${MAX_PLY}수가 지나 비겼어요.`);
    else s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const my = !s.over && s.turn === seat;
    const mark = e => ({ ...e, mine: e.seat === seat });
    return {
      over: s.over, myTurn: my, me: seat, n: N,
      flip: seat === 1,                                       // 화면에서 판을 180° 돌려 내 쪽이 아래로
      board: copyBoard(s.board),                              // 판 전체(공개). 말 { o: 주인 자리, k, d }
      actions: my ? actionsOf(s.board, seat) : [],            // 지금 옮기거나 돌릴 수 있는 내 말
      beams: [fire(s.board, 0), fire(s.board, 1)],            // 지금 두 레이저가 쏘면 지나갈 경로(자리 순서)
      last: s.last && mark(JSON.parse(JSON.stringify(s.last))), // 마지막 수와 그때 발사 경로·맞은 말
      log: s.log.map(mark),                                   // 최근 수 기록(오래된 것부터)
      lost: s.lost.map(x => x.slice()),                       // 자리별 잡힌 말 종류
      ply: s.ply, maxPly: MAX_PLY,
      winner: s.over ? s.winner : null, reason: s.over ? s.reason : null,
    };
  },
  result(s) { return s.over ? { winner: s.winner, reason: s.reason } : null; },
};
