// 배 찾기 컴퓨터(보통): 남은 배가 놓일 수 있는 자리를 모두 세어 칸마다 확률 지도를 만들고 가장 높은 칸을 쏜다.
// 맞힌 칸(아직 격침 아님)이 있으면 그 칸을 덮는 자리에 큰 무게를 줘서 주변을 사냥한다. 배끼리 맞닿을 수 없다는 규칙으로
// 빗나감·격침된 배 둘레·맞힌 칸 옆(그 칸을 덮지 않는 자리)을 지운다. 상대 배 자리는 모른다(perfect: false).
import { N, cellsOf } from '../games/subs.js';

const key = (r, c) => r * N + c;
const around = (r, c) => {
  const out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const a = r + dr, b = c + dc;
    if (a >= 0 && a < N && b >= 0 && b < N) out.push(key(a, b));
  }
  return out;
};

/** 칸마다 점수(남은 배가 그 칸을 덮는 자리 수, 맞힌 칸을 덮으면 무게 큼) */
function heatMap(v) {
  const shot = new Map(v.myShots.map(x => [key(x.r, x.c), x.res]));
  const blocked = new Set(), sunkCells = new Set();
  for (const sh of v.oppShips) {
    if (!sh.sunk || !Number.isInteger(sh.r)) continue;
    for (const [r, c] of cellsOf(sh)) { sunkCells.add(key(r, c)); for (const k of around(r, c)) blocked.add(k); }
  }
  for (const [k, res] of shot) if (res === 'miss') blocked.add(k);
  const hits = [...shot].filter(([k, res]) => res !== 'miss' && !sunkCells.has(k)).map(([k]) => k);
  const nearHit = new Map();   // 칸 → 그 칸 옆(대각선 포함)에 있는 맞힌 칸들
  for (const h of hits) for (const k of around(Math.floor(h / N), h % N)) if (k !== h) (nearHit.get(k) || nearHit.set(k, []).get(k)).push(h);
  const heat = new Float64Array(N * N);
  const lens = v.oppShips.filter(sh => !sh.sunk).map(sh => sh.len);
  for (const len of lens) {
    for (const dir of ['h', 'v']) {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (dir === 'h' ? c + len > N : r + len > N) continue;
        const cells = cellsOf({ len, r, c, dir }).map(([a, b]) => key(a, b));
        if (cells.some(k => blocked.has(k))) continue;
        const own = new Set(cells);
        // 맞힌 칸 옆을 지나면서 그 칸을 덮지 않으면 두 배가 맞닿게 되므로 안 된다
        if (cells.some(k => (nearHit.get(k) || []).some(h => !own.has(h)))) continue;
        const covered = cells.filter(k => shot.get(k) === 'hit').length;
        const w = covered ? 40 ** covered : 1;
        for (const k of cells) if (!shot.has(k)) heat[k] += w;
      }
    }
  }
  return { heat, hunting: hits.length > 0 };
}

export default {
  perfect: false,
  cands: false,   // 수를 스스로 만들므로 화면 따라가기(후보 목록)를 건너뛴다
  pick(v, cands, { rnd }) {
    if (!v || v.over || !v.myTurn) return null;
    if (v.stage === 'setup') return { type: 'ready' };   // 처음 무작위 배치 그대로 시작
    if (v.stage !== 'play') return null;
    const { heat, hunting } = heatMap(v);
    const list = [];
    for (let k = 0; k < N * N; k++) if (heat[k] > 0) list.push({ k, s: heat[k] * (1 + rnd() * 0.05) });
    if (!list.length) return null;
    list.sort((a, b) => b.s - a.s);
    // 대개 가장 뜨거운 칸, 가끔(10%) 사냥 중이 아닐 때 2~3등 칸(동네 고수 정도로)
    const i = !hunting && rnd() < 0.1 ? Math.min(list.length - 1, 1 + Math.floor(rnd() * 2)) : 0;
    const order = [list[i], ...list.filter((_, j) => j !== i)].slice(0, 6);
    return order.map(x => ({ type: 'fire', r: Math.floor(x.k / N), c: x.k % N }));
  },
};
