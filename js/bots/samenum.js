// 같은 숫자 찾기 컴퓨터(보통): 판이 가려지므로 perfect: false. 외우는 단계에서 본 판을 mem에 적되
// 칸마다 약 15%는 틀리게 외운다(8% 잊음, 7% 비슷한 값으로 잘못 기억). 칸이 숫자인지 기호인지는 기억한다.
// 맞히기: 기억한 판으로 목표가 나오는 세 칸을 부른다(틀렸던 칸은 의심해서 뒤로). 기억만으로 안 되면
// 잊은 칸이 낀 조합 중 맞을 확률이 가장 큰 것을 찍는다. 공개된 칸(지난 라운드 정답)으로 기억을 고친다.
import { calc, OPS } from '../games/samenum.js';

const FORGET = 0.08, WRONG = 0.07, CELLS = 16;
const isNum = x => typeof x === 'number';
const NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function misremember(x, rnd) {
  if (isNum(x)) return x === 1 ? 2 : x === 9 ? 8 : x + (rnd() < 0.5 ? -1 : 1);
  const others = OPS.filter(o => o !== x);
  return others[Math.floor(rnd() * others.length)];
}

/** 외우기: 판을 한 번만 적는다 */
function memorize(v, mem, rnd) {
  if (mem.val) return;
  mem.kind = v.board.map(x => (isNum(x) ? 'n' : 'o'));
  mem.val = v.board.map(x => { const r = rnd(); return r < FORGET ? null : r < FORGET + WRONG ? misremember(x, rnd) : x; });
  mem.doubt = [];
}

export default {
  perfect: false,
  // 외우기는 사람처럼 몇 초 보고 끝내고, 찾기는 사람이 따라올 수 있게 3~8초(쉬움 5~11초)
  delay: (v, level) => (v && v.stage === 'memorize' ? [6000, 12000] : level === 'normal' ? [3000, 8000] : [5000, 11000]),
  cands: false,   // 버튼 목록을 안 쓰고 수를 직접 만든다(화면 따라가기 건너뜀)
  pick(v, cands, { rnd, mem }) {
    if (!v || v.over || !v.myTurn) return null;
    if (v.stage === 'memorize') { memorize(v, mem, rnd); return { type: 'ready' }; }
    if (v.stage !== 'play' || v.target == null) return null;
    if (!mem.val) { mem.kind = Array(CELLS).fill(null); mem.val = Array(CELLS).fill(null); mem.doubt = []; }
    // 공개된 칸으로 기억을 고친다
    v.board.forEach((x, i) => { if (x != null) { mem.val[i] = x; mem.kind[i] = isNum(x) ? 'n' : 'o'; mem.doubt = mem.doubt.filter(j => j !== i); } });
    // 지난 라운드에 내가 틀렸으면 그 세 칸 중 어딘가를 잘못 외운 것
    if (mem.claim && v.last && v.last.round === mem.claim.round) {
      if (v.last.iMissed) for (const i of mem.claim.cells) if (v.board[i] == null && !mem.doubt.includes(i)) mem.doubt.push(i);
      mem.claim = null;
    }
    const T = v.target;
    const nums = [], ops = [];
    for (let i = 0; i < CELLS; i++) { if (mem.kind[i] === 'n') nums.push(i); else if (mem.kind[i] === 'o') ops.push(i); }
    const doubt = new Set(mem.doubt);
    const claim = cells => { mem.claim = { round: v.round, cells }; return { type: 'claim', round: v.round, cells }; };
    const best = list => { const m = Math.min(...list.map(x => x.w)); const top = list.filter(x => x.w === m); return top[Math.floor(rnd() * top.length)].cells; };

    // 1) 기억한 값으로 바로 되는 세 칸(의심 칸이 적은 것부터)
    const sure = [];
    for (const a of nums) for (const o of ops) for (const b of nums) {
      if (a === b || mem.val[a] == null || mem.val[o] == null || mem.val[b] == null) continue;
      if (calc(mem.val[a], mem.val[o], mem.val[b]) === T) sure.push({ cells: [a, o, b], w: doubt.has(a) + doubt.has(o) + doubt.has(b) });
    }
    if (sure.length && sure.some(x => x.w === 0)) return claim(best(sure));
    // 2) 잊은 칸이 낀 조합: 들어갈 수 있는 값 중 목표가 나오는 비율이 큰 것
    const guess = [];
    for (const a of nums) for (const o of ops) for (const b of nums) {
      if (a === b) continue;
      const free = [a, o, b].filter(i => mem.val[i] == null);
      if (!free.length || free.length > 2) continue;
      const doms = [a, o, b].map(i => (mem.val[i] != null ? [mem.val[i]] : i === o ? OPS : NUMS));
      let hit = 0, all = 0;
      for (const x of doms[0]) for (const p of doms[1]) for (const y of doms[2]) { all++; if (calc(x, p, y) === T) hit++; }
      if (hit) guess.push({ cells: [a, o, b], w: -hit / all });
    }
    const bestGuess = guess.length ? Math.min(...guess.map(x => x.w)) : 0;
    // 의심 칸이 낀 확실한 조합 vs 찍기: 찍기가 1/3보다 낫지 않으면 의심 칸 조합을 쓴다
    if (sure.length && !(bestGuess < -1 / 3)) return claim(best(sure));
    if (guess.length) return claim(best(guess));
    return null;   // 기억이 하나도 없으면 쉬움처럼
  },
};
