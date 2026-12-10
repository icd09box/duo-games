// 선 긋기 컴퓨터(보통): 숨긴 정보가 없는 "마지막에 긋는 사람이 이기는" 게임이라 님(nim) 값으로 계산한다.
// 빈 칸을 이어진 덩어리로 나누면 덩어리마다 따로 노는 게임의 합이다. 작은 덩어리는 님 값(grundy)을 정확히 구하고,
// 모두 작으면 합(XOR)이 0이 되게 둔다(빈 칸이 많을 땐 가끔 놓침). 큰 덩어리가 남은 초반엔 몇백 개 후보만 보고
// "바로 이기는 수 > 상대가 바로 이기지 못하는 수 > 큰 덩어리를 잘게 나누는 수"로 고르며 조금 섞는다.
import { SIZE, EMPTY, MIN_LEN, MAX_LEN } from '../games/link.js';

const CELLS = SIZE * SIZE;
const POW = Array.from({ length: CELLS }, (_, i) => 2 ** i);
const NB = Array.from({ length: CELLS }, (_, i) => {
  const r = Math.floor(i / SIZE), c = i % SIZE, out = [];
  if (r > 0) out.push(i - SIZE); if (r < SIZE - 1) out.push(i + SIZE);
  if (c > 0) out.push(i - 1); if (c < SIZE - 1) out.push(i + 1);
  return out;
});
const SMALL = 13;                // 이 칸 수 이하 덩어리만 님 값을 정확히 구한다
const MEMO = new Map();          // 모양(돌리기·뒤집기 같은 것끼리) → 님 값. 판과 무관한 계산 결과라 모듈에 둔다
class OutOfBudget extends Error {}

/** 칸 목록 → 이어진 덩어리들 */
function components(cells) {
  const inSet = new Uint8Array(CELLS), seen = new Uint8Array(CELLS), out = [];
  for (const i of cells) inSet[i] = 1;
  for (const s of cells) {
    if (seen[s]) continue;
    const comp = [s]; seen[s] = 1;
    for (let k = 0; k < comp.length; k++) for (const j of NB[comp[k]]) if (inSet[j] && !seen[j]) { seen[j] = 1; comp.push(j); }
    out.push(comp);
  }
  return out;
}

/** 칸 집합 안에서 그을 수 있는 선(4~6칸). 같은 칸 묶음은 하나만: Map(mask → 칸 순서) */
function pathsIn(cells, cap = Infinity) {
  const inSet = new Uint8Array(CELLS), used = new Uint8Array(CELLS), out = new Map(), path = [];
  for (const i of cells) inSet[i] = 1;
  const dfs = (i, mask) => {
    if (out.size >= cap) return;
    path.push(i); used[i] = 1; mask += POW[i];
    if (path.length >= MIN_LEN && !out.has(mask)) out.set(mask, path.slice());
    if (path.length < MAX_LEN) for (const j of NB[i]) if (inSet[j] && !used[j]) dfs(j, mask);
    path.pop(); used[i] = 0;
  };
  for (const s of cells) dfs(s, 0);
  return out;
}
const hasPath = cells => cells.length >= MIN_LEN && pathsIn(cells, 1).size > 0;

/** 모양 열쇠: 8가지로 돌리고 뒤집은 것 중 가장 작은 글자열 */
function shapeKey(cells) {
  let best = null;
  const pts = cells.map(i => [Math.floor(i / SIZE), i % SIZE]);
  for (let t = 0; t < 8; t++) {
    const q = pts.map(([r, c]) => {
      let a = r, b = c;
      if (t & 1) [a, b] = [b, a];
      if (t & 2) a = -a;
      if (t & 4) b = -b;
      return [a, b];
    });
    const mr = Math.min(...q.map(p => p[0])), mc = Math.min(...q.map(p => p[1]));
    const k = q.map(([a, b]) => (a - mr) * 16 + (b - mc)).sort((x, y) => x - y).join(',');
    if (best === null || k < best) best = k;
  }
  return best;
}

/** 덩어리 하나의 님 값. budget(계산 수·시간)이 바닥나면 OutOfBudget */
function grundy(cells, budget) {
  if (cells.length < MIN_LEN) return 0;
  const key = shapeKey(cells);
  const got = MEMO.get(key);
  if (got !== undefined) return got;
  if (--budget.n < 0 || Date.now() > budget.until) throw new OutOfBudget();
  const seen = new Set();
  for (const [mask] of pathsIn(cells)) {
    const rest = cells.filter(i => Math.floor(mask / POW[i]) % 2 === 0);
    let g = 0;
    for (const comp of components(rest)) g ^= grundy(comp, budget);
    seen.add(g);
  }
  let m = 0;
  while (seen.has(m)) m++;
  MEMO.set(key, m);
  return m;
}
const tryGrundy = (cells, budget) => {
  if (cells.length > SMALL) return null;
  try { return grundy(cells, budget); } catch (e) { if (e instanceof OutOfBudget) return null; throw e; }
};

/** 무작위 선 몇 개(큰 덩어리용): 시작 칸을 고르고 빈 이웃으로 4~6칸 걷는다 */
function samplePaths(cells, n, rnd) {
  const inSet = new Uint8Array(CELLS), out = new Map();
  for (const i of cells) inSet[i] = 1;
  for (let k = 0; k < n * 4 && out.size < n; k++) {
    const len = MIN_LEN + Math.floor(rnd() * (MAX_LEN - MIN_LEN + 1));
    const path = [cells[Math.floor(rnd() * cells.length)]], used = new Set(path);
    while (path.length < len) {
      const nx = NB[path[path.length - 1]].filter(j => inSet[j] && !used.has(j));
      if (!nx.length) break;
      const j = nx[Math.floor(rnd() * nx.length)];
      path.push(j); used.add(j);
    }
    if (path.length < MIN_LEN) continue;
    const mask = path.reduce((s, i) => s + POW[i], 0);
    if (!out.has(mask)) out.set(mask, path);
  }
  return out;
}

const toAction = path => ({ type: 'draw', cells: path.map(i => [Math.floor(i / SIZE), i % SIZE]) });

export default {
  perfect: true,
  cands: false,          // 화면 버튼 목록 없이 스스로 수를 만든다(엔진이 화면 따라가기를 건너뜀)
  pick(v, cands, ctx) {
    if (!v.myTurn) return null;
    const rnd = ctx.rnd, budget = { n: 6000, until: Date.now() + 70 };   // 님 값 계산은 칸 수·시간 안에서만
    const empty = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (v.grid[r][c] === EMPTY) empty.push(r * SIZE + c);
    // 선을 그을 수 있는 덩어리만 의미가 있다
    const comps = components(empty).filter(hasPath).map(cells => ({ cells, g: tryGrundy(cells, budget) }));
    if (!comps.length) return null;
    const known = comps.filter(x => x.g !== null), big = comps.filter(x => x.g === null);
    const xorKnown = known.reduce((s, x) => s ^ x.g, 0);

    /** 덩어리 comp에 선 path를 그은 뒤 남는 덩어리들의 님 값 합(모르면 null)과 큰 덩어리 크기 */
    const after = (comp, mask) => {
      const rest = comp.cells.filter(i => Math.floor(mask / POW[i]) % 2 === 0);
      let g = 0, unknown = false, largest = 0, alive = 0;
      for (const part of components(rest)) {
        if (!hasPath(part)) continue;
        alive++;
        largest = Math.max(largest, part.length);
        const pg = tryGrundy(part, budget);
        if (pg === null) unknown = true; else g ^= pg;
      }
      return { g: unknown ? null : g, largest, alive };
    };

    // 1) 큰 덩어리가 없으면 정확히: 합이 0이 되는 수
    if (!big.length) {
      const wins = [], rest = [];
      for (const comp of comps) {
        const others = xorKnown ^ comp.g;
        for (const [mask, path] of pathsIn(comp.cells)) {
          const a = after(comp, mask);
          if (a.g !== null && (a.g ^ others) === 0) wins.push(path);
          else rest.push({ path, sc: a.largest + rnd() * 4 });   // 지는 판이면 상대가 헷갈리게 크게 남긴다
        }
      }
      // 동네 고수 정도: 빈 칸이 아직 많으면 가끔(12%) 이기는 수를 놓친다
      if (wins.length && (empty.length <= 16 || rnd() >= 0.12)) return toAction(wins[Math.floor(rnd() * wins.length)]);
      rest.sort((x, y) => y.sc - x.sc);
      return rest.slice(0, 30).map(x => toAction(x.path));
    }

    // 2) 큰 덩어리가 있으면: 작은 덩어리 수는 전부, 큰 덩어리 수는 무작위 몇백 개만 본다
    const scored = [];
    for (const comp of comps) {
      const list = comp.g === null ? samplePaths(comp.cells, Math.ceil(360 / big.length), rnd) : pathsIn(comp.cells, 400);
      const others = comps.filter(x => x !== comp);
      const othersKnown = others.every(x => x.g !== null);
      const othersXor = others.reduce((s, x) => s ^ (x.g || 0), 0);
      for (const [mask, path] of list) {
        const a = after(comp, mask);
        let sc;
        if (a.g !== null && othersKnown) sc = (a.g ^ othersXor) === 0 ? 100 : -100;   // 끝까지 계산됨: 이기는 수 / 지는 수
        else sc = -a.largest * 0.5 - (othersKnown ? 0 : Math.max(...others.filter(x => x.g === null).map(x => x.cells.length), 0) * 0.5);
        scored.push({ path, sc: sc + rnd() * 3 });
      }
    }
    if (!scored.length) return null;
    scored.sort((x, y) => y.sc - x.sc);
    return scored.slice(0, 40).map(x => toAction(x.path));
  },
};
