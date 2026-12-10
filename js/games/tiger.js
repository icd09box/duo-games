// 호랑이와 염소: 5×5 점 판. 호랑이 4마리(네 귀퉁이)와 염소 20마리(손에서 시작).
// first 자리가 염소, 다른 자리가 호랑이. 염소가 먼저 둔다. 점 번호는 p = 행 × 5 + 열 (0~24).
import { OK, err, other, isInt } from './util.js';

export const N = 5, SIZE = N * N, GOATS = 20, CAPTURE_WIN = 5, QUIET_LIMIT = 50;
export const CORNERS = [0, N - 1, N * (N - 1), SIZE - 1];
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
// 가로·세로 선은 모두, 대각선 선은 (행+열)이 짝수인 점에서만 이어진다
const hasLine = (r, c, dr, dc) => dr === 0 || dc === 0 || (r + c) % 2 === 0;

// ADJ[p] = 선으로 바로 이어진 이웃, JUMPS[p] = [[넘을 점, 내릴 점], ...] (같은 선 위 두 칸)
export const ADJ = [], JUMPS = [];
for (let p = 0; p < SIZE; p++) {
  const r = Math.floor(p / N), c = p % N, adj = [], jumps = [];
  for (const [dr, dc] of DIRS) {
    if (!hasLine(r, c, dr, dc) || !inside(r + dr, c + dc)) continue;
    adj.push((r + dr) * N + c + dc);
    if (inside(r + 2 * dr, c + 2 * dc)) jumps.push([(r + dr) * N + c + dc, (r + 2 * dr) * N + c + 2 * dc]);
  }
  ADJ.push(adj); JUMPS.push(jumps);
}

const pointsOf = (b, x) => b.map((y, p) => (y === x ? p : -1)).filter(p => p >= 0);
/** 호랑이가 둘 수 있는 수: [{ from, to: [갈 곳 전부], jump: [그중 염소를 잡는 곳] }] */
export function tigerMoves(b) {
  const out = [];
  for (const p of pointsOf(b, 't')) {
    const steps = ADJ[p].filter(q => b[q] === null);
    const jump = JUMPS[p].filter(([o, l]) => b[o] === 'g' && b[l] === null).map(([, l]) => l);
    if (steps.length || jump.length) out.push({ from: p, to: steps.concat(jump), jump });
  }
  return out;
}
/** 염소가 옮길 수 있는 수(다 놓은 뒤): [{ from, to, jump: [] }] */
export function goatMoves(b) {
  const out = [];
  for (const p of pointsOf(b, 'g')) {
    const to = ADJ[p].filter(q => b[q] === null);
    if (to.length) out.push({ from: p, to, jump: [] });
  }
  return out;
}
/** 지금 판에서 호랑이가 뛰어넘어 잡을 수 있는 곳 전부: [{ from, over, to }] */
export function threats(b) {
  const out = [];
  for (const p of pointsOf(b, 't')) for (const [o, l] of JUMPS[p]) if (b[o] === 'g' && b[l] === null) out.push({ from: p, over: o, to: l });
  return out;
}

function finish(s, winner, reason) { s.over = true; s.winner = winner; s.reason = reason; return OK; }

export default {
  id: 'tiger', title: '호랑이와 염소', icon: '🐯', tagline: '호랑이 넷과 염소 스물의 쫓고 막기', kind: '전략',
  rules: [
    `5×5 점 판에서 한 사람은 호랑이 4마리(네 귀퉁이), 한 사람은 염소 ${GOATS}마리를 맡아요. 판마다 역할이 바뀌어요.`,
    '염소가 먼저 둬요. 손에 염소가 남아 있으면 빈 점에 하나 놓고, 다 놓은 뒤부터는 선을 따라 옆 빈 점으로 한 칸 옮겨요.',
    '호랑이는 선을 따라 옆 빈 점으로 한 칸 가거나, 같은 선 위 바로 옆 염소를 뛰어넘어 잡아요(한 번에 한 마리).',
    '대각선은 판에 선이 그어진 곳으로만 다닐 수 있어요.',
    `호랑이는 염소 ${CAPTURE_WIN}마리를 잡으면 이겨요. 염소는 호랑이가 하나도 못 움직이게 가두면 이겨요(염소가 못 움직이면 호랑이 승).`,
    `염소를 다 놓은 뒤 잡기 없이 ${QUIET_LIMIT}수(둘이 합쳐)가 지나면 비겨요.`,
  ],
  create(rng, first) {
    const board = Array(SIZE).fill(null);
    for (const p of CORNERS) board[p] = 't';
    const goat = first === 1 ? 1 : 0;
    return { board, goat, turn: goat, hand: GOATS, captured: 0, quiet: 0, last: null, over: false, winner: null, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (seat !== s.turn) return err('상대 차례예요.');
    const b = s.board;
    if (seat === s.goat) {
      if (s.hand > 0) {
        if (a.type !== 'place') return err('염소를 다 놓기 전에는 빈 점에 놓아야 해요.');
        if (!isInt(a.p, 0, SIZE - 1)) return err('놓을 점을 골라 주세요.');
        if (b[a.p] !== null) return err('빈 점에만 놓을 수 있어요.');
        b[a.p] = 'g'; s.hand--;
        s.last = { who: 'g', type: 'place', from: null, to: a.p, over: null };
      } else {
        if (a.type !== 'move') return err('염소를 옮길 차례예요.');
        if (!isInt(a.from, 0, SIZE - 1) || !isInt(a.to, 0, SIZE - 1)) return err('옮길 염소와 갈 곳을 골라 주세요.');
        if (b[a.from] !== 'g') return err('내 염소를 골라 주세요.');
        if (b[a.to] !== null) return err('빈 점으로만 갈 수 있어요.');
        if (!ADJ[a.from].includes(a.to)) return err('선을 따라 바로 옆 점으로만 갈 수 있어요.');
        b[a.from] = null; b[a.to] = 'g'; s.quiet++;
        s.last = { who: 'g', type: 'move', from: a.from, to: a.to, over: null };
      }
      s.turn = other(seat);
      if (!tigerMoves(b).length) return finish(s, seat, '호랑이가 갇혀서 움직일 곳이 없어요.');
    } else {
      if (a.type !== 'move') return err('호랑이를 옮길 차례예요.');
      if (!isInt(a.from, 0, SIZE - 1) || !isInt(a.to, 0, SIZE - 1)) return err('옮길 호랑이와 갈 곳을 골라 주세요.');
      if (b[a.from] !== 't') return err('내 호랑이를 골라 주세요.');
      if (b[a.to] !== null) return err('빈 점으로만 갈 수 있어요.');
      let over = null;
      if (!ADJ[a.from].includes(a.to)) {
        const j = JUMPS[a.from].find(([o, l]) => l === a.to && b[o] === 'g');
        if (!j) return err('선을 따라 한 칸 가거나, 바로 옆 염소를 뛰어넘어야 해요.');
        over = j[0];
      }
      b[a.from] = null; b[a.to] = 't';
      if (over != null) { b[over] = null; s.captured++; s.quiet = 0; } else if (s.hand === 0) s.quiet++;
      s.last = { who: 't', type: over != null ? 'jump' : 'move', from: a.from, to: a.to, over };
      if (s.captured >= CAPTURE_WIN) return finish(s, seat, `호랑이가 염소 ${CAPTURE_WIN}마리를 잡았어요.`);
      s.turn = s.goat;
      if (s.hand === 0 && !goatMoves(b).length) return finish(s, seat, '염소가 움직일 곳이 없어요.');
    }
    if (s.hand === 0 && s.quiet >= QUIET_LIMIT) return finish(s, -1, `잡기 없이 ${QUIET_LIMIT}수가 지났어요.`);
    return OK;
  },
  view(s, seat) {
    const role = seat === s.goat ? 'goat' : 'tiger', my = !s.over && s.turn === seat, b = s.board;
    const placing = role === 'goat' && s.hand > 0;
    return {
      over: s.over, myTurn: my, role, turnRole: s.turn === s.goat ? 'goat' : 'tiger',
      board: b.slice(),                                   // 점 25개: 't' | 'g' | null
      hand: s.hand, goats: GOATS, onBoard: pointsOf(b, 'g').length,
      captured: s.captured, captureGoal: CAPTURE_WIN,
      counting: s.hand === 0, quiet: s.quiet, quietLimit: QUIET_LIMIT,
      places: my && placing ? pointsOf(b, null) : [],
      moves: my && !placing ? (role === 'tiger' ? tigerMoves(b) : goatMoves(b)) : [],
      threats: s.over ? [] : threats(b),                  // 호랑이가 지금 뛰어 잡을 수 있는 곳(둘 다 봄)
      last: s.last && { ...s.last },
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: s.reason };
  },
};
