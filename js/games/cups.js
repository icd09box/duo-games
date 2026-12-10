// 컵 쟁탈: 컵 5개에 1~9 큐브를 번갈아 엎어 넣는다(어느 컵에 넣었는지는 보이고 숫자는 안 보임). 다 넣고 공개해서 컵마다 합이 큰 쪽이 컵을 가져간다.
import { OK, err, other, isInt, range } from './util.js';

const CUPS = 5, PER_PLAYER = 6, PER_CUP = 2;
const sum = a => a.reduce((x, y) => x + y, 0);
export function cupWinners(s) {
  return s.cups.map(c => { const a = sum(c[0]), b = sum(c[1]); return a === b ? -1 : a > b ? 0 : 1; });
}

export default {
  id: 'cups', title: '컵 쟁탈', icon: '🥤', tagline: '숫자 큐브를 숨겨 넣는 컵 땅따먹기', kind: '수 싸움',
  rules: [
    `컵 ${CUPS}개가 있고, 각자 1~9 큐브 9개를 가지고 시작해요.`,
    `번갈아 큐브 1개를 골라 컵 하나에 엎어 넣어요. 상대는 어느 컵에 넣었는지만 보고 숫자는 못 봐요.`,
    `한 사람이 한 컵에 ${PER_CUP}개까지, 모두 ${PER_PLAYER}개를 넣어요(3개는 안 써요).`,
    '둘 다 다 넣으면 공개해서, 컵마다 숫자 합이 큰 쪽이 그 컵을 가져가요. 같으면 아무도 못 가져가요.',
    '컵을 많이 가져간 쪽이 이겨요. 컵 수가 같으면 가져간 컵들의 합이 큰 쪽.',
  ],
  create(rng, first) { return { cubes: [range(1, 9), range(1, 9)], cups: Array.from({ length: CUPS }, () => [[], []]), turn: first, placed: [0, 0], over: false, lastCup: null }; },
  act(s, seat, a) {
    if (s.over || s.turn !== seat) return err('상대 차례예요.');
    if (a.type !== 'place' || !isInt(a.n, 1, 9) || !isInt(a.cup, 0, CUPS - 1)) return err('큐브와 컵을 골라 주세요.');
    const i = s.cubes[seat].indexOf(a.n); if (i < 0) return err('이미 쓴 큐브예요.');
    if (s.cups[a.cup][seat].length >= PER_CUP) return err(`한 컵에 ${PER_CUP}개까지만 넣을 수 있어요.`);
    s.cubes[seat].splice(i, 1); s.cups[a.cup][seat].push(a.n); s.placed[seat]++;
    s.lastCup = { seat, cup: a.cup };
    if (s.placed[0] >= PER_PLAYER && s.placed[1] >= PER_PLAYER) s.over = true;
    else s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), w = s.over ? cupWinners(s) : null;
    return {
      over: s.over, myTurn: !s.over && s.turn === seat, myCubes: s.cubes[seat], left: PER_PLAYER - s.placed[seat], oppLeft: PER_PLAYER - s.placed[op], perCup: PER_CUP,
      cups: s.cups.map((c, i) => ({ mine: c[seat], oppCount: c[op].length, opp: s.over ? c[op] : null, mySum: sum(c[seat]), oppSum: s.over ? sum(c[op]) : null, winner: w ? w[i] : null })),
      lastCup: s.lastCup && s.lastCup.seat === op ? s.lastCup.cup : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    const w = cupWinners(s), won = [0, 1].map(p => w.filter(x => x === p).length);
    if (won[0] !== won[1]) return { winner: won[0] > won[1] ? 0 : 1, score: won, unit: '컵' };
    const t = [0, 1].map(p => s.cups.reduce((n, c, i) => n + (w[i] === p ? sum(c[p]) : 0), 0));
    return { winner: t[0] === t[1] ? -1 : t[0] > t[1] ? 0 : 1, score: won, unit: '컵', tiebreak: t, tiebreakWhy: '컵 수가 같아 가져간 컵의 숫자 합으로' };
  },
};
