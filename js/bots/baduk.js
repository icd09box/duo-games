// 9줄 바둑 컴퓨터(보통): 숨긴 정보가 없어 perfect: true. sim(상태 복사 + 둘 곳 전부 다시 계산)은 81곳에 쓰기엔 무거워서
// view의 판(1 내 돌 · 2 상대 돌)과 둘 수 있는 곳(legal, 패 자리는 이미 빠짐)으로 한 수씩 직접 미리 둬 본다.
// 수마다 점수 = 잡기 + 단수 걸기·단수 살리기 − 자충(스스로 단수) − 내 눈 메우기 + 영향력으로 본 집 늘리기.
// 쓸 만한 수가 없거나, 상대가 통과했고 내가 앞서면 통과한다.
// 계가 단계: 판만 보고(누가 보든 같은 결론) 죽은 무리를 가려 표시를 맞추고 "이대로 계가". 상대가 내 표시를 계속 되돌리면 받아들인다.
const N = 9, NN = N * N;
const NBR = Array.from({ length: NN }, (_, p) => {
  const r = Math.floor(p / N), c = p % N, out = [];
  if (r > 0) out.push(p - N); if (r < N - 1) out.push(p + N); if (c > 0) out.push(p - 1); if (c < N - 1) out.push(p + 1);
  return out;
});
// 영향력: 거리 0~4 안의 점에 2^-d
const W = [1, 0.5, 0.25, 0.125, 0.0625];
const AROUND = Array.from({ length: NN }, (_, p) => {
  const r = Math.floor(p / N), c = p % N, out = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const d = Math.abs(i - r) + Math.abs(j - c); if (d <= 4) out.push(i * N + j, d); }
  return out;
});
const OWN = 0.3;   // 이보다 크면 그쪽 집으로 본다

/** p 돌이 속한 무리: { who, stones, libs } */
function group(b, p) {
  const who = b[p], stones = [p], seen = new Uint8Array(NN), libSeen = new Uint8Array(NN), libs = [];
  seen[p] = 1;
  for (let i = 0; i < stones.length; i++) for (const q of NBR[stones[i]]) {
    if (b[q] === 0) { if (!libSeen[q]) { libSeen[q] = 1; libs.push(q); } }
    else if (b[q] === who && !seen[q]) { seen[q] = 1; stones.push(q); }
  }
  return { who, stones, libs };
}

/** who가 p에 둔 판: { b, cap(잡은 돌들), g(둔 돌 무리) } · 자충수면 null (패는 안 따짐) */
function play(b0, p, who) {
  if (b0[p] !== 0) return null;
  const b = b0.slice(); b[p] = who;
  const op = 3 - who, cap = [];
  for (const q of NBR[p]) {
    if (b[q] !== op) continue;
    const g = group(b, q);
    if (!g.libs.length) for (const s of g.stones) { b[s] = 0; cap.push(s); }
  }
  const g = group(b, p);
  if (!cap.length && !g.libs.length) return null;
  return { b, cap, g };
}

function influence(b) {
  const inf = new Float64Array(NN);
  for (let p = 0; p < NN; p++) {
    if (!b[p]) continue;
    const sgn = b[p] === 1 ? 1 : -1, A = AROUND[p];
    for (let k = 0; k < A.length; k += 2) inf[A[k]] += sgn * W[A[k + 1]];
  }
  return inf;
}
const ownOf = (b, inf, p) => (b[p] === 1 ? 1 : b[p] === 2 ? -1 : inf[p] > OWN ? 1 : inf[p] < -OWN ? -1 : 0);

/** 판만 보고 죽은 돌 가리기(색에 상관없이 같은 규칙이라 두 컴퓨터가 같은 결론을 낸다). dead[p] = 1 */
export function judgeDead(b) {
  const dead = new Uint8Array(NN);
  for (let iter = 0; iter < 3; iter++) {
    // 빈 곳(죽은 돌 자리 포함) 영역: 크기와 닿는 산 돌 색
    const reg = new Int16Array(NN).fill(-1), regSize = [], regTouch = [];
    for (let p = 0; p < NN; p++) {
      if ((b[p] && !dead[p]) || reg[p] >= 0) continue;
      const id = regSize.length, list = [p];
      reg[p] = id; let touch = 0;
      for (let i = 0; i < list.length; i++) for (const q of NBR[list[i]]) {
        if (b[q] && !dead[q]) touch |= b[q];
        else if (reg[q] < 0) { reg[q] = id; list.push(q); }
      }
      regSize.push(list.length); regTouch.push(touch);
    }
    // 산 돌 무리
    const gid = new Int16Array(NN).fill(-1), groups = [];
    for (let p = 0; p < NN; p++) {
      if (!b[p] || dead[p] || gid[p] >= 0) continue;
      const id = groups.length, who = b[p], stones = [p], regs = new Set(), libs = new Set();
      gid[p] = id;
      for (let i = 0; i < stones.length; i++) for (const q of NBR[stones[i]]) {
        if (b[q] === who && !dead[q]) { if (gid[q] < 0) { gid[q] = id; stones.push(q); } }
        else if (!b[q] || dead[q]) { regs.add(reg[q]); if (!b[q]) libs.add(q); }
      }
      groups.push({ who, stones, regs, libs });
    }
    // 같은 색만 닿는 영역(눈·집)을 같이 쓰는 무리는 한 덩어리
    const parent = groups.map((_, i) => i);
    const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owners = new Map();
    groups.forEach((g, i) => { for (const r of g.regs) if (regTouch[r] === g.who) { if (owners.has(r)) parent[find(i)] = find(owners.get(r)); else owners.set(r, i); } });
    const blocks = new Map();
    groups.forEach((g, i) => {
      const k = find(i);
      if (!blocks.has(k)) blocks.set(k, { who: g.who, stones: [], eyes: new Set(), libs: new Set() });
      const bl = blocks.get(k);
      bl.stones.push(...g.stones);
      for (const r of g.regs) if (regTouch[r] === g.who) bl.eyes.add(r);
      for (const l of g.libs) bl.libs.add(l);
    });
    let changed = false;
    for (const bl of blocks.values()) {
      let space = 0;
      for (const r of bl.eyes) space += regSize[r];
      const alive = bl.eyes.size >= 2 || space >= 7;
      if (alive) continue;
      // 눈이 모자라고 숨 쉴 곳도 적은 작은 무리 = 죽음
      if (bl.libs.size <= 3 && bl.stones.length <= 12) { for (const s of bl.stones) dead[s] = 1; changed = true; }
    }
    if (!changed) break;
  }
  return dead;
}

/** 죽은 돌을 빼고 센 넓이 점수 [나, 상대] (덤 빼고) */
function areaPts(b, dead) {
  const x = b.map((v, p) => (dead[p] ? 0 : v)), pts = [0, 0, 0], seen = new Uint8Array(NN);
  for (let p = 0; p < NN; p++) {
    if (x[p]) { pts[x[p]]++; continue; }
    if (seen[p]) continue;
    const list = [p]; seen[p] = 1; let touch = 0;
    for (let i = 0; i < list.length; i++) for (const q of NBR[list[i]]) {
      if (x[q]) touch |= x[q];
      else if (!seen[q]) { seen[q] = 1; list.push(q); }
    }
    if (touch === 1 || touch === 2) pts[touch] += list.length;
  }
  return [pts[1], pts[2]];
}

function countStage(v, b, mem) {
  if (mem.countKey !== v.moves) { mem.countKey = v.moves; mem.toggles = 0; mem.fix = {}; }
  const want = judgeDead(b), now = new Uint8Array(NN);
  for (const [r, c] of v.dead) now[r * N + c] = 1;
  const seen = new Uint8Array(NN), hurtMe = [], honest = [];
  for (let p = 0; p < NN; p++) {
    if (!b[p] || seen[p] || want[p] === now[p]) continue;
    const g = group(b, p);
    for (const s of g.stones) seen[s] = 1;
    const key = Math.min(...g.stones);
    // 내 산 돌이 죽은 돌로 표시됐거나, 상대 죽은 돌이 안 표시됨 = 나에게 불리 → 꼭 고친다
    const bad = (b[p] === 1 && now[p] && !want[p]) || (b[p] === 2 && want[p] && !now[p]);
    if (bad) hurtMe.push({ p, key, mine: b[p] === 1 });
    else if (b[p] === 1 && want[p] && !now[p]) honest.push({ p, key });   // 내 죽은 돌도 정직하게 표시
    // 상대가 제 돌을 죽은 돌로 표시한 건(내게 유리) 그대로 둔다
  }
  const ok = x => (mem.fix[x.key] || 0) < (x.mine ? 20 : 3) && mem.toggles < 120;
  const fix = hurtMe.find(ok) || honest.find(ok);
  if (fix) {
    mem.fix[fix.key] = (mem.fix[fix.key] || 0) + 1; mem.toggles++;
    return { type: 'dead', r: Math.floor(fix.p / N), c: fix.p % N };
  }
  return { type: 'score' };
}

export default {
  perfect: true,
  pick(v, cands, { rnd, mem }) {
    if (!v || v.over || !v.myTurn) return null;
    const b = Int8Array.from(v.board.flat());
    if (v.stage === 'count') return countStage(v, b, mem);
    if (v.stage !== 'play') return null;
    const legal = v.legal.map(([r, c]) => r * N + c);
    const pass = { type: 'pass' };
    if (!legal.length) return pass;

    const inf = influence(b);
    const stones = b.reduce((n, x) => n + (x ? 1 : 0), 0);
    // 단수에 걸린 내 무리(살릴 거리)
    const ataried = new Set();
    for (let p = 0; p < NN; p++) if (b[p] === 1) { const g = group(b, p); if (g.libs.length === 1) ataried.add(g.stones[0]); }
    const myAtari = new Map();   // 대표 돌 → 무리
    for (const s of ataried) myAtari.set(s, group(b, s));

    const scored = [];
    for (const p of legal) {
      const t = play(b, p, 1);
      if (!t) continue;
      const { b: nb, cap, g } = t;
      const r = Math.floor(p / N), c = p % N;
      let s = 0;
      // 잡기
      s += cap.length * 3 + (cap.length ? 2 : 0);
      // 스스로 단수(잡으면서 생긴 패 모양 한 점은 조금만)
      if (g.libs.length === 1) s -= cap.length ? 4 * (g.stones.length - 1) : 10 * g.stones.length + 4;
      else if (g.libs.length === 2 && g.stones.length >= 3 && !cap.length) s -= 1;
      // 단수 살리기: 이 수로 내 단수 무리가 활로 2개 이상이 되면
      for (const [, ag] of myAtari) if (ag.stones.some(x => g.stones.includes(x))) s += g.libs.length >= 3 ? ag.stones.length * 3 + 2 : g.libs.length === 2 ? ag.stones.length * 1.5 : 0;
      // 이 수로 단수가 된 상대 무리(도망갈 수 없으면 더 크게)
      const seenOpp = new Set();
      for (const q of NBR[p]) {
        if (nb[q] !== 2 || seenOpp.has(q)) continue;
        const og = group(nb, q);
        og.stones.forEach(x => seenOpp.add(x));
        if (og.libs.length === 1) {
          const run = play(nb, og.libs[0], 2);
          const escapes = run && run.g.libs.length >= 3;
          s += escapes ? 1 + og.stones.length * 0.5 : 2 + og.stones.length * 2;
        } else if (og.libs.length === 2) s += 0.3;
      }
      // 내 눈 메우기 금지(사방이 내 돌이고 살릴 무리도 없음)
      const allMine = NBR[p].every(q => b[q] === 1);
      if (allMine && !NBR[p].some(q => [...myAtari.values()].some(ag => ag.stones.includes(q)))) s -= 40;
      // 잇기·끊기
      const myGroups = new Set(), oppGroups = new Set();
      for (const q of NBR[p]) { if (b[q] === 1) myGroups.add(group(b, q).stones[0]); else if (b[q] === 2) oppGroups.add(group(b, q).stones[0]); }
      if (myGroups.size >= 2) s += 0.8 * (myGroups.size - 1);
      if (oppGroups.size >= 2 && g.libs.length >= 2) s += 0.6;
      // 영향력으로 본 집 변화(둔 돌 주변 + 잡은 돌 주변만 다시 본다)
      const delta = new Map();
      const add = (q, w) => delta.set(q, (delta.get(q) || 0) + w);
      for (let k = 0, A = AROUND[p]; k < A.length; k += 2) add(A[k], W[A[k + 1]]);
      for (const x of cap) for (let k = 0, A = AROUND[x]; k < A.length; k += 2) add(A[k], W[A[k + 1]]);
      let terr = 0;
      for (const [q, w] of delta) {
        const before = ownOf(b, inf, q);
        const after = nb[q] === 1 ? 1 : nb[q] === 2 ? -1 : (inf[q] + w > OWN ? 1 : inf[q] + w < -OWN ? -1 : 0);
        terr += after - before;
      }
      // 상대 세력 한복판에 들어가는 수는 살기 어렵다: 잡는 수가 아니면 집 계산을 깎고 벌점
      if (!cap.length && inf[p] < -0.6) terr = terr * 0.15 - 2;
      // 내 집 안(내 세력이 강한 곳)에 두는 수는 늘어나는 게 없다
      if (!cap.length && inf[p] > 0.9) terr = Math.min(terr, 0.2);
      s += terr * 0.9;
      // 초반: 1·2선은 손해, 3·4선은 좋다
      if (stones < 12) { const line = Math.min(r, c, N - 1 - r, N - 1 - c); s += line === 0 ? -3 : line === 1 ? -1 : 0.5; }
      s += rnd() * 0.3;
      scored.push({ p, s, nb, eye: allMine });
    }
    if (!scored.length) return pass;
    scored.sort((x, y) => y.s - x.s);
    // 중반 이후: 계가 어림(죽은 돌 가린 넓이)이 얼마나 바뀌는지도 본다(앞선 후보 + 약한 무리의 활로만)
    let diff0 = null;
    if (stones >= 20) {
      const est = x => { const [me, op] = areaPts(x, judgeDead(x)); return me - op; };
      diff0 = est(b);
      const weakLibs = new Set();
      const seenG = new Uint8Array(NN);
      for (let p = 0; p < NN; p++) {
        if (!b[p] || seenG[p]) continue;
        const g = group(b, p);
        for (const x of g.stones) seenG[x] = 1;
        if (g.libs.length <= 3) for (const l of g.libs) weakLibs.add(l);
      }
      const look = scored.filter((x, i) => !x.eye && (i < 12 || weakLibs.has(x.p)));
      for (const x of look) x.s += (est(x.nb) - diff0) * 0.8;
      scored.sort((x, y) => y.s - x.s);
    }
    const best = scored[0].s;
    const moves = scored.slice(0, 6).map(x => ({ type: 'place', r: Math.floor(x.p / N), c: x.p % N }));
    // 통과: 쓸 만한 수가 없을 때, 또는 상대가 통과했고 계가하면 내가 이길 때(큰 수가 아니면)
    if (best < 0.6) return [pass, ...moves];
    if (v.passes === 1 && best < 3) {
      const d = diff0 ?? (() => { const [me, op] = areaPts(b, judgeDead(b)); return me - op; })();
      const komi = v.myColor === 'white' ? v.komi : -v.komi;
      if (d + komi > 0) return [pass, ...moves];
    }
    return moves;
  },
};
