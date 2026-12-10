// 눈치 윷놀이 컴퓨터(보통): 두 사람이 윷가락 면을 몰래 동시에 내는 게임이라 화면 데이터와 기억(mem)만 쓴다(perfect: false).
// 면 고르기: 내 면 4가지 × 상대 면 4가지로 나오는 결과마다 "그 결과로 가는 쪽이 제일 좋은 말을 옮긴 뒤 판세"를 매겨 표를 만들고,
//   그 표의 균형 전략(섞는 비율)을 구한다. 지난 던지기에서 본 상대 버릇(역할별 면 빈도)을 섞어 기대값이 가장 큰 면을 주로 내되,
//   셋에 한 번쯤은 균형 전략대로 섞어 낸다(매번 같은 면만 내지 않게).
// 말 고르기: 옮긴 뒤 판세(나간 거리·잡기·한 번 더·다음에 잡힐 위험)가 가장 좋은 말.
import { ROUTE, START, OUT, dest, rollOf, movesFor } from '../games/yut.js';

const FACES = [[false, false], [true, false], [false, true], [true, true]];
const faceIdx = f => FACES.findIndex(x => x[0] === !!f[0] && x[1] === !!f[1]);
const ROLLS = [-1, 1, 2, 3, 4, 5];

const rem = p => (p === OUT ? 0 : p === START ? 20 : ROUTE[p].length - 1);

/** me 기준 판세. next = 다음에 말을 옮기는 자리 */
function evalPos(pcs, me, next) {
  const op = 1 - me;
  if (pcs[me].every(p => p === OUT)) return 1000;
  if (pcs[op].every(p => p === OUT)) return -1000;
  let sc = 0;
  for (const p of pcs[me]) sc += 20 - rem(p) + (p === OUT ? 3 : 0);
  for (const p of pcs[op]) sc -= 20 - rem(p) + (p === OUT ? 3 : 0);
  // 다음에 가는 쪽이 잡을 수 있는 말(굴림마다 대충 20%로 본다)
  const atk = next, def = 1 - atk;
  let threat = 0;
  for (const q of new Set(pcs[def].filter(p => p >= 0))) {
    const n = pcs[def].filter(p => p === q).length;
    let hits = 0;
    for (const k of ROLLS) if (pcs[atk].some(p => p !== OUT && !(p === START && k < 0) && dest(p, k) === q)) hits++;
    if (hits) threat += (1 - 0.8 ** hits) * ((20 - rem(q)) * n + 3);
  }
  sc += (atk === me ? 1 : -1) * threat * 0.8;
  sc += (next === me ? 1 : -1) * 2.5;          // 다음 던지기를 가는 쪽이면 조금 이득
  return sc;
}

/** 말 묶음 o를 옮긴 뒤 판(자리 순서 pcs) */
function applyMove(pcs, mover, o) {
  const out = [pcs[0].slice(), pcs[1].slice()];
  for (const i of o.pieces) out[mover][i] = o.to;
  if (o.to >= 0) out[1 - mover] = out[1 - mover].map(q => (q === o.to ? START : q));
  return out;
}

/** 결과(steps, extra)가 나왔을 때 가는 쪽이 가장 좋게 옮긴 뒤의 판세(me 기준) */
function outcomeValue(pcs, me, mover, roll) {
  const opts = movesFor(pcs, mover, roll.steps);
  if (!opts.length) return evalPos(pcs, me, 1 - mover);
  let best = mover === me ? -Infinity : Infinity;
  for (const o of opts) {
    const after = applyMove(pcs, mover, o);
    const next = roll.extra || o.cap > 0 ? mover : 1 - mover;
    const val = evalPos(after, me, next);
    if (mover === me ? val > best : val < best) best = val;
  }
  return best;
}

/** 0합 행렬 게임 A[i][j](행 = 나)의 균형 전략을 가상 대국(fictitious play)으로 근사 */
function solve(A) {
  const n = A.length, rowCnt = Array(n).fill(0), colCnt = Array(n).fill(0);
  const rowSum = Array(n).fill(0), colSum = Array(n).fill(0);
  let i = 0, j = 0;
  for (let t = 0; t < 600; t++) {
    rowCnt[i]++; colCnt[j]++;
    for (let k = 0; k < n; k++) { rowSum[k] += A[k][j]; colSum[k] += A[i][k]; }
    i = rowSum.indexOf(Math.max(...rowSum));
    j = colSum.indexOf(Math.min(...colSum));
  }
  const tot = rowCnt.reduce((a, b) => a + b, 0);
  return { row: rowCnt.map(x => x / tot), col: colCnt.map(x => x / tot) };
}
const sample = (p, rnd) => { let x = rnd(); for (let k = 0; k < p.length; k++) { x -= p[k]; if (x <= 0) return k; } return p.length - 1; };

/** 지난 던지기에서 상대가 낸 면을 역할(가는 쪽/막는 쪽)별로 센다 */
function remember(v, mem) {
  if (!mem.opp) mem.opp = { mover: [0, 0, 0, 0], blocker: [0, 0, 0, 0] };
  const last = mem.lastN || 0;
  for (const e of v.log.slice().reverse()) {
    if (e.n <= last) continue;
    const k = faceIdx(e.sticks.opp);
    if (k >= 0) mem.opp[e.mine ? 'blocker' : 'mover'][k]++;
    mem.lastN = e.n;
  }
}

export default {
  perfect: false,
  cands: false,          // 화면 버튼 목록 없이 스스로 수를 만든다(엔진이 화면 따라가기를 건너뜀)
  pick(v, cands, ctx) {
    if (!v.myTurn || v.over) return null;
    const me = ctx.seat, op = 1 - me, rnd = ctx.rnd, mem = ctx.mem || {};
    const pcs = [];
    pcs[me] = v.mine.slice(); pcs[op] = v.opp.slice();
    remember(v, mem);

    if (v.stage === 'move') {
      const scored = v.options.map(o => {
        const after = applyMove(pcs, me, o);
        const next = (v.roll && v.roll.extra) || o.cap > 0 ? me : op;
        return { a: { type: 'move', from: o.from }, sc: evalPos(after, me, next) + rnd() * 0.3 };
      });
      scored.sort((x, y) => y.sc - x.sc);
      return scored.map(x => x.a);
    }
    if (v.stage !== 'throw' || v.myPick) return null;

    const mover = v.iMove ? me : op;
    // A[i][j]: 내가 FACES[i], 상대가 FACES[j]를 냈을 때 내 쪽 판세
    const A = FACES.map(mine => FACES.map(theirs => {
      const flat = [];
      flat[me] = mine; flat[op] = theirs;
      return outcomeValue(pcs, me, mover, rollOf(flat));
    }));
    const eq = solve(A);
    // 상대 버릇: 균형 전략을 바탕(가짜 4번)으로 본 것만큼 섞는다
    const seen = mem.opp[v.iMove ? 'blocker' : 'mover'];
    const total = seen.reduce((a, b) => a + b, 0), prior = 4;
    const q = eq.col.map((p, j) => (p * prior + seen[j]) / (prior + total));
    const u = A.map(row => row.reduce((s, x, j) => s + x * q[j], 0));
    // 본 게 없으면 균형 전략 그대로, 많이 볼수록 기대값이 큰 면 쪽으로 기울인다(그래도 20%는 균형 전략)
    const top = Math.max(...u), spread = Math.max(...A.flat()) - Math.min(...A.flat()) + 1e-9;
    const beta = Math.min(4, total / 3);
    const w = u.map((x, i) => (eq.row[i] + 0.05) * Math.exp(beta * (x - top) / (spread / 10)));
    const ws = w.reduce((a, b) => a + b, 0);
    const p = w.map((x, i) => 0.8 * x / ws + 0.2 * eq.row[i]);
    const k = sample(p, rnd);
    const pref = [k, ...[0, 1, 2, 3].filter(x => x !== k)];
    return pref.map(i => ({ type: 'throw', flat: FACES[i].slice() }));
  },
};
