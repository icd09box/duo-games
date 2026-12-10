// 셋 맞추기 컴퓨터(보통): 이번 9장은 공개지만 다음 라운드 판이 판 상태에 숨어 있어 perfect: false(화면 정보만 쓴다).
// 라운드마다 화면의 카드로 합을 다 계산하고, 그중 약 15%는 처음엔 못 본 것으로 둔다(부를 때마다 35%씩 뒤늦게 찾음).
// 안 나온 합을 "합!"으로 부르고, 아는 합이 다 나오면 "결!". 결이 틀리면 그제야 남은 합을 다 찾는다.
const MISS = 0.15, LATE = 0.35;
const ATTRS = ['shape', 'color', 'fill'];
const key = t => t.join(',');

/** 화면 카드(속성 객체 9개)의 모든 합: 작은 자리 번호부터 [i, j, k] */
function hapsOfCards(cards) {
  const out = [];
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) for (let k = j + 1; k < cards.length; k++) {
    if (ATTRS.every(a => (cards[i][a] + cards[j][a] + cards[k][a]) % 3 === 0)) out.push([i, j, k]);
  }
  return out;
}

export default {
  perfect: false,
  // 빨리 하기라 바로 부르면 사람이 못 이긴다: 답 하나에 보통 4~10초, 쉬움 6~14초
  delay: (v, level) => (level === 'normal' ? [4000, 10000] : [6000, 14000]),
  cands: false,   // 버튼 목록을 안 쓰고 수를 직접 만든다(화면 따라가기 건너뜀)
  pick(v, cands, { rnd, mem }) {
    if (!v || v.over || !v.myTurn || !Array.isArray(v.cards)) return null;
    const haps = hapsOfCards(v.cards);
    const rk = `${v.round}|${haps.map(key).join(';')}`;
    if (mem.rk !== rk) { mem.rk = rk; mem.blind = haps.filter(() => rnd() < MISS).map(key); }
    else mem.blind = mem.blind.filter(() => rnd() >= LATE);
    // 내 "결!"이 틀렸으면 다시 꼼꼼히 본다
    if (mem.doneAt === v.round) mem.blind = [];   // 내가 이번 라운드에 외쳤는데 라운드가 그대로면 틀린 것
    const found = new Set(v.found.map(f => key(f.cards))), blind = new Set(mem.blind);
    const open = haps.filter(t => !found.has(key(t)) && !blind.has(key(t)));
    if (open.length) return { type: 'hap', cards: open[Math.floor(rnd() * open.length)].slice() };
    mem.doneAt = v.round;
    return { type: 'gyul' };
  },
};
