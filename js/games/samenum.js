// 같은 숫자 찾기: 4×4 판(숫자 칸 10개 + 기호 칸 6개)을 30초 외우면 판이 가려진다.
// 라운드마다 목표 수가 나오면 둘이 아무 때나 "숫자 칸 → 기호 칸 → 숫자 칸" 세 칸을 불러, 먼저 맞힌 쪽이 1점(빨리 하기).
import { OK, err, other, isInt, shuffle, range, winnerByPoints } from './util.js';

export const SIZE = 4, CELLS = SIZE * SIZE;
export const GOAL = 5, ROUNDS = 20, MEMO_MS = 30000;
export const OPS = ['+', '−', '×', '÷'];

const isNum = x => typeof x === 'number';

/** 숫자 a, 기호 op, 숫자 b로 만든 값. 규칙에 안 맞으면 null(− 는 1 이상만, ÷ 는 나누어떨어질 때만) */
export function calc(a, op, b) {
  if (op === '+') return a + b;
  if (op === '−') return a - b >= 1 ? a - b : null;
  if (op === '×') return a * b;
  if (op === '÷') return a % b === 0 ? a / b : null;
  return null;
}

/** 세 칸 [숫자 칸, 기호 칸, 숫자 칸]으로 만든 값. 칸 종류가 안 맞거나 규칙에 안 맞으면 null */
export function valueOf(board, cells) {
  const [a, op, b] = cells.map(i => board[i]);
  if (!isNum(a) || isNum(op) || !isNum(b)) return null;
  return calc(a, op, b);
}

/** 판에서 만들 수 있는 모든 [숫자 칸, 기호 칸, 숫자 칸]과 값 */
export function allCombos(board) {
  const nums = range(0, CELLS - 1).filter(i => isNum(board[i]));
  const ops = range(0, CELLS - 1).filter(i => !isNum(board[i]));
  const out = [];
  for (const a of nums) for (const o of ops) for (const b of nums) {
    if (a === b) continue;
    const value = calc(board[a], board[o], board[b]);
    if (value != null) out.push({ cells: [a, o, b], value });
  }
  return out;
}

/** 새 목표: 만들 수 있는 값 중 하나(되도록 바로 전 목표와 다르게) */
function pickTarget(s, rng) {
  const vals = [...new Set(allCombos(s.board).map(c => c.value))].sort((x, y) => x - y);
  const pool = vals.length > 1 ? vals.filter(x => x !== s.target) : vals;
  return pool[Math.floor(rng() * pool.length)];
}

/** 라운드 마무리: by = 맞힌 자리(둘 다 틀렸으면 -1), cells = 공개할 세 칸 */
function endRound(s, by, cells, rng) {
  s.last = { round: s.round, target: s.target, by, cells: cells.slice(), values: cells.map(i => s.board[i]), missed: s.blocked.slice() };
  if (by >= 0 && s.pts[by] >= GOAL) { s.over = true; s.winner = by; s.reason = `${GOAL}점을 먼저 냈어요.`; return; }
  s.round++; s.blocked = [false, false];
  if (s.round > ROUNDS) { s.over = true; s.winner = winnerByPoints(s.pts); s.reason = `${ROUNDS}라운드가 끝났어요.`; return; }
  s.target = pickTarget(s, rng);
}

export default {
  id: 'samenum', title: '같은 숫자 찾기', icon: '🔢', tagline: '외운 판에서 목표 수식을 먼저 부르기(빨리 하기)', kind: '기억',
  rules: [
    '4×4 판에 숫자(1~9) 칸 10개와 기호(+ − × ÷) 칸 6개가 있어요. 30초 동안 외우고 나면 판이 가려져요.',
    '라운드마다 목표 수가 나와요. "숫자 칸 → 기호 칸 → 숫자 칸" 순서로 세 칸을 골라 목표를 만들면 돼요. 칸끼리 붙어 있지 않아도 돼요.',
    '빨리 하기예요. 둘 다 아무 때나 부를 수 있고, 먼저 맞힌 쪽이 1점을 얻어요. 맞힌 세 칸을 잠깐 보여 주고 다음 라운드로 가요.',
    '틀리면 1점을 잃고(0점 아래로는 안 내려가요) 그 라운드엔 더 못 불러요. 둘 다 틀리면 정답 하나를 보여 주고 넘어가요.',
    '−는 결과가 1 이상일 때만, ÷는 나누어떨어질 때만 돼요.',
    `${GOAL}점을 먼저 내면 이겨요. ${ROUNDS}라운드가 끝나면 점수 많은 쪽이 이기고, 같으면 비겨요.`,
  ],
  create(rng, first) {
    const nums = [...range(1, 9), 1 + Math.floor(rng() * 9)];
    const ops = [...OPS, OPS[Math.floor(rng() * OPS.length)], OPS[Math.floor(rng() * OPS.length)]];
    return {
      board: shuffle([...nums, ...ops], rng),   // 동시에 하는 게임이라 first는 안 쓴다
      stage: 'memorize', ready: [false, false],
      round: 1, target: null, blocked: [false, false], pts: [0, 0], last: null,
      over: false, winner: null, reason: '',
    };
  },
  act(s, seat, a, rng) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type === 'ready') {
      if (s.stage !== 'memorize') return err('외우는 시간이 이미 끝났어요.');
      s.ready[seat] = true;
      if (s.ready[0] && s.ready[1]) { s.stage = 'play'; s.target = pickTarget(s, rng); }
      return OK;
    }
    if (a.type === 'claim') {
      if (s.stage !== 'play') return err('아직 외우는 시간이에요.');
      // 늦게 도착한 부르기(상대가 먼저 맞혀 라운드가 바뀜)는 벌점 없이 돌려보낸다
      if (a.round !== undefined && a.round !== s.round) return err('상대가 먼저 맞혀서 다음 라운드로 넘어갔어요.');
      if (s.blocked[seat]) return err('이번 라운드에는 더 부를 수 없어요.');
      const cells = a.cells;
      if (!Array.isArray(cells) || cells.length !== 3 || !cells.every(i => isInt(i, 0, CELLS - 1)) || new Set(cells).size !== 3) return err('서로 다른 세 칸을 골라 주세요.');
      if (valueOf(s.board, cells) === s.target) {
        s.pts[seat]++;
        endRound(s, seat, cells, rng);
        return OK;
      }
      // 틀림(칸 종류가 안 맞아도 틀린 것으로 친다 — 판이 가려져 있으니 기억 실수)
      s.pts[seat] = Math.max(0, s.pts[seat] - 1);
      s.blocked[seat] = true;
      if (s.blocked[other(seat)]) {
        const answers = allCombos(s.board).filter(c => c.value === s.target);
        endRound(s, -1, answers[Math.floor(rng() * answers.length)].cells, rng);
      }
      return OK;
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat), stage = s.over ? 'over' : s.stage;
    const open = new Set(stage === 'play' && s.last ? s.last.cells : []);
    const rel = by => (by === -1 ? 'none' : by === seat ? 'me' : 'opp');
    const l = s.last;
    return {
      over: s.over,
      myTurn: !s.over && (s.stage === 'memorize' ? !s.ready[seat] : !s.blocked[seat]),
      stage,                                          // memorize | play | over
      // 외우기·끝: 판 전체 · 맞히기: 지난 라운드에 공개된 세 칸만(나머지는 null)
      board: stage === 'play' ? s.board.map((x, i) => (open.has(i) ? x : null)) : s.board.slice(),
      memoMs: MEMO_MS,
      iReady: s.ready[seat], oppReady: s.ready[op],
      round: Math.min(s.round, ROUNDS), rounds: ROUNDS, goal: GOAL,
      target: stage === 'play' ? s.target : null,
      myPts: s.pts[seat], oppPts: s.pts[op],
      blocked: stage === 'play' && s.blocked[seat],   // 내가 이번 라운드에 틀려서 막힘
      oppBlocked: stage === 'play' && s.blocked[op],
      // 지난 라운드 결과: who = me | opp | none(둘 다 틀려서 정답 공개)
      last: l ? { round: l.round, target: l.target, who: rel(l.by), cells: l.cells.slice(), values: l.values.slice(), iMissed: l.missed[seat], oppMissed: l.missed[op] } : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: s.pts.slice(), unit: '점', reason: s.reason };
  },
};
