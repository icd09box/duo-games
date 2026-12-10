// 열두 칸 장기: 가로 3 × 세로 4 작은 판. 각자 왕·장·상·자 4개로 두고, 잡은 말은 내 손에 들어와 빈 칸에 내려놓을 수 있다.
// 좌표는 [행, 열], 0행이 맨 위. 자리 0은 아래(3행)에서 위로, 자리 1은 위(0행)에서 아래로 둔다.
// 말 키: wang(왕) · jang(장) · sang(상) · ja(자) · hu(후). 손에 드는 말은 jang·sang·ja 셋뿐(후는 자로 돌아옴).
import { OK, err, other, isInt } from './util.js';

export const ROWS = 4, COLS = 3, MAX_PLY = 150;
/** 화면에 쓰는 한 글자 이름 */
export const NAMES = { wang: '왕', jang: '장', sang: '상', ja: '자', hu: '후' };
/** 손에서 내려놓을 수 있는 말(화면 순서) */
export const DROP_KINDS = ['jang', 'sang', 'ja'];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
/** 말마다 갈 수 있는 방향 [앞, 오른쪽] — 그 말 주인 기준(앞 = 상대 쪽). 모두 1칸 */
export const STEPS = { wang: [...ORTHO, ...DIAG], jang: ORTHO, sang: DIAG, ja: [[1, 0]], hu: [...ORTHO, [1, 1], [1, -1]] };

const fwd = seat => (seat === 0 ? -1 : 1);
/** 그 자리 기준 상대 끝줄(자가 후로 바뀌고, 왕이 들어가 버티면 이기는 줄) */
export const farRow = seat => (seat === 0 ? 0 : ROWS - 1);
const inBoard = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const cellArg = x => (Array.isArray(x) && x.length === 2 && isInt(x[0], 0, ROWS - 1) && isInt(x[1], 0, COLS - 1) ? [x[0], x[1]] : null);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** (r,c)에 있는 말이 갈 수 있는 칸들 */
function targets(s, r, c) {
  const pc = s.board[r][c]; if (!pc) return [];
  const f = fwd(pc.o), out = [];
  for (const [a, b] of STEPS[pc.p]) {
    const nr = r + a * f, nc = c - b * f;
    if (!inBoard(nr, nc)) continue;
    const t = s.board[nr][nc];
    if (t && t.o === pc.o) continue;
    out.push([nr, nc]);
  }
  return out;
}
/** 그 자리가 움직일 수 있는 수: [{ from:[r,c], to:[[r,c],…] }] */
export function legalMoves(s, seat) {
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (s.board[r][c]?.o !== seat) continue;
    const to = targets(s, r, c);
    if (to.length) out.push({ from: [r, c], to });
  }
  return out;
}
/** 손에 든 말을 놓을 수 있는 칸(빈 칸, 상대 끝줄 제외). 손이 비면 [] */
export function dropCells(s, seat) {
  if (!s.hands[seat].length) return [];
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!s.board[r][c] && r !== farRow(seat)) out.push([r, c]);
  return out;
}
function kingAt(s, seat) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const p = s.board[r][c]; if (p && p.o === seat && p.p === 'wang') return [r, c]; }
  return null;
}
const sortHand = h => DROP_KINDS.flatMap(k => h.filter(x => x === k));
function end(s, winner, reason) { s.over = true; s.winner = winner; s.reason = reason; s.turn = null; }

/** 한 수 둔 뒤: 왕 잡기 → 끝줄 버티기 → 수 제한 → 다음 사람이 둘 수 없음 순으로 검사 */
function afterAction(s, seat, captured) {
  const op = other(seat);
  if (captured === 'wang') return end(s, seat, '왕을 잡아서 끝났어요.');
  // 상대 왕이 내 끝줄에 들어와 있는데 이번 차례에 못 잡았다 → 상대 차례가 시작되는 순간 상대 승
  const k = kingAt(s, op);
  if (k && k[0] === farRow(op)) return end(s, op, '왕이 상대 끝줄에서 한 차례를 버텨 끝났어요.');
  if (s.ply >= MAX_PLY) return end(s, -1, `${MAX_PLY}수가 지나 비겼어요.`);
  s.turn = op;
  if (!legalMoves(s, op).length && !dropCells(s, op).length) end(s, seat, '둘 수 있는 수가 없는 쪽이 졌어요.');
}

export default {
  id: 'janggi12', title: '열두 칸 장기', icon: '🀄', tagline: '3×4 작은 판에서 왕을 잡거나 끝줄까지', kind: '전략',
  rules: [
    '3×4 판에서 각자 왕·장·상·자 4개로 해요. 말은 모두 1칸씩, 말 위의 점이 갈 수 있는 방향이에요.',
    '왕은 8방향, 장은 앞뒤좌우, 상은 대각선, 자는 앞으로만 가요. 자가 상대 끝줄에 닿으면 후(뒤쪽 대각선만 못 감)로 바뀌어요.',
    '상대 말이 있는 칸으로 가면 잡아요. 잡은 말은 내 손에 들어와 내 말이 돼요(후는 자로 돌아와요).',
    '움직이는 대신 손에 든 말 하나를 빈 칸에 내려놓을 수 있어요. 상대 끝줄에는 못 놓아요.',
    '상대 왕을 잡거나, 내 왕이 상대 끝줄에 들어가 상대 차례를 버티면 이겨요.',
    `두 사람 합쳐 ${MAX_PLY}수가 지나면 비겨요.`,
  ],
  create(rng, first) {
    const P = (o, p) => ({ o, p });
    const board = [
      [P(1, 'jang'), P(1, 'wang'), P(1, 'sang')],
      [null, P(1, 'ja'), null],
      [null, P(0, 'ja'), null],
      [P(0, 'sang'), P(0, 'wang'), P(0, 'jang')],
    ];
    return { board, hands: [[], []], turn: first, ply: 0, over: false, winner: null, reason: null, last: null };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || typeof a !== 'object') return err('잘못된 요청');
    let captured = null;
    if (a.type === 'move') {
      const f = cellArg(a.from), t = cellArg(a.to);
      if (!f || !t) return err('움직일 말과 갈 칸을 골라 주세요.');
      const pc = s.board[f[0]][f[1]];
      if (!pc || pc.o !== seat) return err('내 말을 골라 주세요.');
      if (!targets(s, f[0], f[1]).some(x => same(x, t))) return err('그 칸으로는 못 가요.');
      const cap = s.board[t[0]][t[1]];
      s.board[t[0]][t[1]] = pc; s.board[f[0]][f[1]] = null;
      if (cap) { captured = cap.p; if (cap.p !== 'wang') s.hands[seat].push(cap.p === 'hu' ? 'ja' : cap.p); }
      const promo = pc.p === 'ja' && t[0] === farRow(seat);
      if (promo) pc.p = 'hu';
      s.last = { seat, type: 'move', from: f, to: t, piece: pc.p, cap: captured, promo };
    } else if (a.type === 'drop') {
      if (typeof a.piece !== 'string' || !DROP_KINDS.includes(a.piece)) return err('내려놓을 말을 골라 주세요.');
      const i = s.hands[seat].indexOf(a.piece);
      if (i < 0) return err('손에 없는 말이에요.');
      const t = cellArg(a.to);
      if (!t) return err('놓을 칸을 골라 주세요.');
      if (s.board[t[0]][t[1]]) return err('빈 칸에만 놓을 수 있어요.');
      if (t[0] === farRow(seat)) return err('상대 끝줄에는 못 놓아요.');
      s.hands[seat].splice(i, 1);
      s.board[t[0]][t[1]] = { o: seat, p: a.piece };
      s.last = { seat, type: 'drop', from: null, to: t, piece: a.piece, cap: null, promo: false };
    } else return err('말을 움직이거나 손에 든 말을 내려놓아 주세요.');
    s.ply++;
    afterAction(s, seat, captured);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), my = !s.over && s.turn === seat;
    const mk = kingAt(s, seat), ok = kingAt(s, op);
    return {
      over: s.over, myTurn: my,
      flip: seat === 1,                    // 화면에서 판을 180도 돌려 내 쪽이 아래로
      board: s.board.map(row => row.map(p => p && { p: p.p, mine: p.o === seat })),
      myHand: sortHand(s.hands[seat]), oppHand: sortHand(s.hands[op]),
      moves: my ? legalMoves(s, seat) : [], // 지금 움직일 수 있는 말과 갈 칸
      drops: my ? dropCells(s, seat) : [],  // 손에 든 말을 놓을 수 있는 칸
      farRow: farRow(seat), homeRow: farRow(op),
      myKingIn: !!(mk && mk[0] === farRow(seat)),   // 내 왕이 상대 끝줄에 들어가 있음(버티면 승)
      oppKingIn: !!(ok && ok[0] === farRow(op)),    // 상대 왕이 내 끝줄에 들어와 있음(못 잡으면 패)
      last: s.last && { type: s.last.type, from: s.last.from, to: s.last.to, piece: s.last.piece, cap: s.last.cap, promo: s.last.promo, mine: s.last.seat === seat },
      ply: s.ply, maxPly: MAX_PLY,
      winner: s.over ? s.winner : null, reason: s.over ? s.reason : null,
    };
  },
  result(s) { return s.over ? { winner: s.winner, reason: s.reason } : null; },
};
