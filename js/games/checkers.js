// 체커: 8×8 판의 어두운 칸((줄 + 칸) 홀수)만 쓴다. 각자 말 12개를 가까운 세 줄에 놓고, 먼저 하는 사람(first)이 검은 말.
// 자리0은 아래쪽(5~7줄)에서 위로, 자리1은 위쪽(0~2줄)에서 아래로 간다. 화면은 자리1이면 판을 180° 돌려 내 말이 아래에 오게 그린다.
// 말은 앞 대각선 한 칸. 대각선으로 붙은 상대 말을 뛰어넘어 바로 뒤 빈 칸에 가면 잡기(보통 말은 앞으로만 잡음).
// 잡을 수 있으면 반드시 잡아야 하고(어느 말로 잡을지는 고름), 잡은 말이 또 잡을 수 있으면 같은 차례에 이어서 잡는다.
// 행동은 한 칸씩: 연속 잡기는 같은 말로 여러 번 보내고, 그동안 차례는 안 넘어간다(chain).
// 끝줄에 닿으면 왕이 되고, 왕은 앞뒤 대각선 한 칸 이동·앞뒤로 잡기(멀리 가지 않음). 연속 잡기 중 왕이 되면 그 차례는 끝.
// 상대 말을 다 잡거나 상대가 둘 수 없게 만들면 승. 잡기·왕 되기 없이 80수(두 사람 합, 연속 잡기는 한 수)가 지나면 무승부.
import { OK, err, other, isInt } from './util.js';

export const SIZE = 8, ROWS = 3, QUIET_MAX = 80;
export const dark = (r, c) => (r + c) % 2 === 1;
export const forward = who => (who === 0 ? -1 : 1);
export const farRow = who => (who === 0 ? 0 : SIZE - 1);
const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
export const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1];
const isPt = p => Array.isArray(p) && p.length === 2 && isInt(p[0], 0, SIZE - 1) && isInt(p[1], 0, SIZE - 1);

/** (r, c)의 말이 갈 수 있는 곳: 잡기 [{ to, cap }] · 그냥 이동 [{ to }] */
export function stepsOf(board, r, c) {
  const p = board[r][c], jumps = [], slides = [];
  if (!p) return { jumps, slides };
  for (const dr of p.k ? [-1, 1] : [forward(p.o)]) for (const dc of [-1, 1]) {
    const r1 = r + dr, c1 = c + dc;
    if (!inside(r1, c1)) continue;
    const q = board[r1][c1];
    if (!q) { slides.push({ to: [r1, c1] }); continue; }
    if (q.o === p.o) continue;
    const r2 = r1 + dr, c2 = c1 + dc;
    if (inside(r2, c2) && !board[r2][c2]) jumps.push({ to: [r2, c2], cap: [r1, c1] });
  }
  return { jumps, slides };
}

/** who가 지금 둘 수 있는 수 [{ from, to, cap }]. 잡을 수 있으면 잡기만, chain(이어서 잡는 말)이 있으면 그 말의 잡기만 */
export function legalMoves(board, who, chain = null) {
  if (chain) return stepsOf(board, chain[0], chain[1]).jumps.map(j => ({ from: chain.slice(), to: j.to, cap: j.cap }));
  const jumps = [], slides = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const p = board[r][c];
    if (!p || p.o !== who) continue;
    const st = stepsOf(board, r, c);
    for (const j of st.jumps) jumps.push({ from: [r, c], to: j.to, cap: j.cap });
    for (const m of st.slides) slides.push({ from: [r, c], to: m.to, cap: null });
  }
  return jumps.length ? jumps : slides;
}
export const countOf = (board, who, king = null) => board.reduce((n, row) => n + row.filter(p => p && p.o === who && (king == null || p.k === king)).length, 0);

export function startBoard() {
  const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if (!dark(r, c)) continue;
    if (r < ROWS) board[r][c] = { o: 1, k: false };
    else if (r >= SIZE - ROWS) board[r][c] = { o: 0, k: false };
  }
  return board;
}

const REASON = {
  all: '한쪽 말이 모두 잡혔어요.',
  stuck: '한쪽이 더 움직일 수 없게 됐어요.',
  quiet: `잡기·왕 되기 없이 ${QUIET_MAX}수가 지나 비겼어요.`,
};

/** 한 차례를 마친다: 기록, 무승부 수 세기, 승패 확인, 차례 넘기기 */
function endTurn(s, seat) {
  const t = s.cur;
  s.cur = null; s.chain = null; s.ply++;
  s.quiet = t.caps.length || t.crowned ? 0 : s.quiet + 1;
  s.last = t;
  s.log.push({ n: s.ply, seat, steps: t.path.length - 1, caps: t.caps.length, crowned: t.crowned });
  const op = other(seat);
  let end = null;
  if (!countOf(s.board, op)) end = 'all';
  else if (!legalMoves(s.board, op).length) end = 'stuck';
  else if (s.quiet >= QUIET_MAX) end = 'quiet';
  if (end) { s.over = true; s.end = end; s.winner = end === 'quiet' ? -1 : seat; return; }
  s.turn = op;
}

export default {
  id: 'checkers', title: '체커', icon: '🏁', tagline: '대각선으로 뛰어넘어 잡는 고전 판 놀이', kind: '전략',
  rules: [
    '8×8 판의 어두운 칸만 써요. 각자 말 12개를 가까운 세 줄에 놓고, 먼저 하는 사람이 검은 말이에요.',
    '말은 앞쪽 대각선으로 한 칸 가요. 대각선으로 붙은 상대 말을 뛰어넘어 바로 뒤 빈 칸에 가면 그 말을 잡아요.',
    '잡을 수 있으면 꼭 잡아야 해요. 잡은 말이 또 잡을 수 있으면 같은 차례에 이어서 잡아요.',
    '끝줄에 닿으면 왕이 돼요. 왕은 앞뒤 대각선으로 한 칸씩 가고 뒤로도 잡아요. 이어 잡다가 왕이 되면 그 차례는 끝나요.',
    `상대 말을 다 잡거나 상대가 둘 수 없게 만들면 이겨요. 잡기·왕 되기 없이 ${QUIET_MAX}수(둘이 합쳐)가 지나면 비겨요.`,
  ],
  create(rng, first) {
    const black = first === 1 ? 1 : 0;
    return { board: startBoard(), black, turn: black, chain: null, cur: null, last: null, ply: 0, quiet: 0, taken: [0, 0], log: [], over: false, winner: null, end: null };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type !== 'move') return err('알 수 없는 행동이에요.');
    if (seat !== s.turn) return err('상대 차례예요.');
    if (!isPt(a.from) || !isPt(a.to)) return err('움직일 말과 갈 칸을 골라 주세요.');
    const [fr, fc] = a.from, [tr, tc] = a.to;
    const p = s.board[fr][fc];
    if (!p || p.o !== seat) return err('내 말을 골라 주세요.');
    if (s.chain && !same(a.from, s.chain)) return err('방금 잡은 말로 이어서 잡아야 해요.');
    const list = legalMoves(s.board, seat, s.chain);
    const m = list.find(x => same(x.from, a.from) && same(x.to, a.to));
    if (!m) {
      const mustJump = list.length && list[0].cap;
      if (mustJump && stepsOf(s.board, fr, fc).slides.some(x => same(x.to, a.to))) return err('잡을 수 있는 말이 있으면 꼭 잡아야 해요.');
      if (mustJump && !list.some(x => same(x.from, a.from))) return err('잡을 수 있는 말로 잡아야 해요.');
      return err('그 칸으로는 갈 수 없어요.');
    }
    if (!s.cur) s.cur = { seat, path: [a.from.slice()], caps: [], crowned: false };
    s.board[tr][tc] = p; s.board[fr][fc] = null;
    s.cur.path.push([tr, tc]);
    if (m.cap) { s.board[m.cap[0]][m.cap[1]] = null; s.cur.caps.push(m.cap.slice()); s.taken[seat]++; }
    if (!p.k && tr === farRow(seat)) { p.k = true; s.cur.crowned = true; }
    // 잡은 뒤 같은 말로 또 잡을 수 있으면 차례를 안 넘긴다(왕이 막 됐으면 끝)
    if (m.cap && !s.cur.crowned && stepsOf(s.board, tr, tc).jumps.length) { s.chain = [tr, tc]; return OK; }
    endTurn(s, seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), my = !s.over && s.turn === seat;
    const code = p => (!p ? 0 : (p.o === seat ? 1 : -1) * (p.k ? 2 : 1));
    const list = my ? legalMoves(s.board, seat, s.chain) : [];
    const moves = [];
    for (const m of list) {
      let g = moves.find(x => same(x.from, m.from));
      if (!g) moves.push(g = { from: m.from, to: [], jump: !!m.cap });
      g.to.push(m.to);
    }
    const t = s.cur || s.last;
    const color = x => (x === s.black ? 'black' : 'red');
    return {
      over: s.over, myTurn: my,
      myColor: color(seat), oppColor: color(op),
      flip: seat === 1,                                      // true면 판을 180° 돌려 그려야 내 말이 아래
      board: s.board.map(row => row.map(code)),              // 0 빈 칸 · 1 내 말 · 2 내 왕 · -1 상대 말 · -2 상대 왕
      moves,                                                 // 지금 내가 둘 수 있는 수 [{ from, to: [[r, c], ...], jump }]
      mustJump: list.length > 0 && !!list[0].cap,            // 잡아야 하는 차례
      chain: s.chain ? s.chain.slice() : null,               // 이어서 잡는 중인 말(두 사람 모두 보임)
      last: t && { mine: t.seat === seat, path: t.path.map(x => x.slice()), caps: t.caps.map(x => x.slice()), crowned: t.crowned, done: !s.cur },
      myCount: countOf(s.board, seat), oppCount: countOf(s.board, op),
      myKings: countOf(s.board, seat, true), oppKings: countOf(s.board, op, true),
      myTaken: s.taken[seat], oppTaken: s.taken[op],         // 내가 잡은 상대 말 · 상대가 잡은 내 말
      ply: s.ply, quiet: s.quiet, quietMax: QUIET_MAX,
      log: s.log.map(e => ({ n: e.n, mine: e.seat === seat, steps: e.steps, caps: e.caps, crowned: e.crowned })),
      end: s.end,                                            // 끝난 까닭: all | stuck | quiet
      winner: s.over ? (s.winner === -1 ? 'draw' : s.winner === seat ? 'me' : 'opp') : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: [countOf(s.board, 0), countOf(s.board, 1)], unit: '남은 말', reason: REASON[s.end] };
  },
};
