// 큰 틱택토 컴퓨터(보통): 숨긴 정보가 없어 perfect: true. view(칸·작은 판 상태·둘 수 있는 판)로 판을 복사해
// 알파베타로 몇 수 앞을 본다(노드 수 한도 안에서 깊이를 늘려 감 — 얕게, 빠르게). sim과 같은 규칙의 가벼운 복사본.
// 평가 = 차지한 작은 판(가운데·모서리 판이 더 비쌈) + 작은 판 안의 두 개 잇기 + 큰 판 줄에서 차지한 판 수.
// 상대를 '바로 작은 판을 따낼 수 있는 판'이나 '아무 데나 둘 수 있는 끝난 판'으로 보내면 내다보기에서 점수가 깎인다.
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const BW = [1.2, 1, 1.2, 1, 1.5, 1, 1.2, 1, 1.2];   // 큰 판에서 그 작은 판 자리의 무게
const OPEN = 0, FULL = 3, WIN = 100000, NODE_MAX = 4000, DEPTH_MAX = 6;

function status(c, b) {
  const o = b * 9;
  for (const [x, y, z] of LINES) { const p = c[o + x]; if (p && p === c[o + y] && p === c[o + z]) return p; }
  for (let i = 0; i < 9; i++) if (!c[o + i]) return OPEN;
  return FULL;
}
const bigLine = (sm, P) => LINES.some(([x, y, z]) => sm[x] === P && sm[y] === P && sm[z] === P);

function movesOf(c, sm, next) {
  const out = [];
  if (next >= 0 && sm[next] === OPEN) { for (let i = 0; i < 9; i++) if (!c[next * 9 + i]) out.push(next * 9 + i); return out; }
  for (let b = 0; b < 9; b++) if (sm[b] === OPEN) for (let i = 0; i < 9; i++) if (!c[b * 9 + i]) out.push(b * 9 + i);
  return out;
}

/** P(1 | 2) 쪽에서 본 점수 */
function evaluate(c, sm, P, next) {
  const Q = 3 - P;
  let s = 0;
  for (let b = 0; b < 9; b++) {
    if (sm[b] === P) { s += 12 * BW[b]; continue; }
    if (sm[b] === Q) { s -= 12 * BW[b]; continue; }
    if (sm[b] === FULL) continue;
    const o = b * 9;
    let local = 0;
    for (const l of LINES) {
      let np = 0, nq = 0;
      for (const k of l) { const x = c[o + k]; if (x === P) np++; else if (x === Q) nq++; }
      if (!nq) local += np === 2 ? 2 : np === 1 ? 0.3 : 0;
      if (!np) local -= nq === 2 ? 2 : nq === 1 ? 0.3 : 0;
    }
    s += Math.max(-6, Math.min(6, local)) * BW[b];
  }
  for (const l of LINES) {
    let np = 0, nq = 0, dead = false;
    for (const k of l) { if (sm[k] === P) np++; else if (sm[k] === Q) nq++; else if (sm[k] === FULL) dead = true; }
    if (dead) continue;
    if (!nq) s += [0, 3, 14, 0][np];
    if (!np) s -= [0, 3, 14, 0][nq];
  }
  // 차례인 쪽(P)이 아무 판에나 둘 수 있으면 유리
  if (next < 0 || sm[next] !== OPEN) s += 4;
  return s;
}

function search(c, sm, P, next, depth, alpha, beta, ctr) {
  ctr.n++;
  const list = movesOf(c, sm, next);
  if (!list.length) return 0;   // 비김
  if (depth === 0 || ctr.n > NODE_MAX) return evaluate(c, sm, P, next);
  let best = -Infinity;
  for (const m of list) {
    const b = Math.floor(m / 9), i = m % 9;
    c[m] = P;
    const old = sm[b];
    sm[b] = status(c, b);
    let v;
    if (sm[b] === P && bigLine(sm, P)) v = WIN + depth;
    else v = -search(c, sm, 3 - P, i, depth - 1, -beta, -alpha, ctr);
    sm[b] = old; c[m] = 0;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export default {
  perfect: true,
  pick(v, cands, { rnd }) {
    if (!v || v.over || !v.myTurn || !v.allowed.length) return null;
    const c = new Int8Array(81), sm = new Int8Array(9);
    for (let b = 0; b < 9; b++) {
      for (let i = 0; i < 9; i++) c[b * 9 + i] = v.cells[b][i] === 'me' ? 1 : v.cells[b][i] === 'opp' ? 2 : 0;
      sm[b] = { open: OPEN, full: FULL, me: 1, opp: 2 }[v.boards[b]];
    }
    const next = v.free ? -1 : v.allowed[0];
    const root = movesOf(c, sm, next);
    if (!root.length) return null;
    // 첫 수(빈 판)는 가운데 판의 가운데·모서리 중 하나
    if (!v.ply) return { type: 'place', b: 4, i: [4, 0, 8, 2, 6][Math.floor(rnd() * 5)] };
    let scores = root.map(() => 0);
    // 깊이를 늘려 가며(노드 한도 안에서 끝난 깊이만 믿는다)
    for (let d = 1; d <= DEPTH_MAX; d++) {
      const ctr = { n: 0 }, got = [];
      for (const m of root) {
        const b = Math.floor(m / 9), i = m % 9;
        c[m] = 1; const old = sm[b]; sm[b] = status(c, b);
        got.push(sm[b] === 1 && bigLine(sm, 1) ? WIN + d : -search(c, sm, 2, i, d - 1, -Infinity, Infinity, ctr));
        sm[b] = old; c[m] = 0;
      }
      if (ctr.n > NODE_MAX && d > 1) break;
      scores = got;
      if (ctr.n * Math.min(root.length, 9) > NODE_MAX) break;   // 다음 깊이는 한도를 넘을 게 뻔함
    }
    const scored = root.map((m, k) => ({ m, s: scores[k] + rnd() * 1.5 }));
    scored.sort((x, y) => y.s - x.s);
    return scored.map(x => ({ type: 'place', b: Math.floor(x.m / 9), i: x.m % 9 }));
  },
};
