// 수식 피라미드: 타일 10장(위에서부터 1·2·3·4장)마다 기호(+ − × ÷)와 숫자(1~9).
// 서로 다른 타일 3장을 고른 순서대로 "첫 타일 숫자 → 둘째 기호·숫자 → 셋째 기호·숫자"로 왼쪽부터 계산해 목표 수를 만든다.
// 빨리 하기: 둘 다 아무 때나 부르기·다 찾았어요를 보낼 수 있고, 방장이 먼저 받은 행동부터 처리한다.
import { OK, err, isInt, shuffle, winnerByPoints } from './util.js';

const ROUNDS = 5, LIMIT = 60, N = 10;
export const OPS = ['+', '−', '×', '÷'];
/** 피라미드 줄별 타일 번호(위에서부터 1·2·3·4장) */
export const ROWS = [[0], [1, 2], [3, 4, 5], [6, 7, 8, 9]];

/** 서로 다른 타일 3장의 모든 순서 묶음(720개) */
const TRIPLES = [];
for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) for (let c = 0; c < N; c++) {
  if (a !== b && b !== c && a !== c) TRIPLES.push([a, b, c]);
}

/** 한 단계 계산. ÷가 나누어떨어지지 않으면 null */
export function apply(v, op, n) {
  if (op === '+') return v + n;
  if (op === '−') return v - n;
  if (op === '×') return v * n;
  return v % n === 0 ? v / n : null;
}
/** 고른 순서대로 왼쪽부터 계산(첫 타일 기호는 무시). 나누어떨어지지 않으면 null */
export function calc(tiles, idx) {
  let v = tiles[idx[0]].n;
  for (const i of idx.slice(1)) { v = apply(v, tiles[i].op, tiles[i].n); if (v == null) return null; }
  return v;
}
/** 목표 수가 나오는 모든 순서 묶음 */
export function solutionsFor(tiles, target) { return TRIPLES.filter(t => calc(tiles, t) === target); }
const sameTriple = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** 목표 후보: 1~99이고 정답이 2~6개인 값 → 모자라면 정답 2개 이상인 아무 값. 서로 다른 값 ROUNDS개 */
function pickTargets(tiles, rng, relaxed) {
  const count = new Map();
  for (const t of TRIPLES) { const v = calc(tiles, t); if (v != null) count.set(v, (count.get(v) || 0) + 1); }
  const vals = [...count.keys()].sort((a, b) => a - b);
  const good = vals.filter(v => (relaxed ? count.get(v) >= 2 : v >= 1 && v <= 99 && count.get(v) >= 2 && count.get(v) <= 6));
  return good.length >= ROUNDS ? shuffle(good, rng).slice(0, ROUNDS) : null;
}
const FALLBACK = [[0, 5], [0, 3], [1, 4], [2, 2], [3, 6], [0, 2], [1, 7], [2, 3], [0, 8], [1, 1]].map(([o, n]) => ({ op: OPS[o], n }));

function endRound(s, end, by) {
  const target = s.targets[s.round - 1];
  s.history.push({ round: s.round, target, sols: solutionsFor(s.tiles, target), found: s.found, end, by });
  s.round++; s.found = []; s.moves = 0;
  if (s.round > ROUNDS) s.over = true;
}

/** 한 번 행동할 때마다: 둘이 합쳐 LIMIT번이면 정답 공개하고 다음 라운드 */
function countMove(s) { s.moves++; if (s.moves >= LIMIT) endRound(s, 'limit', null); }

export default {
  id: 'pyramid', title: '수식 피라미드', icon: '🔺', tagline: '타일 세 장으로 목표 수를 먼저 만들기(빨리 하기)', kind: '계산',
  rules: [
    '타일 10장이 피라미드(위에서부터 1·2·3·4장)로 놓여 있어요. 타일마다 기호(+ − × ÷)와 숫자(1~9)가 있어요.',
    '서로 다른 타일 3장을 골라요. 첫 타일은 숫자만 쓰고, 둘째·셋째는 기호와 숫자를 써서 왼쪽부터 차례로 계산해요(곱셈 먼저 아님). ÷는 나누어떨어질 때만 돼요.',
    '목표 수가 나오면 아무 때나 "부르기"! 처음 나온 답이면 +1점, 이미 나왔거나 틀리면 −1점이에요(0점 아래로는 안 내려가요). 같은 3장도 순서가 다르면 다른 답이에요.',
    '더 없다고 생각하면 "다 찾았어요": 정말 없으면 +3점과 다음 라운드, 남아 있으면 −1점이에요.',
    `라운드마다 목표 수가 바뀌고, ${ROUNDS}라운드 뒤 점수가 많은 쪽이 이겨요. 한 라운드에 둘이 합쳐 ${LIMIT}번 행동하면 정답을 공개하고 넘어가요.`,
  ],
  create(rng) {
    let tiles = null, targets = null;
    for (let tries = 0; !targets && tries < 200; tries++) {
      tiles = Array.from({ length: N }, () => ({ op: OPS[Math.floor(rng() * 4)], n: 1 + Math.floor(rng() * 9) }));
      targets = pickTargets(tiles, rng, tries >= 100);
    }
    if (!targets) { tiles = FALLBACK.map(t => ({ ...t })); targets = pickTargets(tiles, rng, true); }
    return { tiles, targets, round: 1, pts: [0, 0], found: [], moves: 0, last: null, history: [], over: false };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    const target = s.targets[s.round - 1];
    if (a.type === 'claim') {
      const t = a.tiles;
      if (!Array.isArray(t) || t.length !== 3 || !t.every(i => isInt(i, 0, N - 1)) || new Set(t).size !== 3) return err('서로 다른 타일 3장을 골라 주세요.');
      const tiles = t.slice(), value = calc(s.tiles, tiles);
      const dup = s.found.some(f => sameTriple(f.tiles, tiles));
      const why = dup ? 'dup' : value == null ? 'div' : value !== target ? 'wrong' : 'new';
      const gain = why === 'new' ? 1 : s.pts[seat] > 0 ? -1 : 0;
      if (why === 'new') s.found.push({ tiles, seat });
      s.pts[seat] += gain;
      s.last = { seat, type: 'claim', tiles, value, why, gain, round: s.round };
      countMove(s);
      return OK;
    }
    if (a.type === 'done') {
      const left = solutionsFor(s.tiles, target).length - s.found.length;
      if (left <= 0) {
        s.pts[seat] += 3;
        s.last = { seat, type: 'done', tiles: null, value: null, why: 'clear', gain: 3, round: s.round };
        endRound(s, 'done', seat);
        return OK;
      }
      const gain = s.pts[seat] > 0 ? -1 : 0;
      s.pts[seat] += gain;
      s.last = { seat, type: 'done', tiles: null, value: null, why: 'left', gain, round: s.round };
      countMove(s);
      return OK;
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const rel = x => (x == null ? null : x === seat ? 'me' : 'opp');
    const h = s.history[s.history.length - 1];
    const whoFound = (hist, t) => { const f = hist.found.find(x => sameTriple(x.tiles, t)); return f ? rel(f.seat) : null; };
    return {
      over: s.over, myTurn: !s.over,                       // 빨리 하기: 끝나기 전엔 둘 다 언제든 할 수 있어요
      round: Math.min(s.round, ROUNDS), rounds: ROUNDS,
      tiles: s.tiles.map(t => ({ op: t.op, n: t.n })),      // 공개 정보
      target: s.over ? null : s.targets[s.round - 1],
      pts: s.pts.slice(),                                   // [자리0, 자리1]
      found: s.over ? [] : s.found.map(f => ({ tiles: f.tiles.slice(), by: rel(f.seat) })),   // 이번 라운드에 나온 답
      movesLeft: s.over ? 0 : LIMIT - s.moves, limit: LIMIT,
      last: s.last && { by: rel(s.last.seat), type: s.last.type, tiles: s.last.tiles && s.last.tiles.slice(), value: s.last.value, why: s.last.why, gain: s.last.gain, round: s.last.round },
      // 끝난 라운드만 정답 전체 공개(이번 라운드의 남은 정답 수는 숨김)
      lastRound: h ? { round: h.round, target: h.target, end: h.end, by: rel(h.by), sols: h.sols.map(t => ({ tiles: t.slice(), by: whoFound(h, t) })) } : null,
      history: s.history.map(x => ({
        round: x.round, target: x.target, total: x.sols.length, end: x.end, by: rel(x.by),
        mine: x.found.filter(f => f.seat === seat).length, opp: x.found.filter(f => f.seat !== seat).length,
      })),
    };
  },
  result(s) { return s.over ? { winner: winnerByPoints(s.pts), score: s.pts.slice(), unit: '점' } : null; },
};
