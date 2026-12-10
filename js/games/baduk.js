// 9줄 바둑: 9×9 판, 먼저 하는 사람(first)이 흑이고 먼저 둔다. 백 덤 6.5.
// 잡기(활로가 없어진 상대 돌 무리를 들어냄) · 자충수 금지(그 수로 상대를 잡으면 허용) · 단순 패 금지(바로 전 판 모양으로 되돌아가는 수 금지).
// 통과할 수 있고, 둘이 연달아 통과하면 계가 단계: 두 사람이 같이 보는 판에서 죽은 돌 무리를 눌러 표시/해제하고,
// 둘 다 "이대로 계가"를 누르면 끝. 누가 표시를 바꾸면 둘 다 다시 눌러야 한다. 누가 "계속 두기"를 누르면 표시를 지우고 다음 차례부터 다시 둔다.
// 점수(넓이 계산) = 판 위 내 산 돌 + 내 돌로만 둘러싸인 빈 칸(죽은 돌은 빼서 빈 칸으로 보고 셈). 백에 덤 6.5를 더하니 비김은 없다.
// 400수(통과 포함)가 되면 바로 계가 단계로 간다(이때는 계속 두기 없음). 기권은 공용 기권 버튼.
import { OK, err, other, isInt } from './util.js';

export const SIZE = 9, KOMI = 6.5, MAX_MOVES = 400;
const NB = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const emptyGrid = v => Array.from({ length: SIZE }, () => Array(SIZE).fill(v));

/** 판 모양을 문자열 하나로(패 비교용) */
export const keyOf = board => board.map(row => row.map(x => (x == null ? '.' : x)).join('')).join('/');

/** (r, c) 돌이 속한 무리(같은 색으로 상하좌우 이어진 돌)와 활로 수. 빈 칸이면 null */
export function groupAt(board, r, c) {
  const who = board[r][c];
  if (who == null) return null;
  const seen = new Set([r * SIZE + c]), stones = [[r, c]], libs = new Set();
  for (let i = 0; i < stones.length; i++) {
    const [y, x] = stones[i];
    for (const [dy, dx] of NB) {
      const ny = y + dy, nx = x + dx;
      if (!inside(ny, nx)) continue;
      const v = board[ny][nx], id = ny * SIZE + nx;
      if (v == null) libs.add(id);
      else if (v === who && !seen.has(id)) { seen.add(id); stones.push([ny, nx]); }
    }
  }
  return { who, stones, libs: libs.size };
}

/** who가 (r, c)에 두어 본다: { board, captured } 또는 둘 수 없으면 { error, ko? }. 원래 판은 안 바뀐다.
 *  prevKey = 바로 전 판 모양(그 모양으로 되돌아가면 패) */
export function tryPlace(board, r, c, who, prevKey = null) {
  if (board[r][c] != null) return { error: '빈 곳에만 둘 수 있어요.' };
  const b = board.map(row => row.slice());
  b[r][c] = who;
  const op = other(who), captured = [];
  for (const [dy, dx] of NB) {
    const y = r + dy, x = c + dx;
    if (!inside(y, x) || b[y][x] !== op) continue;
    const g = groupAt(b, y, x);
    if (g.libs === 0) for (const [sy, sx] of g.stones) { b[sy][sx] = null; captured.push([sy, sx]); }
  }
  if (!captured.length && groupAt(b, r, c).libs === 0) return { error: '자충수예요. 상대 돌을 잡지 못하면 활로가 없는 곳엔 둘 수 없어요.' };
  if (prevKey != null && keyOf(b) === prevKey) return { error: '패예요. 바로 되따낼 수 없어요. 다른 곳에 한 수 둔 뒤에 따내세요.', ko: true };
  return { board: b, captured };
}

/** who가 지금 둘 수 있는 곳과 패 때문에 못 두는 곳 */
export function movesFor(board, who, prevKey) {
  const legal = [], ko = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if (board[r][c] != null) continue;
    // 옆에 빈 칸이 있으면 자충수도 패도 아니다(패로 되돌아가려면 그 칸 사방이 상대 돌이어야 한다)
    if (NB.some(([dy, dx]) => inside(r + dy, c + dx) && board[r + dy][c + dx] == null)) { legal.push([r, c]); continue; }
    const t = tryPlace(board, r, c, who, prevKey);
    if (!t.error) legal.push([r, c]);
    else if (t.ko) ko.push([r, c]);
  }
  return { legal, ko };
}

/** 넓이 계산. dead[r][c]가 true인 돌은 빼고 빈 칸으로 본다.
 *  pts[자리] = 산 돌 + 그 자리 돌로만 둘러싸인 빈 칸, owner[r][c] = 집 주인(빈 칸·죽은 돌 자리만, 아무도 아니면 null) */
export function areaScore(board, dead = null) {
  const b = board.map((row, r) => row.map((x, c) => (dead && dead[r][c] ? null : x)));
  const pts = [0, 0], owner = emptyGrid(null), seen = emptyGrid(false);
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if (b[r][c] != null) { pts[b[r][c]]++; continue; }
    if (seen[r][c]) continue;
    const region = [[r, c]], touch = new Set();
    seen[r][c] = true;
    for (let i = 0; i < region.length; i++) {
      const [y, x] = region[i];
      for (const [dy, dx] of NB) {
        const ny = y + dy, nx = x + dx;
        if (!inside(ny, nx)) continue;
        if (b[ny][nx] != null) touch.add(b[ny][nx]);
        else if (!seen[ny][nx]) { seen[ny][nx] = true; region.push([ny, nx]); }
      }
    }
    if (touch.size === 1) {
      const who = [...touch][0];
      pts[who] += region.length;
      for (const [y, x] of region) owner[y][x] = who;
    }
  }
  return { pts, owner };
}

/** 계가 점수 [자리0, 자리1] (백에 덤 포함) */
function finalPoints(s) {
  const { pts } = areaScore(s.board, s.dead);
  const white = other(s.black);
  return pts.map((p, seat) => (seat === white ? p + KOMI : p));
}

function toCount(s, final) {
  s.stage = 'count'; s.final = final;
  s.dead = emptyGrid(false); s.agree = [false, false];
}

function finish(s) {
  const score = finalPoints(s);
  s.over = true; s.stage = 'over';
  s.score = score;
  s.winner = score[0] > score[1] ? 0 : 1;   // 덤이 .5라 같을 수 없다
  const color = s.winner === s.black ? '흑' : '백';
  s.reason = `${s.final ? `${MAX_MOVES}수가 되어 계가했어요. ` : ''}${color}이 ${Math.abs(score[0] - score[1])}집 차이로 이겼어요(백 덤 ${KOMI} 포함).`;
}

/** 한 수(돌 또는 통과)를 둔 뒤: 수 세기, 400수면 계가 단계로 */
function afterMove(s, seat) {
  s.moves++;
  s.turn = other(seat);
  if (s.moves >= MAX_MOVES) toCount(s, true);
  else if (s.passes >= 2) toCount(s, false);
}

export default {
  id: 'baduk', title: '9줄 바둑', icon: '⚪', tagline: '작은 바둑판에서 집을 더 많이 차지하기', kind: '전략',
  rules: [
    '9×9 판에 흑과 백이 번갈아 한 수씩 둬요. 먼저 하는 사람이 흑이고, 백은 덤 6.5집을 받아요.',
    '상하좌우로 이어진 돌 무리의 숨 쉴 곳(활로)을 모두 막으면 그 무리를 잡아 들어내요.',
    '활로가 없는 곳엔 못 둬요(그 수로 상대를 잡으면 괜찮아요). 패: 바로 전 판 모양으로 되돌리는 수는 못 둬요.',
    '언제든 통과할 수 있어요. 둘이 연달아 통과하면 계가: 죽은 돌 무리를 눌러 표시하고 둘 다 "이대로 계가"를 누르면 끝나요.',
    '점수 = 판 위 내 산 돌 + 내 돌로만 둘러싸인 빈 칸(죽은 돌은 빼고 셈). 백 점수에 덤을 더해 많은 쪽이 이겨요.',
    `계가 중 "계속 두기"를 누르면 다시 둬요. ${MAX_MOVES}수(통과 포함)가 되면 바로 계가해요.`,
  ],
  create(rng, first) {
    const black = first === 1 ? 1 : 0;
    return {
      board: emptyGrid(null), black, turn: black,
      caps: [0, 0], moves: 0, passes: 0, prev: null, last: null,
      stage: 'play', dead: null, agree: [false, false], final: false,
      over: false, winner: null, score: null, reason: '',
    };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (s.stage === 'play') {
      if (a.type !== 'place' && a.type !== 'pass') {
        return ['dead', 'score', 'resume'].includes(a.type) ? err('지금은 계가 단계가 아니에요.') : err('알 수 없는 행동이에요.');
      }
      if (seat !== s.turn) return err('상대 차례예요.');
      if (a.type === 'pass') {
        s.prev = keyOf(s.board);
        s.passes++;
        s.last = { seat, at: null, captured: 0 };
        afterMove(s, seat);
        return OK;
      }
      if (!isInt(a.r, 0, SIZE - 1) || !isInt(a.c, 0, SIZE - 1)) return err('둘 곳을 골라 주세요.');
      const t = tryPlace(s.board, a.r, a.c, seat, s.prev);
      if (t.error) return err(t.error);
      s.prev = keyOf(s.board);
      s.board = t.board;
      s.caps[seat] += t.captured.length;
      s.passes = 0;
      s.last = { seat, at: [a.r, a.c], captured: t.captured.length };
      afterMove(s, seat);
      return OK;
    }
    // 계가 단계: 두 사람 다 아무 때나
    if (a.type === 'dead') {
      if (!isInt(a.r, 0, SIZE - 1) || !isInt(a.c, 0, SIZE - 1)) return err('돌 무리를 골라 주세요.');
      if (s.board[a.r][a.c] == null) return err('돌이 있는 곳을 눌러 주세요.');
      const mark = !s.dead[a.r][a.c];
      for (const [y, x] of groupAt(s.board, a.r, a.c).stones) s.dead[y][x] = mark;
      s.agree = [false, false];
      return OK;
    }
    if (a.type === 'score') {
      if (s.agree[seat]) return err('이미 확인했어요. 상대를 기다리는 중이에요.');
      s.agree[seat] = true;
      if (s.agree[other(seat)]) finish(s);
      return OK;
    }
    if (a.type === 'resume') {
      if (s.final) return err(`${MAX_MOVES}수가 지나 더 둘 수 없어요. 계가로 끝내요.`);
      s.stage = 'play'; s.dead = null; s.agree = [false, false]; s.passes = 0;
      return OK;
    }
    if (a.type === 'place' || a.type === 'pass') return err('지금은 계가 단계예요. 더 두려면 "계속 두기"를 눌러 주세요.');
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat);
    const rel = x => (x == null ? 0 : x === seat ? 1 : 2);
    const color = x => (x === s.black ? 'black' : 'white');
    const playing = !s.over && s.stage === 'play';
    const counting = !s.over && s.stage === 'count';
    const mv = playing ? movesFor(s.board, s.turn, s.prev) : { legal: [], ko: [] };
    const scored = counting || (s.over && s.dead != null);
    const area = scored ? areaScore(s.board, s.dead) : null;
    const pts = scored ? (s.over ? s.score : finalPoints(s)) : null;
    const dead = [];
    if (s.dead) s.dead.forEach((row, r) => row.forEach((x, c) => { if (x) dead.push([r, c]); }));
    return {
      over: s.over,
      myTurn: (playing && s.turn === seat) || (counting && !s.agree[seat]),
      stage: s.over ? 'over' : s.stage,                 // play | count | over
      myColor: color(seat), oppColor: color(op),
      size: SIZE, komi: KOMI,
      board: s.board.map(row => row.map(rel)),          // 0 빈 곳 · 1 내 돌 · 2 상대 돌
      legal: playing && s.turn === seat ? mv.legal : [], // 지금 내가 둘 수 있는 곳
      ko: mv.ko,                                         // 패라서 지금 차례인 사람이 못 두는 곳(0~1곳)
      myCaps: s.caps[seat], oppCaps: s.caps[op],         // 잡은 돌 수
      moves: s.moves, maxMoves: MAX_MOVES,
      last: s.last && { mine: s.last.seat === seat, at: s.last.at && s.last.at.slice(), pass: !s.last.at, captured: s.last.captured },
      passes: playing ? s.passes : 0,                    // 연달아 통과한 수(1이면 한 번 더 통과하면 계가)
      dead,                                              // 계가: 죽은 돌로 표시된 곳(두 사람 같은 표시)
      area: area ? area.owner.map(row => row.map(x => (x == null ? 0 : x === seat ? 1 : 2))) : null,   // 계가: 집(0 없음 · 1 내 집 · 2 상대 집)
      score: pts ? { me: pts[seat], opp: pts[op] } : null,   // 계가: 예상 점수(백 덤 포함)
      agree: counting ? { me: s.agree[seat], opp: s.agree[op] } : null,   // 계가: "이대로 계가"를 눌렀는지
      final: s.final,                                    // 400수가 되어 계가 중(계속 두기 없음)
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: s.score.slice(), unit: '집', reason: s.reason };
  },
};
