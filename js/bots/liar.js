// 거꾸로 대답 컴퓨터(보통): 상대 번호 후보 5040가지에 무게를 매겨 받은 대답과 맞는 것만 남긴다.
// 대답은 거짓말이 원칙이고 참말은 2번까지라서, 후보마다 "이 번호면 그 대답들 중 참말이 몇 번이었나"를 센다(3번 이상이면 탈락).
// 참말은 아직 기회가 있을 때 반반쯤 섞인다고 보고 무게를 준다(대답 하나하나는 흐리지만 참말 두 번을 다 쓴 뒤의 대답은 확실해진다). 질문은 대답 뒤 남는 불확실성(엔트로피)이 가장 작은 것.
// 질문을 다 쓰면 가장 그럴듯한 번호부터 맞힌다(아주 확실하거나 상대가 내 번호에 다가왔으면 먼저). 내가 대답할 땐 상대 쪽 계산을 흉내 내서, 참말이 상대를 크게 헷갈리게 할 때 참말을 쓴다.
// 상대 번호는 모른다(perfect: false): 화면 데이터의 질문·대답 기록만 쓴다.
import { LEN, TRUTHS } from '../games/liar.js';

const PT = 0.5;   // 참말 기회가 남았을 때 참말을 섞을 확률(가정). 시험해 보니 0.33~0.5 중 0.5가 가장 잘 맞힘
let CODES = null;
function codes() {
  if (CODES) return CODES;
  const out = [];
  for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) for (let c = 0; c < 10; c++) for (let d = 0; d < 10; d++) {
    const x = [a, b, c, d];
    if (new Set(x).size === LEN) out.push(x);
  }
  return (CODES = out);
}
/** 번호 → codes() 안의 자리(없으면 −1) */
const indexOf = code => (Array.isArray(code) ? codes().findIndex(c => c.every((d, i) => d === code[i])) : -1);
let QS = null;
function questions() {
  if (QS) return QS;
  const out = [];
  for (let x = 0; x <= 9; x++) out.push({ q: 'has', i: null, x });
  for (let i = 0; i < LEN; i++) for (let x = 0; x <= 8; x++) out.push({ q: 'gt', i, x });
  for (let i = 0; i < LEN; i++) for (let x = 0; x <= 9; x++) out.push({ q: 'eq', i, x });
  return (QS = out);
}

/** 대답 기록(log: { q, i, x, yes })으로 후보마다 무게·쓴 참말 수. missed = 틀린 맞히기 번호들 */
function weigh(log, missed = []) {
  const all = codes(), w = new Float64Array(all.length), used = new Uint8Array(all.length);
  const rows = log.map(e => ({ t: table()[qIndex(e)], yes: e.yes ? 1 : 0 }));
  for (let k = 0; k < all.length; k++) {
    let x = 1, u = 0;
    for (const r of rows) {
      const honest = r.t[k] === r.yes;
      if (u < TRUTHS) { x *= honest ? PT : 1 - PT; if (honest) u++; }
      else if (honest) { x = 0; break; }
    }
    w[k] = x; used[k] = u;
  }
  for (const c of missed) { const k = indexOf(c); if (k >= 0) w[k] = 0; }
  return { w, used };
}

/** 질문 → 표의 줄 번호(questions() 순서와 같음) */
const qIndex = e => (e.q === 'has' ? e.x : e.q === 'gt' ? 10 + e.i * 9 + e.x : 46 + e.i * 10 + e.x);
let TT = null;   // 질문마다 5040개 번호의 참 대답(1 = 예)
function table() {
  if (TT) return TT;
  const all = codes();
  TT = questions().map(() => new Uint8Array(all.length));
  for (let k = 0; k < all.length; k++) {
    const c = all[k];
    for (const d of c) TT[d][k] = 1;                                                     // has
    for (let i = 0; i < LEN; i++) {
      for (let x = 0; x < c[i] && x <= 8; x++) TT[10 + i * 9 + x][k] = 1;               // gt: c[i] > x
      TT[46 + i * 10 + c[i]][k] = 1;                                                     // eq
    }
  }
  return TT;
}
const LPT = Math.log(PT), L1PT = Math.log(1 - PT);
/** 질문 qi의 점수: 대답 뒤 남는 불확실성(엔트로피)이 작을수록 큼. live = 무게가 있는 번호, lw = log 무게 */
function focus(qi, live, w, lw, used) {
  const t = table()[qi];
  let uY = 0, eY = 0, uN = 0, eN = 0;
  for (const k of live) {
    const free = used[k] < TRUTHS;
    // 이 번호가 맞다면 "예"가 나올 확률: 참이 예면 참말 확률, 아니면 거짓말 확률(참말 기회가 없으면 0·1)
    const yes = t[k] ? (free ? PT : 0) : (free ? 1 - PT : 1);
    const ly = t[k] ? (free ? LPT : 0) : (free ? L1PT : 0), ln = t[k] ? (free ? L1PT : 0) : (free ? LPT : 0);
    const y = w[k] * yes, n = w[k] - y;
    if (y > 0) { uY += y; eY += y * (lw[k] + ly); }
    if (n > 0) { uN += n; eN += n * (lw[k] + ln); }
  }
  return (uY ? eY - uY * Math.log(uY) : 0) + (uN ? eN - uN * Math.log(uN) : 0);
}

const answered = list => list.filter(e => e.kind === 'ask' && typeof e.yes === 'boolean');
const randomCode = rnd => { const d = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; for (let i = 9; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d.slice(0, LEN); };

/** 상대가 지금까지 받은 대답으로 내 번호를 얼마나 그럴듯하게 보는지(상대 쪽 계산 흉내). extra = 이번에 할 대답 */
function oppSees(v, extra) {
  const log = answered(v.theirs).map(e => ({ q: e.q, i: e.i, x: e.x, yes: e.yes }));
  if (extra) log.push(extra);
  const missed = v.theirs.filter(e => e.kind === 'guess' && !e.hit).map(e => e.code);
  const { w } = weigh(log, missed);
  let W = 0; for (const x of w) W += x;
  const me = indexOf(v.myCode);
  return W && me >= 0 ? w[me] / W : 0;
}

export default {
  perfect: false,
  cands: false,   // 수를 스스로 만들므로 화면 따라가기(후보 목록)를 건너뛴다
  pick(v, cands, { rnd }) {
    if (!v || v.over || !v.myTurn) return null;
    if (v.stage === 'set') return { type: 'set', code: randomCode(rnd) };

    if (v.stage === 'answer' && v.pending && typeof v.pending.truth === 'boolean') {
      const p = v.pending, lie = { type: 'answer', yes: !p.truth };
      if (v.myTruths <= 0) return lie;
      const q = { q: p.q, i: p.i, x: p.x };
      const ifLie = oppSees(v, { ...q, yes: !p.truth }), ifTrue = oppSees(v, { ...q, yes: p.truth });
      // 참말이 상대 쪽에서 내 번호를 크게 덜 그럴듯하게 만들면(절반 이하) 대개 참말, 아니면 아주 가끔만
      const useTruth = ifTrue < ifLie * 0.5 ? rnd() < 0.75 : rnd() < 0.06;
      return useTruth ? [{ type: 'answer', yes: p.truth }, lie] : lie;
    }

    if (v.stage !== 'ask') return null;
    const log = answered(v.mine).map(e => ({ q: e.q, i: e.i, x: e.x, yes: e.yes }));
    const missed = v.mine.filter(e => e.kind === 'guess' && !e.hit).map(e => e.code);
    const { w, used } = weigh(log, missed);
    const live = [];
    let W = 0, top = -1, ties = 0;
    for (let k = 0; k < w.length; k++) {
      if (!(w[k] > 0)) continue;
      live.push(k); W += w[k];
      if (top < 0 || w[k] > w[top] * (1 + 1e-9)) { top = k; ties = 1; }
      else if (w[k] >= w[top] * (1 - 1e-9) && rnd() < 1 / ++ties) top = k;   // 같은 무게끼리는 고르게
    }
    const guess = top >= 0 && v.myGuesses > 0 ? { type: 'guess', code: codes()[top].slice() } : null;
    if (v.myAsks <= 0) return guess;
    if (guess) {
      // 질문과 맞히기는 따로 세므로 질문을 다 쓰고 맞히는 게 기본. 아주 확실하거나 상대가 내 번호에 다가왔으면 먼저 맞힌다
      const pTop = w[top] / W;
      const bar = v.myGuesses >= 2 ? 0.6 : 0.75;
      const threat = answered(v.theirs).length >= 4 && oppSees(v) > 0.3;
      if (pTop >= bar || (threat && pTop >= 0.3)) return [guess];
    }
    const lw = new Float64Array(w.length);
    for (const k of live) lw[k] = Math.log(w[k]);
    let best = null, bestS = -Infinity;
    questions().forEach((q, qi) => {
      const s = focus(qi, live, w, lw, used) + rnd() * W * 0.01;
      if (s > bestS) { bestS = s; best = q; }
    });
    const ask = best && (best.q === 'has' ? { type: 'ask', q: 'has', x: best.x } : { type: 'ask', q: best.q, i: best.i, x: best.x });
    return ask ? [ask, ...(guess ? [guess] : [])] : guess;
  },
};
