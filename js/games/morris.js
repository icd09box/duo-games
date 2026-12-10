// 모리스: 24점 판(네모 세 겹 + 변 가운데를 잇는 선)에 말 9개씩. 번갈아 놓고, 다 놓으면 선을 따라 옮긴다.
// 내 말 3개가 한 줄(밀)이 되면 같은 차례에 상대 말 1개를 떼어 낸다. 떼기는 따로 { type: 'remove' } 행동으로 받는다.
import { OK, err, other, isInt } from './util.js';

export const PIECES = 9, QUIET_LIMIT = 40, SIZE = 24;
const EMPTY = -1;

// 점 번호: 바깥 네모 0~7, 가운데 네모 8~15, 안쪽 네모 16~23.
// 네모마다 왼쪽 위 귀퉁이에서 시계 방향으로 귀퉁이·변 가운데를 번갈아 센다.
// POS = 화면 좌표(0~6 격자의 [x, y])
export const POS = [
  [0, 0], [3, 0], [6, 0], [6, 3], [6, 6], [3, 6], [0, 6], [0, 3],
  [1, 1], [3, 1], [5, 1], [5, 3], [5, 5], [3, 5], [1, 5], [1, 3],
  [2, 2], [3, 2], [4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [2, 3],
];
// 선으로 바로 이어진 이웃
export const ADJ = [
  [1, 7], [0, 2, 9], [1, 3], [2, 4, 11], [3, 5], [4, 6, 13], [5, 7], [6, 0, 15],
  [9, 15], [8, 10, 1, 17], [9, 11], [10, 12, 3, 19], [11, 13], [12, 14, 5, 21], [13, 15], [14, 8, 7, 23],
  [17, 23], [16, 18, 9], [17, 19], [18, 20, 11], [19, 21], [20, 22, 13], [21, 23], [22, 16, 15],
];
// 한 줄(밀) 16개: 네모마다 변 4개(12줄) + 변 가운데를 세 겹으로 잇는 4줄
export const MILLS = [
  [0, 1, 2], [2, 3, 4], [4, 5, 6], [6, 7, 0],
  [8, 9, 10], [10, 11, 12], [12, 13, 14], [14, 15, 8],
  [16, 17, 18], [18, 19, 20], [20, 21, 22], [22, 23, 16],
  [1, 9, 17], [3, 11, 19], [5, 13, 21], [7, 15, 23],
];
const MILLS_OF = POS.map((_, p) => MILLS.filter(m => m.includes(p)));

const count = (b, who) => b.reduce((n, x) => n + (x === who ? 1 : 0), 0);
const pointsOf = (b, who) => b.map((x, p) => (x === who ? p : -1)).filter(p => p >= 0);
/** 놓기 단계(누구든 손에 말이 남음) / 옮기기 단계 */
export const phaseOf = s => (s.hand[0] + s.hand[1] > 0 ? 'place' : 'move');
/** p에 있는 말이 지금 한 줄(밀) 안에 있나 */
export const inMill = (b, p) => b[p] !== EMPTY && MILLS_OF[p].some(m => m.every(q => b[q] === b[p]));

/** who의 말 중 떼어 낼 수 있는 것: 한 줄 밖의 말. 전부 한 줄 안이면 아무거나 */
export function removable(b, who) {
  const all = pointsOf(b, who), free = all.filter(p => !inMill(b, p));
  return free.length ? free : all;
}
/** 옮기기 단계에서 seat가 둘 수 있는 수: [{ from, to: [...] }]. 판에 3개뿐이면 아무 빈 점으로 날 수 있다 */
export function movesFor(b, seat) {
  const fly = count(b, seat) === 3, empties = pointsOf(b, EMPTY), out = [];
  for (const p of pointsOf(b, seat)) {
    const to = fly ? empties : ADJ[p].filter(q => b[q] === EMPTY);
    if (to.length) out.push({ from: p, to });
  }
  return out;
}

function finish(s, winner, reason) {
  s.over = true; s.winner = winner; s.reason = reason; s.removing = false;
  return OK;
}
/** 차례를 넘기고, 옮기기 단계면 진 사람·비김을 확인한다 */
function endTurn(s) {
  const me = s.turn, op = other(me);
  s.turn = op;
  if (phaseOf(s) !== 'move') return OK;
  const low = [0, 1].filter(p => count(s.board, p) <= 2);
  if (low.length === 2) return finish(s, -1, '둘 다 말이 2개 이하로 줄었어요.');
  if (low.length === 1) return finish(s, other(low[0]), '진 쪽 말이 2개 이하로 줄었어요.');
  if (!movesFor(s.board, op).length) return finish(s, me, '진 쪽이 움직일 수 있는 말이 없었어요.');
  if (s.quiet >= QUIET_LIMIT) return finish(s, -1, `말을 못 떼고 ${QUIET_LIMIT}수가 지났어요.`);
  return OK;
}
/** 말을 놓거나 옮긴 뒤: 한 줄이 되면 떼기 차례(같은 사람), 아니면 차례 넘김 */
function afterLand(s, p) {
  if (inMill(s.board, p) && count(s.board, other(s.turn)) > 0) { s.removing = true; return OK; }
  return endTurn(s);
}

export default {
  id: 'morris', title: '모리스', icon: '⭕', tagline: '셋을 한 줄로 모아 상대 말을 떼어 내는 판 놀이', kind: '전략',
  rules: [
    `각자 말 ${PIECES}개로 해요. 먼저 번갈아 빈 점에 하나씩 놓아요.`,
    `${PIECES}개를 다 놓으면 선을 따라 옆 빈 점으로 한 칸씩 옮겨요. 판에 내 말이 3개만 남으면 아무 빈 점으로 날아갈 수 있어요.`,
    '내 말 3개를 선 위 한 줄로 모으면 상대 말 1개를 떼어 내요. 한 줄에 든 말은 못 떼요(상대 말이 전부 한 줄 안이면 아무거나).',
    '옮기는 단계에서 판 위 내 말이 2개 이하가 되거나, 내 차례에 움직일 수 없으면 져요.',
    `옮기는 단계에서 말을 못 떼고 ${QUIET_LIMIT}수(둘이 합쳐)가 지나면 비겨요.`,
  ],
  create(rng, first) {
    return { board: Array(SIZE).fill(EMPTY), hand: [PIECES, PIECES], turn: first === 1 ? 1 : 0, removing: false, quiet: 0, last: null, over: false, winner: null, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (seat !== s.turn) return err('상대 차례예요.');
    const op = other(seat), b = s.board;
    // 한 줄을 만든 뒤: 상대 말 떼기만 받는다
    if (s.removing) {
      if (a.type !== 'remove') return err('먼저 떼어 낼 상대 말을 고르세요.');
      if (!isInt(a.p, 0, SIZE - 1) || b[a.p] !== op) return err('떼어 낼 상대 말을 골라 주세요.');
      if (!removable(b, op).includes(a.p)) return err('한 줄에 든 말은 뗄 수 없어요.');
      b[a.p] = EMPTY; s.removing = false; s.quiet = 0;
      if (s.last) s.last.removed = a.p;
      return endTurn(s);
    }
    if (phaseOf(s) === 'place') {
      if (a.type !== 'place') return err('지금은 빈 점에 말을 놓을 차례예요.');
      if (!isInt(a.p, 0, SIZE - 1)) return err('놓을 점을 골라 주세요.');
      if (b[a.p] !== EMPTY) return err('빈 점에만 놓을 수 있어요.');
      b[a.p] = seat; s.hand[seat]--;
      s.last = { seat, type: 'place', from: null, to: a.p, removed: null };
      return afterLand(s, a.p);
    }
    if (a.type !== 'move') return err('지금은 말을 옮길 차례예요.');
    if (!isInt(a.from, 0, SIZE - 1) || !isInt(a.to, 0, SIZE - 1)) return err('옮길 말과 갈 곳을 골라 주세요.');
    if (b[a.from] !== seat) return err('내 말을 골라 주세요.');
    if (b[a.to] !== EMPTY) return err('빈 점으로만 갈 수 있어요.');
    if (count(b, seat) !== 3 && !ADJ[a.from].includes(a.to)) return err('선을 따라 바로 옆 점으로만 갈 수 있어요.');
    b[a.from] = EMPTY; b[a.to] = seat; s.quiet++;
    s.last = { seat, type: 'move', from: a.from, to: a.to, removed: null };
    return afterLand(s, a.to);
  },
  view(s, seat) {
    const op = other(seat), b = s.board, my = !s.over && s.turn === seat, ph = phaseOf(s);
    const rel = x => (x === seat ? 'me' : x === op ? 'opp' : null);
    return {
      over: s.over, myTurn: my, phase: ph,
      removing: !s.over && s.removing,                  // 지금 차례인 사람이 상대 말을 떼는 중
      board: b.map(rel),                                 // 점 24개: 'me' | 'opp' | null
      myHand: s.hand[seat], oppHand: s.hand[op],          // 손에 든 말
      myOn: count(b, seat), oppOn: count(b, op),          // 판 위 말
      fly: ph === 'move' && count(b, seat) === 3,         // 내가 날 수 있나
      oppFly: ph === 'move' && count(b, op) === 3,
      places: my && !s.removing && ph === 'place' ? pointsOf(b, EMPTY) : [],
      movable: my && !s.removing && ph === 'move' ? movesFor(b, seat) : [],
      removable: my && s.removing ? removable(b, op) : [],
      inMill: b.map((x, p) => (inMill(b, p) ? p : -1)).filter(p => p >= 0),
      quiet: s.quiet, quietLimit: QUIET_LIMIT,
      last: s.last && { mine: s.last.seat === seat, type: s.last.type, from: s.last.from, to: s.last.to, removed: s.last.removed },
    };
  },
  result(s) {
    if (!s.over) return null;
    // 남은 말 수는 승패와 상관없을 때(40수 무승부) 헷갈리니 이유만 보여 준다
    return { winner: s.winner, reason: s.reason };
  },
};
