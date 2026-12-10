// 점과 상자 '보통': 숨긴 정보가 없어 앞을 내다본다(perfect).
// 1) 닫히는 상자가 있으면 가져간다(두 개 한꺼번이면 먼저)
// 2) 아니면 어느 상자에도 셋째 변을 주지 않는 '안전한 선'
// 3) 안전한 선이 없으면 선마다 그어 보고 상대가 이어서 몇 상자를 쓸어 가는지 세어 가장 적게 내주는 선
//    (내준 뒤 상대가 연달아 가져가는 길을 끝까지 따라가 본다). 막판 '두 상자 남기기' 같은 고수 수는 안 쓴다.
import { BOXES, NONE, freeLines, wouldClose, boxesBeside } from '../games/dots.js';

const N = BOXES;
/** 상자 (r,c)에 그어진 변 수 */
const sides = (H, V, r, c) => (H[r][c] !== NONE) + (H[r + 1][c] !== NONE) + (V[r][c] !== NONE) + (V[r][c + 1] !== NONE);
const setLine = (H, V, d, r, c) => { if (d === 'h') H[r][c] = 0; else V[r][c] = 0; };

/** 선 하나를 그은 뒤 상대가 셋째 변 상자를 연달아 몇 개 가져가나(그 선으로는 아무 상자도 안 닫힌다고 본다) */
function giveaway(view, line) {
  const H = view.hLines.map(r => r.slice()), V = view.vLines.map(r => r.slice());
  const taken = Array.from({ length: N }, () => Array(N).fill(false));
  setLine(H, V, line.d, line.r, line.c);
  const stack = boxesBeside(line.d, line.r, line.c).filter(([y, x]) => view.boxes[y][x] === NONE);
  let n = 0;
  while (stack.length) {
    const [y, x] = stack.pop();
    if (taken[y][x] || view.boxes[y][x] !== NONE || sides(H, V, y, x) !== 3) continue;
    // 빠진 변 하나를 그어 이 상자를 가져가고, 그 변 건너 상자도 살핀다
    const miss = [['h', y, x], ['h', y + 1, x], ['v', y, x], ['v', y, x + 1]].find(([d, r, c]) => (d === 'h' ? H[r][c] : V[r][c]) === NONE);
    setLine(H, V, ...miss);
    taken[y][x] = true; n++;
    for (const [by, bx] of boxesBeside(...miss)) {
      if (taken[by][bx] || view.boxes[by][bx] !== NONE) continue;
      const s = sides(H, V, by, bx);
      if (s === 4) { taken[by][bx] = true; n++; } else if (s === 3) stack.push([by, bx]);
    }
  }
  return n;
}

export default {
  perfect: true,
  pick(v, cands, ctx) {
    if (!v || !v.myTurn) return null;
    const free = freeLines(v);
    if (!free.length) return null;
    const act = l => ({ type: 'line', d: l.d, r: l.r, c: l.c });
    const shuffled = free.map(l => ({ l, k: ctx.rnd() })).sort((a, b) => a.k - b.k).map(x => x.l);
    // 1) 가져갈 상자
    const take = shuffled.map(l => ({ l, n: wouldClose(v, l.d, l.r, l.c) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
    if (take.length) return take.map(x => act(x.l));
    // 2) 안전한 선: 붙은 상자가 모두 변 1개 이하
    const safe = shuffled.filter(l => boxesBeside(l.d, l.r, l.c).every(([y, x]) => sides(v.hLines, v.vLines, y, x) <= 1));
    if (safe.length) return safe.map(act);
    // 3) 가장 적게 내주는 선
    const cost = shuffled.map(l => ({ l, n: giveaway(v, l) })).sort((a, b) => a.n - b.n);
    return cost.map(x => act(x.l));
  },
};
