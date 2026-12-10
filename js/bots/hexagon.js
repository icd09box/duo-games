// 육각 숫자 컴퓨터(보통): 숫자가 가려지므로 perfect: false. 외우는 단계에서 본 숫자를 mem에 적되
// 칸마다 약 15%는 틀리게 외운다(8% 잊음, 7% ±1로 잘못 기억). 맞힌 줄로 공개된 칸은 진짜 값으로 고친다.
// 차례: 기억한 값으로 합이 목표인 안 쓴 줄을 고른다. 없으면 잊은 칸이 낀 줄 중 맞을 확률이 큰 것을 찍거나,
// 그럴듯한 줄이 없으면 "없어요". 틀린 고르기(내 것·상대 것)와 틀린 "없어요"에서 배운 것도 적어 둔다.
import { LINES, lineOf } from '../games/hexagon.js';

const FORGET = 0.08, WRONG = 0.07, CELLS = 19;
const keyOf = cells => cells.slice().sort((x, y) => x - y).join(',');

/** k칸(각 1~9)의 합이 need인 경우의 수 / 9^k */
function chance(k, need) {
  let ways = [1];   // ways[s] = 합이 s인 경우의 수
  for (let j = 0; j < k; j++) {
    const next = Array(ways.length + 9).fill(0);
    ways.forEach((w, s) => { if (w) for (let d = 1; d <= 9; d++) next[s + d] += w; });
    ways = next;
  }
  return need >= 0 && need < ways.length ? ways[need] / 9 ** k : 0;
}

export default {
  perfect: false,
  delay: v => (v && v.stage === 'memorize' ? [6000, 12000] : [900, 1800]),   // 외우기는 사람처럼 몇 초 보고 끝낸다
  cands: false,   // 버튼 목록을 안 쓰고 수를 직접 만든다(화면 따라가기 건너뜀)
  pick(v, cands, { rnd, mem }) {
    if (!v || v.over || !v.myTurn) return null;
    if (v.stage === 'memorize') {
      if (!mem.nums) {
        mem.nums = v.nums.map(x => {
          const r = rnd();
          if (r < FORGET) return null;
          if (r < FORGET + WRONG) return x === 1 ? 2 : x === 9 ? 8 : x + (rnd() < 0.5 ? -1 : 1);
          return x;
        });
      }
      return { type: 'ready' };
    }
    if (v.stage !== 'play' || v.target == null) return null;
    mem.nums = mem.nums || Array(CELLS).fill(null);
    mem.not = mem.not || {};       // 줄 번호 → 그 줄 합이 아닌 목표들
    mem.exists = mem.exists || {}; // `${목표}|${맞힌 줄 수}` → 정답 줄이 있음
    v.nums.forEach((x, i) => { if (x != null) mem.nums[i] = x; });
    const notSum = (li, t) => { const not = li >= 0 ? (mem.not[li] = mem.not[li] || []) : null; if (not && !not.includes(t)) not.push(t); };
    // 상대의 지난 행동(화면 띠)에서 배운다
    const l = v.last;
    if (l && l.kind === 'pick' && !l.ok) notSum(lineOf(l.cells), l.target);
    if (l && l.kind === 'none' && !l.ok) mem.exists[`${l.target}|${v.used.length}`] = true;
    // 내 지난 행동은 화면 띠에서 이미 내려갔으니 적어 둔 것으로 맞았는지 따진다
    const p = mem.mine;
    if (p) {
      if (p.kind === 'pick' && !v.used.some(u => keyOf(u.cells) === keyOf(LINES[p.li]))) notSum(p.li, p.target);
      if (p.kind === 'none' && v.myPts <= p.pts) mem.exists[`${p.target}|${p.used}`] = true;
      mem.mine = null;
    }

    const T = v.target, used = new Set(v.used.map(u => keyOf(u.cells)));
    const open = LINES.map((cells, li) => ({ cells, li })).filter(x => !used.has(keyOf(x.cells)) && !(mem.not[x.li] || []).includes(T));
    const sure = [], maybe = [];
    for (const x of open) {
      const known = x.cells.filter(i => mem.nums[i] != null);
      const sum = known.reduce((s, i) => s + mem.nums[i], 0);
      if (known.length === 3) { if (sum === T) sure.push(x); }
      else { const p = chance(3 - known.length, T - sum); if (p > 0) maybe.push({ ...x, p }); }
    }
    const pickOf = x => { mem.mine = { kind: 'pick', li: x.li, target: T }; return { type: 'pick', cells: x.cells.slice() }; };
    if (sure.length) return pickOf(sure[Math.floor(rnd() * sure.length)]);
    const exists = mem.exists[`${T}|${v.used.length}`];
    if (maybe.length) {
      const top = Math.max(...maybe.map(x => x.p));
      // 그럴듯한 줄이 있으면 찍고(틀려도 점수는 안 잃음), 아주 희박하면 "없어요"
      if (exists || top >= 1 / 9) { const best = maybe.filter(x => x.p === top); return pickOf(best[Math.floor(rnd() * best.length)]); }
    }
    if (!exists) { mem.mine = { kind: 'none', target: T, pts: v.myPts, used: v.used.length }; return { type: 'none' }; }
    // 있다는 걸 아는데 기억으로는 안 나옴: 기억이 틀렸으니 합이 가장 가까운 줄을 찍는다
    let best = null, gap = Infinity;
    for (const x of open) {
      const g = Math.abs(x.cells.reduce((s, i) => s + (mem.nums[i] ?? 5), 0) - T) + rnd() * 0.5;
      if (g < gap) { gap = g; best = x; }
    }
    return best ? pickOf(best) : null;
  },
};
