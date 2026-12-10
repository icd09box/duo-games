// 리버시 '보통': 숨긴 정보가 없어 미리 둬 본다(perfect).
// 내 수(sim) → 상대 응수까지 두 수를 보고 판세 점수가 가장 좋은 수. 점수 = 칸 가중치(모서리 크게,
// 빈 모서리 옆 X·C칸은 손해) + 둘 수 있는 곳 수 차이(기동력). 빈 칸이 적으면 돌 수 차이를 더 본다.
import { DIRS } from '../games/reversi.js';

const W = [
  [100, -20, 10, 5, 5, 10, -20, 100],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [100, -20, 10, 5, 5, 10, -20, 100],
];
// 모서리마다 붙은 X칸·C칸: 모서리가 이미 차 있으면 이 칸들은 위험하지 않다
const CORNER_NEAR = [[0, 0, [[0, 1], [1, 0], [1, 1]]], [0, 7, [[0, 6], [1, 7], [1, 6]]], [7, 0, [[6, 0], [7, 1], [6, 1]]], [7, 7, [[7, 6], [6, 7], [6, 6]]]];
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

// 판: view 그대로(0 빈 칸 · 1 나 · 2 상대)
function flips(b, r, c, who) {
  if (b[r][c] !== 0) return [];
  const op = 3 - who, out = [];
  for (const [dr, dc] of DIRS) {
    let y = r + dr, x = c + dc, n = 0;
    while (inside(y, x) && b[y][x] === op) { y += dr; x += dc; n++; }
    if (n && inside(y, x) && b[y][x] === who) for (let k = 1; k <= n; k++) out.push([r + dr * k, c + dc * k]);
  }
  return out;
}
function legal(b, who) {
  const out = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === 0 && flips(b, r, c, who).length) out.push([r, c]);
  return out;
}
function play(b, r, c, who) {
  const nb = b.map(row => row.slice());
  for (const [y, x] of flips(b, r, c, who)) nb[y][x] = who;
  nb[r][c] = who;
  return nb;
}
/** 나(1) 쪽에서 본 판세 */
function evaluate(b) {
  let mine = 0, theirs = 0, pos = 0, empty = 0;
  const w = W.map(row => row.slice());
  for (const [cr, cc, near] of CORNER_NEAR) if (b[cr][cc] !== 0) for (const [y, x] of near) w[y][x] = 4;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const v = b[r][c];
    if (v === 1) { mine++; pos += w[r][c]; } else if (v === 2) { theirs++; pos -= w[r][c]; } else empty++;
  }
  const m1 = legal(b, 1).length, m2 = legal(b, 2).length;
  if (!empty || !mine || !theirs || (!m1 && !m2)) return (mine - theirs) * 1000;   // 끝난 판
  return pos + 6 * (m1 - m2) + (empty <= 12 ? 8 * (mine - theirs) : 0);
}

export default {
  perfect: true,
  pick(v, cands, ctx) {
    if (!v || !v.myTurn || !v.moves.length) return null;
    const place = ([r, c]) => ({ type: 'place', r, c });
    const scored = [];
    for (const m of v.moves) {
      const res = ctx.sim(place(m));
      if (!res.ok) continue;
      const b1 = res.view.board;
      let val;
      if (res.result) val = evaluate(b1);
      else if (!res.oppView.moves.length) val = evaluate(b1) + 15;   // 상대가 둘 곳이 없어 한 번 더
      else {
        val = Infinity;
        for (const [r, c] of res.oppView.moves) { const e = evaluate(play(b1, r, c, 2)); if (e < val) val = e; }
      }
      scored.push({ m, val: val + ctx.rnd() * 2 });
    }
    if (!scored.length) return null;
    scored.sort((a, b) => b.val - a.val);
    return scored.map(x => place(x.m));
  },
};
