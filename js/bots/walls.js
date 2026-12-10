// 벽 쌓기 '보통': 숨긴 정보가 없어 앞을 내다본다(perfect). view에 판 전부(말·벽)가 있어 그걸로 둬 본다.
// 점수 = 길 거리 비교: 벽만 막는다고 보고 칸마다 내 말과 상대 말 중 누가 더 가까운지(가까운 칸 +1, 먼 칸 −1),
// 이미 내 말만 남은 구역은 조금 더 쳐 준다. 모든 구역이 갈리면(끝) 실제 점수 차이를 크게 본다.
// 놓기 단계는 놓아 본 뒤 길 거리 비교. 본 단계는 (말·갈 칸·벽) 전부를 한 수로 보고, 좋은 6수는 상대 응수까지 본다.
// 수가 많아 sim(판 복사) 대신 view 사본에 직접 두고 되돌린다.
import { N, destinations, wallSlot } from '../games/walls.js';

const CELLS = N * N, FAR = 99, TOP = 6;

/** who 말들에서 벽만 피해 가는 칸별 거리 */
function dist(st, who) {
  const d = new Array(CELLS).fill(FAR), q = [];
  for (const [r, c] of st.pieces[who]) { const i = r * N + c; if (d[i]) { d[i] = 0; q.push(i); } }
  for (let k = 0; k < q.length; k++) {
    const i = q[k], r = (i / N) | 0, c = i % N, nd = d[i] + 1;
    if (r > 0 && st.hw[r - 1][c] == null && d[i - N] > nd) { d[i - N] = nd; q.push(i - N); }
    if (r < N - 1 && st.hw[r][c] == null && d[i + N] > nd) { d[i + N] = nd; q.push(i + N); }
    if (c > 0 && st.vw[r][c - 1] == null && d[i - 1] > nd) { d[i - 1] = nd; q.push(i - 1); }
    if (c < N - 1 && st.vw[r][c] == null && d[i + 1] > nd) { d[i + 1] = nd; q.push(i + 1); }
  }
  return d;
}
/** me 쪽에서 본 판세 */
function evaluate(st, me) {
  const dm = dist(st, me), dop = dist(st, 1 - me);
  let vor = 0, mine = 0, theirs = 0, mixed = false;
  for (let i = 0; i < CELLS; i++) {
    const a = dm[i] < FAR, b = dop[i] < FAR;   // 벽만 보면 같은 구역 = 서로 닿음
    if (a && b) { mixed = true; if (dm[i] < dop[i]) vor++; else if (dop[i] < dm[i]) vor--; }
    else if (a) mine++;
    else if (b) theirs++;
  }
  if (!mixed) { const diff = mine - theirs; return diff * 10 + Math.sign(diff) * 1000; }   // 다 갈림 = 끝
  return vor + 1.5 * (mine - theirs);
}
/** who의 i번째 말을 to로 옮기고 side 변에 벽: 되돌리기 함수를 돌려준다 */
function apply(st, who, i, to, side) {
  const prev = st.pieces[who][i], w = wallSlot(to[0], to[1], side), grid = w.k === 'h' ? st.hw : st.vw;
  st.pieces[who][i] = to; grid[w.r][w.c] = who;
  return () => { st.pieces[who][i] = prev; grid[w.r][w.c] = null; };
}
function movesOf(st, who) {
  const out = [];
  st.pieces[who].forEach((p, i) => { for (const d of destinations(st, p)) for (const side of d.walls) out.push({ i, from: p, to: d.at, side }); });
  return out;
}

export default {
  perfect: true,
  pick(v, cands, ctx) {
    if (!v || !v.myTurn) return null;
    const me = ctx.seat, op = 1 - me;
    const st = { pieces: v.pieces.map(ps => ps.map(p => p.slice())), hw: v.hw.map(r => r.slice()), vw: v.vw.map(r => r.slice()) };
    if (v.phase === 'place') {
      const taken = new Set(st.pieces.flat().map(p => p.join()));
      const scored = [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (taken.has(`${r},${c}`)) continue;
        st.pieces[me].push([r, c]);
        scored.push({ to: [r, c], val: evaluate(st, me) + ctx.rnd() * 1.5 });
        st.pieces[me].pop();
      }
      scored.sort((a, b) => b.val - a.val);
      return scored.map(x => ({ type: 'place', to: x.to }));
    }
    // 본 단계: 한 수 = 말 하나를 0~2칸 옮기고 벽 하나
    const mine = movesOf(st, me);
    if (!mine.length) return null;
    for (const m of mine) { const undo = apply(st, me, m.i, m.to, m.side); m.noise = ctx.rnd() * 0.8; m.val = evaluate(st, me) + m.noise; undo(); }
    mine.sort((a, b) => b.val - a.val);
    for (const m of mine.slice(0, TOP)) {
      const undo = apply(st, me, m.i, m.to, m.side);
      if (Math.abs(m.val) < 900) {   // 안 끝났으면 상대가 가장 아프게 받는 수
        let worst = Infinity;
        for (const o of movesOf(st, op)) { const u2 = apply(st, op, o.i, o.to, o.side); const e = evaluate(st, me); u2(); if (e < worst) worst = e; }
        if (worst !== Infinity) m.val = worst + m.noise;
      }
      undo();
      m.top = true;
    }
    const top = mine.filter(m => m.top).sort((a, b) => b.val - a.val), rest = mine.filter(m => !m.top);
    return [...top, ...rest].map(m => ({ type: 'move', from: m.from.slice(), to: m.to.slice(), wall: m.side }));
  },
};
