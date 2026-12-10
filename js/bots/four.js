// 사목 '보통': 숨긴 정보가 없어 미리 둬 본다(perfect).
// 1) 바로 넷을 잇는 열이 있으면 둔다 2) 상대가 바로 잇는 열은 막는다
// 3) 나머지는 내 수(sim) → 상대 응수까지 두 수를 보고, 상대에게 이길 자리를 내주는 열은 피한다.
//    판세 점수 = 가운데 열 + 넷 칸 창(가로·세로·대각선)마다 한쪽 돌만 2·3개인 줄. 같은 점수면 조금 섞는다.
import { landRow, winCells, COLS, ROWS, EMPTY } from '../games/four.js';

// 넷 칸 창 전부(69개)
const WINDOWS = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [];
    for (let k = 0; k < 4; k++) {
      const y = r + dr * k, x = c + dc * k;
      if (y < 0 || y >= ROWS || x < 0 || x >= COLS) break;
      cells.push([y, x]);
    }
    if (cells.length === 4) WINDOWS.push(cells);
  }
}

const open = g => { const out = []; for (let c = 0; c < COLS; c++) if (g[0][c] === EMPTY) out.push(c); return out; };
/** who가 c열에 넣으면 바로 이기나(판은 그대로 둔다) */
function winsAt(g, c, who) {
  const r = landRow(g, c);
  if (r < 0) return false;
  g[r][c] = who;
  const w = winCells(g, r, c).length > 0;
  g[r][c] = EMPTY;
  return w;
}
/** me 쪽에서 본 판세 */
function score(g, me) {
  const op = 1 - me;
  let s = 0;
  for (let r = 0; r < ROWS; r++) s += g[r][3] === me ? 3 : g[r][3] === op ? -3 : 0;
  for (const w of WINDOWS) {
    let m = 0, o = 0;
    for (const [y, x] of w) { const v = g[y][x]; if (v === me) m++; else if (v === op) o++; }
    if (m && o) continue;
    if (m === 3) s += 8; else if (m === 2) s += 2;
    if (o === 3) s -= 9; else if (o === 2) s -= 2;
  }
  return s;
}

export default {
  perfect: true,
  pick(v, cands, ctx) {
    if (!v || !v.myTurn || !v.open.length) return null;
    const me = ctx.seat, op = 1 - me, g = v.grid.map(row => row.slice());
    const drop = col => ({ type: 'drop', col });
    // 1) 바로 이기기
    const win = v.open.find(c => winsAt(g, c, me));
    if (win != null) return drop(win);
    // 2) 상대가 바로 이기는 열 막기(둘이면 하나라도)
    const block = v.open.filter(c => winsAt(g, c, op));
    if (block.length) return block.map(drop);
    // 3) 두 수 앞: 내 수를 둬 보고, 상대가 가장 아프게 받는 수 기준으로 점수
    const scored = [];
    for (const col of v.open) {
      const r = ctx.sim(drop(col));
      if (!r.ok) continue;
      if (r.result) { scored.push({ col, val: r.result.winner === me ? 1e4 : 0 }); continue; }   // 마지막 칸(비김)
      const g1 = r.view.grid, replies = open(g1);
      let val;
      if (replies.some(c => winsAt(g1, c, op))) val = -1000;   // 상대에게 이길 자리를 내줌(내 돌 위 칸 포함)
      else {
        val = Infinity;
        for (const oc of replies) {
          const rr = landRow(g1, oc);
          g1[rr][oc] = op;
          const mine = open(g1).filter(c => winsAt(g1, c, me)).length;   // 응수 뒤 내가 바로 이길 자리(양쪽 막기 불가면 이김)
          const leaf = mine ? 300 + 50 * mine : score(g1, me);
          g1[rr][oc] = EMPTY;
          if (leaf < val) val = leaf;
        }
        if (!replies.length) val = 0;
      }
      scored.push({ col, val: val + ctx.rnd() * 1.5 });
    }
    if (!scored.length) return null;
    scored.sort((a, b) => b.val - a.val);
    return scored.map(x => drop(x.col));
  },
};
