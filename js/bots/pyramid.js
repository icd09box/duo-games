// 수식 피라미드 컴퓨터(보통): 타일·목표는 공개지만 다음 라운드 목표가 판 상태에 숨어 있어 perfect: false(화면 정보만 쓴다).
// 라운드가 바뀌면 화면의 타일로 목표가 나오는 순서 묶음을 다 계산하고, 그중 약 15%는 처음엔 못 본 것으로 둔다
// (부를 때마다 35%씩 뒤늦게 찾음). 안 나온 답을 부르고, 아는 답이 다 나오면 "다 찾았어요". 그게 틀리면 그제야 남은 답을 다 찾는다.
import { solutionsFor } from '../games/pyramid.js';

const MISS = 0.15, LATE = 0.35;
const key = t => t.join(',');

export default {
  perfect: false,
  // 빨리 하기라 바로 부르면 사람이 못 이긴다: 답 하나에 보통 4~10초, 쉬움 6~14초
  delay: (v, level) => (level === 'normal' ? [4000, 10000] : [6000, 14000]),
  cands: false,   // 버튼 목록을 안 쓰고 수를 직접 만든다(화면 따라가기 건너뜀)
  pick(v, cands, { rnd, mem }) {
    if (!v || v.over || !v.myTurn || v.target == null) return null;
    const sols = solutionsFor(v.tiles, v.target);
    const rk = `${v.round}|${v.target}`;
    if (mem.rk !== rk) { mem.rk = rk; mem.blind = sols.filter(() => rnd() < MISS).map(key); }
    else mem.blind = mem.blind.filter(() => rnd() >= LATE);
    // 내 "다 찾았어요"가 틀렸으면 다시 꼼꼼히 본다
    if (mem.doneAt === v.round) mem.blind = [];   // 내가 이번 라운드에 외쳤는데 라운드가 그대로면 틀린 것
    const found = new Set(v.found.map(f => key(f.tiles))), blind = new Set(mem.blind);
    const open = sols.filter(t => !found.has(key(t)) && !blind.has(key(t)));
    if (open.length) return { type: 'claim', tiles: open[Math.floor(rnd() * open.length)].slice() };
    mem.doneAt = v.round;
    return { type: 'done' };
  },
};
