// 수식 신호등 컴퓨터: 수식은 화면 버튼으로 맞추기 어려워 직접 만든다(글자 5개 = 9×3×9×3×9 = 6561가지).
// 쉬움 = 목표 값이 나오는 아무 수식, 보통 = 지금까지 받은 색과 모두 맞는 수식만(워들 풀듯이)
import { DIGITS, OPS, evalExpr, colorize } from '../games/signal.js';

let ALL = null;
const all = () => ALL || (ALL = (() => {
  const out = [];
  for (const a of DIGITS) for (const p of OPS) for (const b of DIGITS) for (const q of OPS) for (const c of DIGITS) out.push([a, p, b, q, c]);
  return out;
})());
const pickN = (list, n, rnd) => { const out = []; for (let i = 0; i < n && list.length; i++) out.push(list[Math.floor(rnd() * list.length)]); return out; };

export default {
  perfect: false,
  /** 화면 버튼으로는 잘 안 나오는 행동을 더 준다(쉬움·보통 모두) */
  extra(v, { rnd }) {
    if (!v || !v.myTurn) return [];
    if (v.stage === 'set') return pickN(all(), 6, rnd).map(expr => ({ type: 'set', expr }));
    if (v.stage === 'guess' && v.target != null) return pickN(all().filter(e => evalExpr(e) === v.target), 12, rnd).map(expr => ({ type: 'guess', expr }));
    return [];
  },
  pick(v, cands, { rnd }) {
    if (v.stage === 'set') {
      // 값이 흔하지 않은(같은 값 수식이 적은) 수식을 고르면 상대가 맞히기 어렵다
      const byVal = new Map();
      for (const e of all()) { const k = evalExpr(e); byVal.set(k, (byVal.get(k) || 0) + 1); }
      const rare = all().filter(e => byVal.get(evalExpr(e)) <= 40);
      return { type: 'set', expr: rare[Math.floor(rnd() * rare.length)] };
    }
    if (v.stage !== 'guess' || v.target == null) return null;
    const fits = all().filter(e => evalExpr(e) === v.target && v.myGuesses.every(g => colorize(g.expr, e).join() === g.colors.join()));
    if (!fits.length) return null;
    return { type: 'guess', expr: fits[Math.floor(rnd() * fits.length)] };
  },
};
