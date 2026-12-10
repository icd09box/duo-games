// 거짓말 주사위 컴퓨터(보통): 내 주사위와 상대 주사위 수로 "그 부름이 맞을 확률"을 계산해서 부르기·"거짓말!"을 정한다.
// 상대 주사위는 모른다(perfect: false). 상대가 이번 판에 부른 눈은 조금 가지고 있을 것으로 본다(반만 믿음).
import { countFace } from '../games/liardice.js';

const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
/** X ~ 이항(n, p)일 때 P(X ≥ k) */
function tail(n, p, k) {
  if (k <= 0) return 1;
  if (k > n) return 0;
  let s = 0;
  for (let i = k; i <= n; i++) s += binom(n, i) * p ** i * (1 - p) ** (n - i);
  return s;
}

/** 부름 b가 맞을(실제 개수 ≥ b.n) 확률. 상대가 이번 판에 부른 눈이면 1개쯤 있다고 반만 믿는다 */
function chance(v, b) {
  const mine = countFace(v.myDice, b.face), k = v.oppCount, p = b.face === 1 ? 1 / 6 : 1 / 3;
  const need = b.n - mine;
  const said = v.bids.some(x => !x.mine && (x.face === b.face || (x.face === 1 && b.face !== 1)));
  const plain = tail(k, p, need);
  if (!said || k === 0) return plain;
  return 0.5 * plain + 0.5 * tail(k - 1, p, need - 1);
}

/** 할 수 있는 부름들(눈마다 최소 개수와 하나 더) */
function raises(v) {
  const out = [];
  for (let f = 1; f <= 6; f++) {
    const m = v.minFor[f - 1];
    if (m == null) continue;
    for (let n = m; n <= Math.min(v.total, m + 1); n++) out.push({ n, face: f });
  }
  return out;
}

export default {
  perfect: false,
  cands: false,   // 수를 스스로 만들므로 화면 따라가기(후보 목록)를 건너뛴다
  pick(v, cands, { rnd }) {
    if (!v || !v.myTurn || v.over) return null;
    const opts = raises(v).map(b => ({ b, p: chance(v, b) + (rnd() - 0.5) * 0.06 }));
    // 같은 확률이면 낮은 부름(개수 적은 쪽)을 먼저: 다음 차례에 부담이 덜하다
    opts.sort((x, y) => y.p - x.p || x.b.n - y.b.n);
    const bidAct = b => ({ type: 'bid', n: b.n, face: b.face });

    if (!v.bid) {
      // 첫 부름: 내 주사위에 많은 눈으로, 맞을 확률이 넉넉한(≥ 0.7) 가장 높은 개수. 가끔(15%) 덜 가진 눈으로 떠보기
      const faces = [2, 3, 4, 5, 6].map(f => ({ f, have: countFace(v.myDice, f) + rnd() * 0.9 })).sort((x, y) => y.have - x.have);
      const f = rnd() < 0.15 ? faces[1 + Math.floor(rnd() * 2)].f : faces[0].f;
      let n = 1;
      while (n < v.total && chance(v, { n: n + 1, face: f }) >= 0.7) n++;
      return [bidAct({ n, face: f }), ...opts.slice(0, 3).map(o => bidAct(o.b))];
    }

    const doubt = 1 - chance(v, v.bid);   // "거짓말!"이 맞을 확률
    const best = opts[0];
    if (!best) return { type: 'liar' };
    // 올린 부름이 버틸 확률보다 "거짓말!"이 맞을 확률이 확실히 높으면 외친다(경계는 조금 흔들어 매번 같지 않게)
    const edge = 0.04 + (rnd() - 0.5) * 0.08;
    if (doubt > best.p + edge) return [{ type: 'liar' }, bidAct(best.b)];
    // 올리기: 대개 가장 안전한 부름, 가끔(12%) 두세 번째로 섞기
    const i = rnd() < 0.12 && opts.length > 1 ? 1 + Math.floor(rnd() * Math.min(2, opts.length - 1)) : 0;
    const chosen = opts[i].p >= 0.25 ? opts[i] : best;
    return [bidAct(chosen.b), ...(doubt > 0.5 ? [{ type: 'liar' }] : []), bidAct(best.b)];
  },
};
