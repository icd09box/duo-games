// 육각 숫자: 육각 칸 19개(반지름 2인 육각판)에 1~9를 적어 30초 외우면 가려진다.
// 번갈아 한 번씩, 목표 수와 합이 같은 "한 줄로 이어진 세 칸"을 고르거나 "이 목표는 없어요"를 외친다.
import { OK, err, other, isInt, winnerByPoints } from './util.js';

export const RADIUS = 2, GOAL = 5, MAX_TURNS = 40, MEMO_MS = 30000;
export const RANDOM_TARGET = 0.2, TARGET_MIN = 6, TARGET_MAX = 27;

/** 칸 좌표(축 좌표 [q, r], 셋째 축 s = −q−r). r(위→아래), q(왼→오른) 순서로 번호 0~18 */
export const CELLS = [];
for (let r = -RADIUS; r <= RADIUS; r++) for (let q = -RADIUS; q <= RADIUS; q++) if (Math.abs(q + r) <= RADIUS) CELLS.push([q, r]);
const INDEX = new Map(CELLS.map(([q, r], i) => [`${q},${r}`, i]));
export const cellAt = (q, r) => (INDEX.has(`${q},${r}`) ? INDEX.get(`${q},${r}`) : -1);

/** 한 줄 세 칸: 세 축 방향(가로·두 대각선) 중 하나로 이웃하게 이어진 세 칸. 모두 27묶음 */
export const DIRS = [[1, 0], [0, 1], [1, -1]];
export const LINES = [];
for (const [q, r] of CELLS) for (const [dq, dr] of DIRS) {
  const b = cellAt(q + dq, r + dr), c = cellAt(q + 2 * dq, r + 2 * dr);
  if (b >= 0 && c >= 0) LINES.push([cellAt(q, r), b, c]);
}
const keyOf = cells => cells.slice().sort((x, y) => x - y).join(',');
const LINE_OF = new Map(LINES.map((l, i) => [keyOf(l), i]));
/** 고른 세 칸이 한 줄 세 칸이면 그 묶음 번호(순서 무관), 아니면 -1 */
export function lineOf(cells) {
  if (!Array.isArray(cells) || cells.length !== 3 || !cells.every(i => isInt(i, 0, CELLS.length - 1))) return -1;
  const k = keyOf(cells);
  return LINE_OF.has(k) ? LINE_OF.get(k) : -1;
}

const sumOf = (nums, li) => LINES[li].reduce((n, i) => n + nums[i], 0);
const usedSet = s => new Set(s.used.map(u => u.line));
const unusedLines = s => { const u = usedSet(s); return LINES.map((_, i) => i).filter(i => !u.has(i)); };
/** 안 쓴 묶음 중 합이 목표와 같은 것들 */
export const matchingLines = s => unusedLines(s).filter(li => sumOf(s.nums, li) === s.target);

/** 새 목표: 80%는 안 쓴 묶음 하나의 합, 20%는 6~27 아무 수 */
function pickTarget(s, rng) {
  const open = unusedLines(s);
  if (open.length && rng() >= RANDOM_TARGET) return sumOf(s.nums, open[Math.floor(rng() * open.length)]);
  return TARGET_MIN + Math.floor(rng() * (TARGET_MAX - TARGET_MIN + 1));
}

/** 행동 하나가 끝나면: 차례 수를 세고, 승패를 보고, 차례를 넘긴다(맞혔으면 새 목표) */
function afterTurn(s, seat, scored, rng) {
  s.turns++;
  if (s.pts[seat] >= GOAL) { s.over = true; s.winner = seat; s.reason = `${GOAL}점을 먼저 냈어요.`; return; }
  if (s.turns >= MAX_TURNS) { s.over = true; s.winner = winnerByPoints(s.pts); s.reason = `${MAX_TURNS}차례가 다 지났어요.`; return; }
  s.turn = other(seat);
  if (scored) s.target = pickTarget(s, rng);
}

export default {
  id: 'hexagon', title: '육각 숫자', icon: '⬡', tagline: '외운 육각판에서 한 줄 세 칸의 합 맞히기', kind: '기억',
  rules: [
    '육각 칸 19개에 1~9 숫자가 적혀 있어요. 30초 동안 외우고 나면 숫자가 가려져요.',
    '번갈아 한 번씩 해요. 목표 수가 나오면 한 줄로 이어진 세 칸(가로나 두 대각선 방향)을 골라, 세 수의 합이 목표와 같으면 1점이에요.',
    '맞힌 세 칸은 끝까지 숫자가 보이고, 같은 세 칸은 다시 못 골라요. 맞히면 새 목표가 나와요.',
    '틀리면 점수는 그대로고 차례만 넘어가요. 목표도 그대로예요.',
    '"이 목표는 없어요"를 눌러 정말 없으면 1점, 있으면 1점을 잃어요(0점 아래로는 안 내려가요).',
    `${GOAL}점을 먼저 내면 이겨요. 둘이 합쳐 ${MAX_TURNS}차례가 지나면 점수 많은 쪽이 이기고, 같으면 비겨요.`,
  ],
  create(rng, first) {
    return {
      nums: CELLS.map(() => 1 + Math.floor(rng() * 9)),
      stage: 'memorize', ready: [false, false],
      turn: first, turns: 0, pts: [0, 0],
      used: [],          // [{ line: 묶음 번호, by: 맞힌 자리 }]
      target: null, last: null,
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
    if (a.type !== 'pick' && a.type !== 'none') return err('알 수 없는 행동이에요.');
    if (s.stage !== 'play') return err('아직 외우는 시간이에요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (a.type === 'pick') {
      const li = lineOf(a.cells);
      if (li < 0 || new Set(a.cells).size !== 3) return err('한 줄로 이어진 세 칸을 골라 주세요.');
      if (usedSet(s).has(li)) return err('이미 맞힌 세 칸이에요. 다른 줄을 골라 주세요.');
      const ok = sumOf(s.nums, li) === s.target;
      if (ok) { s.pts[seat]++; s.used.push({ line: li, by: seat }); }
      s.last = { by: seat, kind: 'pick', cells: LINES[li].slice(), ok, target: s.target, delta: ok ? 1 : 0 };
      afterTurn(s, seat, ok, rng);
      return OK;
    }
    // 이 목표는 없어요
    const ok = matchingLines(s).length === 0;
    const before = s.pts[seat];
    s.pts[seat] = ok ? before + 1 : Math.max(0, before - 1);
    s.last = { by: seat, kind: 'none', cells: null, ok, target: s.target, delta: s.pts[seat] - before };
    afterTurn(s, seat, ok, rng);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), stage = s.over ? 'over' : s.stage;
    const rel = by => (by === seat ? 'me' : 'opp');
    const shown = new Set(s.used.flatMap(u => LINES[u.line]));
    const l = s.last;
    return {
      over: s.over,
      myTurn: !s.over && (s.stage === 'memorize' ? !s.ready[seat] : s.turn === seat),
      stage,                                           // memorize | play | over
      // 외우기·끝: 숫자 전체 · 맞히기: 맞힌 줄의 칸만(나머지는 null)
      nums: stage === 'play' ? s.nums.map((n, i) => (shown.has(i) ? n : null)) : s.nums.slice(),
      memoMs: MEMO_MS,
      iReady: s.ready[seat], oppReady: s.ready[op],
      target: stage === 'play' ? s.target : null,
      myPts: s.pts[seat], oppPts: s.pts[op], goal: GOAL,
      turns: s.turns, maxTurns: MAX_TURNS,
      used: s.used.map(u => ({ cells: LINES[u.line].slice(), who: rel(u.by) })),   // 맞힌 줄(공개된 칸)
      // 지난 행동: kind = pick | none, ok = 맞았는지, delta = 점수 변화
      last: l ? { who: rel(l.by), kind: l.kind, cells: l.cells ? l.cells.slice() : null, ok: l.ok, target: l.target, delta: l.delta } : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: s.pts.slice(), unit: '점', reason: s.reason };
  },
};
