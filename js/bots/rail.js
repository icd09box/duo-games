// 레일 잇기 컴퓨터(보통): 숨긴 정보가 없어 화면 데이터의 판으로 몇 수 앞을 직접 따져 본다.
// 닫을 수 있으면 닫고, 상대가 바로 닫게 되는 수·더 못 닫게 막는 수는 피한다. 남은 시간 안에서 수를 더 읽고,
// 승부가 안 보이는 수끼리는 "상대가 안전하게 둘 수 있는 수가 적은" 쪽을 고르되 조금 섞는다.
import { nextChoices, canStillClose, touches, EMPTY, RAIL, MIN_LOOP, MAX_STEP } from '../games/rail.js';

const WIN = 1, LOSE = -1;

/** 지금 판(st = { grid, path })에서 둘 수 있는 모든 이음: [{ end, cells }] */
function movesOf(st) {
  const v = { grid: st.grid, path: st.path, maxStep: MAX_STEP, minLoop: MIN_LOOP }, out = [];
  const walk = (end, cells) => {
    for (const p of nextChoices(v, end, cells)) {
      const next = [...cells, p];
      out.push({ end, cells: next });
      walk(end, next);
    }
  };
  walk(0, []); walk(1, []);
  return out;
}
const ends = st => [st.path[0], st.path[st.path.length - 1]];
const closes = (st, m) => touches(m.cells[m.cells.length - 1], ends(st)[1 - m.end]);

/** 이음을 적용한 새 판 */
function apply(st, m) {
  const grid = st.grid.map(row => row.slice());
  for (const [r, c] of m.cells) grid[r][c] = RAIL;
  const path = m.end === 0 ? [...m.cells.slice().reverse(), ...st.path] : [...st.path, ...m.cells];
  return { grid, path };
}
/** 둔 뒤 결과(둔 사람 기준): WIN(닫음·상대가 둘 곳 없음) · LOSE(더 못 닫게 막음) · 0 */
function outcome(st, m, next) {
  if (closes(st, m)) return WIN;
  const [a, b] = ends(next);
  if (!canStillClose(next.grid, a, b)) return LOSE;
  const v = { grid: next.grid, path: next.path, maxStep: MAX_STEP, minLoop: MIN_LOOP };
  if (!nextChoices(v, 0).length && !nextChoices(v, 1).length) return WIN;
  return 0;
}

/** 둘 차례인 쪽 기준 값: 1 이김 · −1 짐 · 0 모름. depth = 더 읽을 수 */
function negamax(st, depth, budget) {
  const ms = movesOf(st);
  if (!ms.length) return LOSE;
  if (ms.some(m => closes(st, m))) return WIN;
  if (depth <= 0 || Date.now() > budget.until) return 0;
  let best = LOSE;
  for (const m of ms) {
    const next = apply(st, m), o = outcome(st, m, next);
    if (o === WIN) return WIN;
    if (o === LOSE) continue;
    const val = -negamax(next, depth - 1, budget);
    if (val > best) best = val;
    if (best === WIN) return WIN;
    if (best === 0 && depth === 1) return 0;   // 한 수만 더 보는 깊이에선 0보다 나을 수 없음(바로 이기는 수는 위에서 봄)
  }
  return best;
}

/** 상대가 둘 수 있는 수 중 바로 지지 않는 수의 개수(적을수록 내게 좋음) */
function safeReplies(st, limit) {
  let n = 0;
  for (const m of movesOf(st)) {
    const next = apply(st, m), o = outcome(st, m, next);
    if (o === WIN) return 99;
    if (o === LOSE) continue;
    if (movesOf(next).some(x => closes(next, x))) continue;   // 그 수를 두면 내가 바로 닫음
    if (++n >= limit) break;
  }
  return n;
}

export default {
  perfect: true,
  cands: false,          // 화면 버튼 목록 없이 스스로 수를 만든다(엔진이 화면 따라가기를 건너뜀)
  pick(v, cands, ctx) {
    if (!v.myTurn) return null;
    const st = { grid: v.grid.map(row => row.slice()), path: v.path.map(p => p.slice()) };
    const ms = movesOf(st);
    if (!ms.length) return null;
    const win = ms.find(m => closes(st, m));
    if (win) return { type: 'extend', ...win };
    const t0 = Date.now();
    const scored = [];
    for (const m of ms) {
      const next = apply(st, m), o = outcome(st, m, next);
      if (o === WIN) return { type: 'extend', ...m };
      scored.push({ m, next, val: o === LOSE ? -2 : null, sc: 0 });
    }
    // 2수 앞(상대 응수 → 내가 바로 닫나)은 다 보고, 시간이 남으면 4수 앞까지(끝까지 못 본 수는 2수 앞 값 그대로)
    for (const depth of [2, 4]) {
      const budget = { until: depth === 2 ? Infinity : t0 + 50 };
      for (const x of scored) {
        if (x.val === -2 || x.val === LOSE || x.val === WIN) continue;
        const val = -negamax(x.next, depth - 1, budget);
        if (Date.now() > budget.until) break;
        x.val = val;
        if (val === WIN) return { type: 'extend', ...x.m };
      }
      if (Date.now() - t0 > 30) break;
    }
    // 승부가 안 보이는 수: 상대가 안전하게 둘 수 있는 수가 적을수록 좋음(시간 안에서만 셈)
    // (무작위 순서로 세고, 시간이 다 돼 못 센 수는 센 수보다 뒤로)
    const open = scored.filter(x => x.val === 0).map(x => [ctx.rnd(), x]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    for (const x of open) {
      x.sc = (Date.now() - t0 < 90 ? -safeReplies(x.next, 30) : -40) + ctx.rnd() * 3;
    }
    const rank = x => (x.val === 0 ? 0 : x.val === LOSE ? 1 : 2);
    scored.sort((a, b) => rank(a) - rank(b) || b.sc - a.sc);
    return scored.map(x => ({ type: 'extend', end: x.m.end, cells: x.m.cells }));
  },
};
