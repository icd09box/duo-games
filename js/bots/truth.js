// 카드 순서 맞히기 컴퓨터(보통): 받은 대답과 맞는 배치(720가지 중)만 남기고, 토큰 하나당 정보가 가장 많은 질문을 고른다.
// 남은 후보가 적으면 맞히기(맞으면 바로 이기고, 틀려도 맞은 자리 수로 후보가 준다). 맞히기용 토큰 2개는 늘 남겨 둔다.
// 상대 배치는 모른다(perfect: false): 화면 데이터의 내 질문·대답만 쓴다.
import { N, answerOf, hitsOf } from '../games/truth.js';

let ALL = null;
function perms() {
  if (ALL) return ALL;
  const out = [], cur = [], used = Array(N + 1).fill(false);
  const go = () => {
    if (cur.length === N) { out.push(cur.slice()); return; }
    for (let x = 1; x <= N; x++) if (!used[x]) { used[x] = true; cur.push(x); go(); cur.pop(); used[x] = false; }
  };
  go();
  return (ALL = out);
}
let QS = null;
function questions() {
  if (QS) return QS;
  const out = [];
  for (let i = 0; i < N; i++) out.push({ q: 'at', i });
  for (let a = 1; a <= N; a++) for (let b = a + 1; b <= N; b++) out.push({ q: 'left', a, b });
  for (let i = 0; i < N; i++) for (let j = i + 1; j <= Math.min(N - 1, i + 3); j++) out.push({ q: 'sum', i, j });
  return (QS = out);
}

/** 지금까지 내 질문·맞히기 결과와 맞는 배치들 */
function fits(v) {
  return perms().filter(p => v.mine.every(e => (e.kind === 'guess' ? hitsOf(e.order, p) === e.hits : answerOf(p, e) === e.ans)));
}

/** 후보를 대답으로 나눴을 때 기대 정보량(비트) */
function gain(cands, f) {
  const groups = new Map();
  for (const p of cands) { const k = f(p); groups.set(k, (groups.get(k) || 0) + 1); }
  const n = cands.length;
  let after = 0;
  for (const c of groups.values()) after += (c / n) * Math.log2(c);
  return Math.log2(n) - after;
}

const randomOrder = rnd => { const a = [1, 2, 3, 4, 5, 6]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export default {
  perfect: false,
  cands: false,   // 수를 스스로 만들므로 화면 따라가기(후보 목록)를 건너뛴다
  pick(v, cands, { rnd }) {
    if (!v || v.over || !v.myTurn) return null;
    if (v.stage === 'arrange') return { type: 'arrange', order: randomOrder(rnd) };
    if (v.stage !== 'play') return null;
    const T = v.myTokens, cost = v.cost;
    const C = fits(v);
    if (!C.length) return null;
    const guessOf = p => ({ type: 'guess', order: p.slice() });
    const sample = list => list[Math.floor(rnd() * list.length)];
    if (C.length === 1 && T >= cost.guess) return guessOf(C[0]);

    // 질문 후보: 토큰을 내고도 맞히기 몫(2개)이 남는 것만
    const opts = [];
    for (const q of questions()) {
      const c = cost[q.q];
      if (T - c < cost.guess) continue;
      const g = gain(C, p => answerOf(p, q));
      if (g > 1e-9) opts.push({ a: { type: 'ask', ...q }, score: (g / c) * (1 + rnd() * 0.08) });
    }
    // 맞히기 후보: 후보 중 몇 개(많으면 표본). 맞을 확률만큼 덤을 준다(바로 이기니까)
    if (T >= cost.guess) {
      const pool = C.length <= 40 ? C : Array.from({ length: 24 }, () => sample(C));
      for (const p of pool) {
        const g = gain(C, x => hitsOf(p, x));
        opts.push({ a: guessOf(p), score: ((g + 4 / C.length) / cost.guess) * (1 + rnd() * 0.08) });
      }
    }
    // 후보가 맞히기 기회 수 이하로 줄었으면 바로 맞힌다
    if (C.length <= Math.floor(T / cost.guess) && C.length <= 3) return guessOf(sample(C));
    if (!opts.length) {
      if (T >= cost.guess) return guessOf(sample(C));
      // 맞히기 몫도 안 남았으면(토큰 1개) 낼 수 있는 질문 중 정보가 가장 많은 것으로 차례만 넘긴다
      const left = questions().filter(q => cost[q.q] <= T).map(q => ({ q, g: gain(C, p => answerOf(p, q)) })).sort((x, y) => y.g - x.g);
      return left.length ? { type: 'ask', ...left[0].q } : null;
    }
    opts.sort((x, y) => y.score - x.score);
    return opts.slice(0, 4).map(o => o.a);
  },
};
