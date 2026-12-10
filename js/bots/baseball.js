// 숫자 야구 컴퓨터(보통): 상대 비밀 수가 숨어 있고 비밀 수를 동시에 정하므로 perfect: false.
// 0~9 서로 다른 4자리 5040가지 중 지금까지 받은 스트라이크·볼과 모두 맞는 후보만 남겨 그중 하나를 부른다.
// 사람처럼 가끔(10%) 기록 한 줄을 놓치고 좁힌다. 숫자 4개는 화면 버튼으로 맞추기 어려워 extra로 행동을 직접 준다.
const SLIP = 0.1;
const maskOf = d => d.reduce((m, x) => m | (1 << x), 0);
const bits = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
/** 후보 c가 기록 g(부른 수 g.d → g.s 스트라이크·g.b 볼)와 맞는지. g.m = 부른 수의 숫자 비트 */
const fits1 = (c, g) => { let s = 0; for (let i = 0; i < 4; i++) if (c.d[i] === g.d[i]) s++; return s === g.s && bits(c.m & g.m) - s === g.b; };
let ALL = null;
const all = () => ALL || (ALL = (() => {
  const out = [];
  for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) for (let c = 0; c < 10; c++) for (let d = 0; d < 10; d++) {
    if (a !== b && a !== c && a !== d && b !== c && b !== d && c !== d) out.push({ d: [a, b, c, d], m: maskOf([a, b, c, d]), k: `${a}${b}${c}${d}` });
  }
  return out;
})());
const any = (list, rnd) => list[Math.floor(rnd() * list.length)];
const said = v => new Set(v.myGuesses.map(g => g.d.join('')));

export default {
  perfect: false,
  cands: false,   // 버튼 목록을 안 쓰고 수를 직접 만든다(화면 따라가기 건너뜀)
  /** 화면 버튼으로는 잘 안 나오는 행동(쉬움·보통 모두): 비밀 수 정하기·부르기 몇 개 */
  extra(v, { rnd }) {
    if (!v || v.over || !v.myTurn) return [];
    if (v.stage === 'setup' && !v.mySecret) return Array.from({ length: 4 }, () => ({ type: 'set', digits: any(all(), rnd).d.slice() }));
    if (v.stage !== 'play') return [];
    const done = said(v), out = [];
    for (let k = 0; k < 20 && out.length < 6; k++) { const c = any(all(), rnd); if (!done.has(c.k)) out.push({ type: 'guess', digits: c.d.slice() }); }
    return out;
  },
  pick(v, cands, { rnd }) {
    if (!v || v.over || !v.myTurn) return null;
    if (v.stage === 'setup') return v.mySecret ? null : { type: 'set', digits: any(all(), rnd).d.slice() };
    if (v.stage !== 'play') return null;
    const done = said(v);
    let clues = v.myGuesses.map(g => ({ d: g.d, s: g.s, b: g.b, m: maskOf(g.d) }));
    if (clues.length >= 3 && rnd() < SLIP) { const skip = Math.floor(rnd() * clues.length); clues = clues.filter((_, i) => i !== skip); }
    const fits = all().filter(c => !done.has(c.k) && clues.every(g => fits1(c, g)));
    const pool = fits.length ? fits : all().filter(c => !done.has(c.k));
    return pool.length ? { type: 'guess', digits: any(pool, rnd).d.slice() } : null;
  },
};
