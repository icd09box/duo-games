// 배 찾기: 8×8 바다에 배 5척(4·3·3·2·2칸, 가로·세로). 배끼리는 겹치거나 맞닿을 수 없다(대각선도).
// 배치(둘이 동시에): 처음엔 무작위로 놓여 있고, 다시 섞거나 배 하나를 옮기고 돌린 뒤 "이대로 시작".
// 번갈아 한 발씩 쏜다(맞혀도 한 발). 결과는 빗나감 / 맞음 / 격침(몇 칸 배인지).
// 상대 배를 먼저 다 가라앉히면 이긴다. 먼저 쏜 쪽이 끝냈으면 나중 쪽에게 같은 발 수가 되도록 한 발 더 →
// 그 발로 다 가라앉히면 비김(남은 칸이 2칸 이상이라 한 발로 못 끝내면 바로 끝).
import { OK, err, other, isSeat, isInt } from './util.js';

export const N = 8, LENS = [4, 3, 3, 2, 2];
export const COLS = 'ABCDEFGH';
/** 칸 이름: 열 글자 + 행 번호(예: C5) */
export const cellName = (r, c) => `${COLS[c]}${r + 1}`;

/** 배가 차지하는 칸들: 머리(r, c) = 위·왼쪽 끝, dir 'h' 가로 / 'v' 세로 */
export const cellsOf = sh => Array.from({ length: sh.len }, (_, k) => (sh.dir === 'h' ? [sh.r, sh.c + k] : [sh.r + k, sh.c]));
const inside = sh => sh.r >= 0 && sh.c >= 0 && (sh.dir === 'h' ? sh.r < N && sh.c + sh.len <= N : sh.c < N && sh.r + sh.len <= N);
/** 두 배가 겹치거나 맞닿는지(대각선 포함) */
function touches(a, b) {
  const ca = cellsOf(a);
  return cellsOf(b).some(([r, c]) => ca.some(([rr, cc]) => Math.abs(r - rr) <= 1 && Math.abs(c - cc) <= 1));
}
/** 배 i를 머리 (r, c)·방향 dir로 옮길 수 있나: 판 안, 다른 배와 겹치거나 맞닿지 않음 */
export function canPlace(fleet, i, r, c, dir) {
  if (!Array.isArray(fleet) || !isInt(i, 0, fleet.length - 1) || (dir !== 'h' && dir !== 'v') || !isInt(r, 0, N - 1) || !isInt(c, 0, N - 1)) return false;
  const sh = { len: fleet[i].len, r, c, dir };
  return inside(sh) && fleet.every((o, j) => j === i || !touches(o, sh));
}
/** 배 i를 dir 방향으로 놓을 수 있는 머리 중 (r0, c0)에서 가장 가까운 곳(없으면 null) — 화면의 "돌리기"용 */
export function nearestSpot(fleet, i, dir, r0, c0) {
  let best = null, bd = Infinity;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const d = Math.abs(r - r0) + Math.abs(c - c0);
    if (d < bd && canPlace(fleet, i, r, c, dir)) { best = [r, c]; bd = d; }
  }
  return best;
}
/** 무작위 배치(rng만 씀): 긴 배부터 빈 곳에 놓고, 막히면 처음부터 */
export function randomFleet(rng) {
  for (let t = 0; t < 500; t++) {
    const fleet = [];
    for (const len of LENS) {
      let placed = null;
      for (let k = 0; k < 300 && !placed; k++) {
        const sh = { len, r: Math.floor(rng() * N), c: Math.floor(rng() * N), dir: rng() < 0.5 ? 'h' : 'v' };
        if (inside(sh) && fleet.every(o => !touches(o, sh))) placed = sh;
      }
      if (!placed) break;
      fleet.push(placed);
    }
    if (fleet.length === LENS.length) return fleet;
  }
  // 거의 일어나지 않지만, 혹시 막히면 정해진 배치
  return [{ len: 4, r: 0, c: 0, dir: 'h' }, { len: 3, r: 2, c: 0, dir: 'h' }, { len: 3, r: 4, c: 0, dir: 'h' }, { len: 2, r: 6, c: 0, dir: 'h' }, { len: 2, r: 6, c: 4, dir: 'h' }];
}
/** (r, c)에 있는 배 번호(없으면 −1) */
export function shipAt(fleet, r, c) { return fleet.findIndex(sh => cellsOf(sh).some(([a, b]) => a === r && b === c)); }
const shotAt = (shots, r, c) => shots.some(x => x.r === r && x.c === c);
/** 배마다 맞은 칸 수(shots = 이 함대에 쏜 것) */
const hitsOn = (fleet, shots) => fleet.map(sh => cellsOf(sh).filter(([r, c]) => shotAt(shots, r, c)).length);
const sunkOf = (fleet, shots) => hitsOn(fleet, shots).map((h, i) => h === fleet[i].len);

function reasonOf(s) {
  if (!s.over) return null;
  const n = s.winner >= 0 ? s.shots[s.winner].length : s.shots[s.first].length;
  if (s.why === 'both') return `둘 다 ${n}발 만에 다 가라앉혀서 비겼어요.`;
  if (s.why === 'first') return `${n}발 만에 먼저 다 가라앉혔고, 마지막 한 발이 빗나갔어요.`;
  return `${n}발 만에 상대 배를 먼저 다 가라앉혔어요.`;
}
function finish(s, winner, why) {
  s.over = true; s.stage = 'over'; s.winner = winner; s.why = why; s.lastChance = false;
  return OK;
}

function fire(s, seat, r, c) {
  const op = other(seat), fleet = s.fleets[op], mine = s.shots[seat];
  if (shotAt(mine, r, c)) return err('이미 쏜 칸이에요.');
  const i = shipAt(fleet, r, c);
  let res = 'miss';
  if (i >= 0) res = cellsOf(fleet[i]).every(([a, b]) => (a === r && b === c) || shotAt(mine, a, b)) ? 'sunk' : 'hit';
  mine.push({ r, c, res, ship: i });
  s.last = { by: seat, r, c };
  if (sunkOf(fleet, mine).every(Boolean)) {
    if (s.lastChance) return finish(s, -1, 'both');
    if (seat === s.first) {
      // 나중 쪽이 아직 못 맞힌 내 배 칸이 딱 1칸이면 한 발 더(맞히면 비김), 더 많으면 한 발로 못 끝내니 바로 끝
      const left = s.fleets[seat].reduce((t, sh) => t + cellsOf(sh).filter(([a, b]) => !shotAt(s.shots[op], a, b)).length, 0);
      if (left === 1) { s.lastChance = true; s.turn = op; return OK; }
    }
    return finish(s, seat, 'hit');
  }
  if (s.lastChance) return finish(s, op, 'first');
  s.turn = op;
  return OK;
}

export default {
  id: 'subs', title: '배 찾기', icon: '🚢', tagline: '8×8 바다에 숨긴 배 다섯 척을 먼저 가라앉히기', kind: '추리',
  rules: [
    `각자 8×8 바다에 배 5척(${LENS.join('·')}칸)을 가로나 세로로 숨겨요. 배끼리는 겹치거나 맞닿을 수 없어요(대각선도).`,
    '처음엔 무작위로 놓여 있어요. 다시 섞거나 배를 골라 옮기고 돌린 뒤 "이대로 시작". 둘 다 누르면 시작해요.',
    '번갈아 상대 바다의 칸 하나에 한 발씩 쏴요(맞혀도 한 발). 결과는 빗나감 · 맞음 · 격침(몇 칸 배인지 알려 줘요).',
    '상대 배를 모두 먼저 가라앉히면 이겨요.',
    '먼저 쏜 쪽이 다 가라앉혔으면 나중 쪽에게 한 발 더 있어요. 그 한 발로 마지막 배까지 가라앉히면 비겨요(남은 칸이 2칸 이상이면 바로 끝).',
  ],
  create(rng, first) {
    return {
      fleets: [randomFleet(rng), randomFleet(rng)],   // [{ len, r, c, dir }] — 끝나기 전엔 격침된 배만 상대에게 공개
      ready: [false, false],
      stage: 'setup',             // setup(둘 다 배치) | play(번갈아 쏘기) | over
      first, turn: first,         // first = 먼저 쏘는 자리
      shots: [[], []],            // shots[자리] = 그 자리가 상대 바다에 쏜 것 [{ r, c, res: miss|hit|sunk, ship }]
      lastChance: false,          // 먼저 쏜 쪽이 다 가라앉혀서 나중 쪽의 마지막 한 발
      last: null,                 // 마지막 발 { by, r, c }
      over: false, winner: null, why: null,
    };
  },
  act(s, seat, a, rng) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (!isSeat(seat)) return err('자리가 없어요.');
    if (s.over) return err('끝난 게임이에요.');
    if (a.type === 'shuffle' || a.type === 'place' || a.type === 'ready') {
      if (s.stage !== 'setup') return err('배치는 이미 끝났어요.');
      if (s.ready[seat]) return err('이미 시작을 눌렀어요. 상대를 기다려 주세요.');
      if (a.type === 'shuffle') {
        if (typeof rng !== 'function') return err('잘못된 요청이에요.');
        s.fleets[seat] = randomFleet(rng);
        return OK;
      }
      if (a.type === 'place') {
        const fleet = s.fleets[seat];
        if (!isInt(a.ship, 0, fleet.length - 1)) return err('옮길 배를 골라 주세요.');
        if (!isInt(a.r, 0, N - 1) || !isInt(a.c, 0, N - 1) || (a.dir !== 'h' && a.dir !== 'v')) return err('놓을 칸을 골라 주세요.');
        if (!canPlace(fleet, a.ship, a.r, a.c, a.dir)) return err('거기엔 못 놓아요. 판 밖이거나 다른 배와 맞닿아요.');
        Object.assign(fleet[a.ship], { r: a.r, c: a.c, dir: a.dir });
        return OK;
      }
      s.ready[seat] = true;
      if (s.ready[other(seat)]) s.stage = 'play';
      return OK;
    }
    if (a.type === 'fire') {
      if (s.stage !== 'play') return err('둘 다 배치를 마치면 시작해요.');
      if (seat !== s.turn) return err('상대 차례예요.');
      if (!isInt(a.r, 0, N - 1) || !isInt(a.c, 0, N - 1)) return err('쏠 칸을 골라 주세요.');
      return fire(s, seat, a.r, a.c);
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat), over = s.over;
    const myFleet = s.fleets[seat], oppFleet = s.fleets[op];
    const myHits = hitsOn(myFleet, s.shots[op]), oppSunk = sunkOf(oppFleet, s.shots[seat]);
    // 격침이면 몇 칸 배인지, 맞음은 칸만(어느 배인지 안 알려 줌)
    const shot = fleet => x => (x.res === 'sunk' ? { r: x.r, c: x.c, res: x.res, len: fleet[x.ship].len } : { r: x.r, c: x.c, res: x.res });
    return {
      over, stage: s.stage, size: N, lens: LENS.slice(),
      myTurn: !over && (s.stage === 'setup' ? !s.ready[seat] : s.turn === seat),
      iFirst: s.first === seat,
      myReady: s.ready[seat], oppReady: s.ready[op],
      myShips: myFleet.map((sh, i) => ({ len: sh.len, r: sh.r, c: sh.c, dir: sh.dir, hits: myHits[i], sunk: myHits[i] === sh.len })),
      oppShips: oppFleet.map((sh, i) => (oppSunk[i] || over ? { len: sh.len, r: sh.r, c: sh.c, dir: sh.dir, sunk: oppSunk[i] } : { len: sh.len, sunk: false })),
      myShots: s.shots[seat].map(shot(oppFleet)),
      oppShots: s.shots[op].map(shot(myFleet)),
      lastChance: !over && s.lastChance,
      last: s.last ? { by: s.last.by === seat ? 'me' : 'opp', r: s.last.r, c: s.last.c } : null,
      final: over ? { winner: s.winner === -1 ? 'draw' : s.winner === seat ? 'me' : 'opp', why: s.why } : null,
      reason: reasonOf(s),
    };
  },
  result(s) {
    if (!s.over) return null;
    const sunk = [0, 1].map(p => sunkOf(s.fleets[other(p)], s.shots[p]).filter(Boolean).length);
    return { winner: s.winner, score: sunk, unit: '척 격침', reason: reasonOf(s) };
  },
};
