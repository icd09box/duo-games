// 체커 컴퓨터(보통): 숨긴 정보가 없어 perfect: true. view의 판(1 내 말 · 2 내 왕 · -1/-2 상대)을 그대로 복사해
// 한 차례(연속 잡기까지 다 묶은 수) 단위로 4수 앞까지 얕게 내다본다(알파베타). sim보다 가벼운 같은 규칙의 복사본.
// 평가 = 말 수(왕은 더 비쌈) + 앞으로 나간 정도 + 맨 뒷줄 지키기 + 앞섰을 때 왕이 상대 말에 다가가기.
// 잡기(꼭 잡아야 함·이어 잡기)와 왕 만들기는 수 만들기에 그대로 들어 있어 자연히 고른다.
const SZ = 8, DEPTH = 4, NODE_CAP = 15000;   // 왕이 많아 갈래가 많으면 한도에서 멈추고 평가로 끝낸다
const MAN = 100, KING = 170;

/** side(+1 나 · -1 상대)가 그 차례에 둘 수 있는 모든 '한 차례' [{ steps: [[from, to], ...], b }] */
function turns(b, side, fwdMe, chain = null) {
  const fwd = side === 1 ? fwdMe : -fwdMe, far = fwd === -1 ? 0 : SZ - 1;
  const jumps = [];
  const jumpFrom = (bb, r, c, steps) => {
    const v = bb[r * SZ + c], king = Math.abs(v) === 2;
    let any = false;
    for (const dr of king ? [-1, 1] : [fwd]) for (const dc of [-1, 1]) {
      const r1 = r + dr, c1 = c + dc, r2 = r1 + dr, c2 = c1 + dc;
      if (r2 < 0 || r2 >= SZ || c2 < 0 || c2 >= SZ) continue;
      const mid = bb[r1 * SZ + c1];
      if (!mid || Math.sign(mid) === side || bb[r2 * SZ + c2]) continue;
      any = true;
      const nb = bb.slice();
      nb[r * SZ + c] = 0; nb[r1 * SZ + c1] = 0;
      const crown = !king && r2 === far;
      nb[r2 * SZ + c2] = crown ? 2 * side : v;
      const st = [...steps, [[r, c], [r2, c2]]];
      if (crown || !jumpFrom(nb, r2, c2, st)) jumps.push({ steps: st, b: nb });
    }
    return any;
  };
  if (chain) { jumpFrom(b, chain[0], chain[1], []); return jumps; }
  for (let r = 0; r < SZ; r++) for (let c = 0; c < SZ; c++) if (Math.sign(b[r * SZ + c]) === side) jumpFrom(b, r, c, []);
  if (jumps.length) return jumps;
  const slides = [];
  for (let r = 0; r < SZ; r++) for (let c = 0; c < SZ; c++) {
    const v = b[r * SZ + c];
    if (Math.sign(v) !== side) continue;
    const king = Math.abs(v) === 2;
    for (const dr of king ? [-1, 1] : [fwd]) for (const dc of [-1, 1]) {
      const r1 = r + dr, c1 = c + dc;
      if (r1 < 0 || r1 >= SZ || c1 < 0 || c1 >= SZ || b[r1 * SZ + c1]) continue;
      const nb = b.slice();
      nb[r * SZ + c] = 0;
      nb[r1 * SZ + c1] = !king && r1 === far ? 2 * side : v;
      slides.push({ steps: [[[r, c], [r1, c1]]], b: nb });
    }
  }
  return slides;
}

/** side 쪽에서 본 판 점수 */
function evaluate(b, side, fwdMe) {
  let score = 0, mat = [0, 0];
  const kings = [], foes = [];
  for (let r = 0; r < SZ; r++) for (let c = 0; c < SZ; c++) {
    const v = b[r * SZ + c];
    if (!v) continue;
    const s = Math.sign(v), fwd = s === 1 ? fwdMe : -fwdMe;
    const home = fwd === -1 ? SZ - 1 : 0;
    let x = Math.abs(v) === 2 ? KING : MAN;
    if (Math.abs(v) === 1) {
      x += (fwd === -1 ? SZ - 1 - r : r) * 4;   // 앞으로 나간 줄 수
      if (r === home) x += 6;                    // 뒷줄 지키기(상대 왕 만들기 막기)
    }
    if (c >= 2 && c <= 5 && r >= 2 && r <= 5) x += 3;
    score += s * x;
    mat[s === 1 ? 0 : 1] += Math.abs(v) === 2 ? KING : MAN;
    (s === side ? kings : foes).push([r, c, Math.abs(v) === 2]);
  }
  // 앞서 있으면 내 왕이 상대 말 쪽으로 다가가 끝내기(80수 무승부 피하기)
  const ahead = side === 1 ? mat[0] - mat[1] : mat[1] - mat[0];
  let chase = 0;
  if (ahead >= MAN && foes.length) for (const [r, c, k] of kings) {
    if (!k) continue;
    let d = 99;
    for (const [fr, fc] of foes) d = Math.min(d, Math.max(Math.abs(fr - r), Math.abs(fc - c)));
    chase -= d * 3;
  }
  return side * score + chase;
}

function negamax(b, side, fwdMe, depth, alpha, beta, ctr) {
  ctr.n++;
  const list = turns(b, side, fwdMe);
  if (!list.length) return -100000 - depth;   // 둘 수 없으면 진다
  if (depth === 0 || ctr.n > NODE_CAP) return evaluate(b, side, fwdMe);
  let best = -Infinity;
  for (const t of list) {
    const v = -negamax(t.b, -side, fwdMe, depth - 1, -beta, -alpha, ctr);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export default {
  perfect: true,
  pick(v, cands, { rnd }) {
    if (!v || v.over || !v.myTurn || !v.moves.length) return null;
    const fwdMe = v.flip ? 1 : -1;   // 자리1(판을 돌려 보는 쪽)은 아래로 간다
    const b = Int8Array.from(v.board.flat());
    const list = turns(b, 1, fwdMe, v.chain);
    if (!list.length) return null;
    const ctr = { n: 0 };
    const scored = list.map(t => ({ t, s: -negamax(t.b, -1, fwdMe, DEPTH - 1, -Infinity, Infinity, ctr) + rnd() * 8 }));
    scored.sort((x, y) => y.s - x.s);
    const out = [], seen = new Set();
    for (const { t } of scored) {
      const [from, to] = t.steps[0], k = `${from}|${to}`;
      if (!seen.has(k)) { seen.add(k); out.push({ type: 'move', from, to }); }
    }
    return out;
  },
};
