// 배 찾기 규칙·화면 검증: 무작위 배치(맞닿음 없음), 옮기기·돌리기·섞기, 동시에 배치와 숨김 정보,
// 쏘기(빗나감·맞음·격침), 먼저 다 가라앉힘·마지막 한 발(비김), 이상한 요청, 무작위 30판(Room 흐름), 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import subs, { N, LENS, cellsOf, canPlace, nearestSpot, randomFleet, shipAt, cellName } from '../js/games/subs.js';
import render from '../js/ui/board/subs.js';

// index.js에 아직 연결 전이어도 Room으로 돌릴 수 있게 테스트 안에서만 끼워 넣는다
if (!Object.hasOwn(GAMES, 'subs')) GAMES.subs = subs;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const C = (me, local = {}) => ({ me, meName: '나나', oppName: '너너', local });
const dec = h => h.replaceAll('&quot;', '"');
const countOf = (h, sub) => dec(h).split(sub).length - 1;
const act = (s, seat, a, rng = seeded(7)) => subs.act(s, seat, a, rng);
const fire = (s, seat, r, c) => act(s, seat, { type: 'fire', r, c });

// 정해 둔 배치(맞닿지 않음): 자리0과 자리1이 같은 모양
//   행0: 4칸(A1~D1) · 행2: 3칸(A3~C3) · 행4: 3칸(A5~C5) · 행6: 2칸(A7~B7) · F7~F8 세로 2칸
const FLEET = () => [
  { len: 4, r: 0, c: 0, dir: 'h' }, { len: 3, r: 2, c: 0, dir: 'h' }, { len: 3, r: 4, c: 0, dir: 'h' },
  { len: 2, r: 6, c: 0, dir: 'h' }, { len: 2, r: 6, c: 5, dir: 'v' },
];
const ALL_CELLS = f => f.flatMap(cellsOf);
/** 둘 다 배치를 마친 상태(배치는 FLEET) */
function playing(first = 0, f0 = FLEET(), f1 = FLEET()) {
  const s = subs.create(seeded(1), first);
  s.fleets = [f0, f1];
  assert.ok(act(s, 0, { type: 'ready' }).ok); assert.ok(act(s, 1, { type: 'ready' }).ok);
  return s;
}
/** 맞닿거나 겹치는 배가 없는지 */
function legal(fleet) {
  if (fleet.length !== LENS.length) return false;
  if (fleet.map(sh => sh.len).join() !== LENS.join()) return false;
  for (let i = 0; i < fleet.length; i++) {
    for (const [r, c] of cellsOf(fleet[i])) if (r < 0 || r >= N || c < 0 || c >= N) return false;
    for (let j = i + 1; j < fleet.length; j++) {
      for (const [a, b] of cellsOf(fleet[i])) for (const [x, y] of cellsOf(fleet[j])) if (Math.abs(a - x) <= 1 && Math.abs(b - y) <= 1) return false;
    }
  }
  return true;
}
/** 빈 칸 목록(배 없는 칸) */
const water = fleet => { const out = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (shipAt(fleet, r, c) < 0) out.push([r, c]); return out; };

test('무작위 배치: 5척(4·3·3·2·2), 판 안, 겹치거나 맞닿지 않음(대각선 포함), 같은 rng면 같은 배치', () => {
  assert.ok(legal(FLEET()));
  for (let seed = 1; seed <= 300; seed++) assert.ok(legal(randomFleet(seeded(seed))), `seed ${seed}`);
  assert.deepEqual(randomFleet(seeded(99)), randomFleet(seeded(99)));
  assert.notDeepEqual(randomFleet(seeded(99)), randomFleet(seeded(100)));
  assert.equal(cellName(0, 0), 'A1'); assert.equal(cellName(4, 2), 'C5'); assert.equal(cellName(7, 7), 'H8');
});

test('옮기기 검사: 판 밖·겹침·맞닿음(대각선도)은 안 됨, 자기 자리는 무시, 돌리기용 가장 가까운 자리', () => {
  const f = FLEET();
  assert.ok(canPlace(f, 0, 0, 4, 'h'), '4칸 배 E1~H1');
  assert.equal(canPlace(f, 0, 0, 5, 'h'), false, '판 밖(F1~I1)');
  assert.equal(canPlace(f, 0, 5, 0, 'v'), false, '세로로 아래 판 밖');
  assert.equal(canPlace(f, 3, 3, 0, 'h'), false, '3칸 배들 사이(맞닿음)');
  assert.equal(canPlace(f, 4, 5, 3, 'v'), false, 'D6~D7 → 3칸 배(A5~C5)와 대각선으로 맞닿음');
  assert.ok(canPlace(f, 4, 6, 3, 'v'), 'D7~D8은 됨');
  assert.equal(canPlace(f, 4, 6, 2, 'v'), false, 'C7은 2칸 배(A7~B7) 바로 옆');
  assert.ok(canPlace(f, 4, 5, 5, 'v'), '자기 자리와 겹쳐도 됨(한 칸 위로)');
  assert.equal(canPlace(f, 4, 5, 5, 'x'), false); assert.equal(canPlace(f, 9, 0, 0, 'h'), false); assert.equal(canPlace(f, 0, -1, 0, 'h'), false);
  assert.deepEqual(nearestSpot(f, 4, 'h', 6, 5), [6, 5], '그 자리 그대로 가로로 돌림(F7~G7)');
  const spot = nearestSpot(f, 0, 'v', 0, 0);
  assert.ok(spot && canPlace(f, 0, spot[0], spot[1], 'v'));
});

test('배치: 동시 행동(둘 다 myTurn), 섞기·옮기기는 시작 전까지만, 둘 다 시작하면 먼저 쏘는 쪽부터, 상대 배는 view에 없음', () => {
  const s = subs.create(seeded(5), 1);
  assert.ok(legal(s.fleets[0]) && legal(s.fleets[1]));
  let v0 = subs.view(s, 0), v1 = subs.view(s, 1);
  assert.equal(v0.stage, 'setup'); assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, true);
  assert.equal(v1.iFirst, true); assert.equal(v0.iFirst, false);
  assert.deepEqual(v0.myShips.map(x => [x.len, x.r, x.c, x.dir]), s.fleets[0].map(x => [x.len, x.r, x.c, x.dir]));
  assert.deepEqual(v0.oppShips, LENS.map(len => ({ len, sunk: false })), '상대 배는 길이만');
  // 상대 배치가 달라도 내 view는 똑같다
  const t = JSON.parse(JSON.stringify(s)); t.fleets[1] = randomFleet(seeded(77));
  assert.equal(JSON.stringify(subs.view(t, 0)), JSON.stringify(v0));
  // 섞기
  const before = JSON.stringify(s.fleets[0]);
  assert.ok(act(s, 0, { type: 'shuffle' }, seeded(123)).ok);
  assert.notEqual(JSON.stringify(s.fleets[0]), before); assert.ok(legal(s.fleets[0]));
  assert.equal(subs.act(s, 0, { type: 'shuffle' }).ok, false, 'rng 없으면 안 섞음');
  // 옮기기
  s.fleets[0] = FLEET();
  assert.ok(act(s, 0, { type: 'place', ship: 4, r: 6, c: 3, dir: 'v' }).ok);
  assert.deepEqual(s.fleets[0][4], { len: 2, r: 6, c: 3, dir: 'v' });
  assert.equal(act(s, 0, { type: 'place', ship: 4, r: 6, c: 2, dir: 'v' }).ok, false, '맞닿음');
  assert.equal(act(s, 0, { type: 'place', ship: 0, r: 0, c: 6, dir: 'h' }).ok, false, '판 밖');
  assert.ok(act(s, 0, { type: 'place', ship: 4, r: 6, c: 4, dir: 'h' }).ok, '돌리기');
  assert.ok(legal(s.fleets[0]));
  assert.equal(act(s, 0, { type: 'fire', r: 0, c: 0 }).ok, false, '배치 중엔 못 쏨');
  // 시작
  assert.ok(act(s, 0, { type: 'ready' }).ok);
  assert.equal(act(s, 0, { type: 'shuffle' }).ok, false, '시작 뒤엔 못 섞음');
  assert.equal(act(s, 0, { type: 'place', ship: 4, r: 6, c: 5, dir: 'h' }).ok, false);
  assert.equal(act(s, 0, { type: 'ready' }).ok, false);
  v0 = subs.view(s, 0); v1 = subs.view(s, 1);
  assert.equal(v0.myTurn, false); assert.equal(v0.myReady, true); assert.equal(v1.oppReady, true); assert.equal(v1.myTurn, true);
  assert.ok(act(s, 1, { type: 'ready' }).ok);
  v0 = subs.view(s, 0); v1 = subs.view(s, 1);
  assert.equal(v0.stage, 'play'); assert.equal(v1.myTurn, true, '자리1이 먼저'); assert.equal(v0.myTurn, false);
  assert.deepEqual(v0.oppShips, LENS.map(len => ({ len, sunk: false })), '시작해도 상대 배는 숨김');
});

test('쏘기: 빗나감·맞음(어느 배인지 안 알려 줌)·격침(길이와 자리 공개), 같은 칸 두 번·차례 아닌 사람은 err', () => {
  const s = playing(0);
  assert.equal(fire(s, 1, 0, 0).ok, false, '자리0 차례');
  assert.ok(fire(s, 0, 7, 7).ok);
  assert.equal(fire(s, 0, 0, 0).ok, false, '한 발씩');
  assert.ok(fire(s, 1, 6, 5).ok);            // 자리1이 자리0의 세로 2칸 배 맞힘
  assert.ok(fire(s, 0, 6, 5).ok);            // 자리0도 맞힘
  assert.equal(fire(s, 1, 6, 5).ok, false, '이미 쏜 칸');
  assert.ok(fire(s, 1, 7, 5).ok);            // 자리1이 격침
  let v0 = subs.view(s, 0), v1 = subs.view(s, 1);
  assert.deepEqual(v0.myShots, [{ r: 7, c: 7, res: 'miss' }, { r: 6, c: 5, res: 'hit' }], '맞음은 칸만');
  assert.deepEqual(v1.myShots, [{ r: 6, c: 5, res: 'hit' }, { r: 7, c: 5, res: 'sunk', len: 2 }]);
  assert.deepEqual(v0.oppShots, v1.myShots, '상대가 쏜 자리는 내 바다에 보임');
  assert.deepEqual(v1.oppShips[4], { len: 2, r: 6, c: 5, dir: 'v', sunk: true }, '격침된 배는 자리 공개');
  assert.deepEqual(v0.oppShips[4], { len: 2, sunk: false }, '맞기만 한 배는 숨김');
  assert.equal(v0.myShips[4].sunk, true); assert.equal(v0.myShips[4].hits, 2);
  assert.deepEqual(v0.last, { by: 'opp', r: 7, c: 5 }); assert.deepEqual(v1.last, { by: 'me', r: 7, c: 5 });
  assert.equal(subs.result(s), null);
});

/** seat가 상대 배 칸을 cells 순서대로 쏘고, 다른 자리는 빈 칸(water)만 쏜다 */
function race(s, shooter, cells, missCells) {
  const op = 1 - shooter;
  let k = 0;
  for (const [r, c] of cells) {
    if (s.turn === op) assert.ok(fire(s, op, ...missCells[k++]).ok);
    assert.ok(fire(s, shooter, r, c).ok);
  }
}

test('끝: 나중 쪽이 먼저 다 가라앉히면 바로 이김, 먼저 쏜 쪽이 끝내면 상대 남은 칸이 1칸일 때만 한 발 더(맞히면 비김)', () => {
  const targets = ALL_CELLS(FLEET()), misses = water(FLEET());
  // 나중 쪽(자리1)이 먼저 다 가라앉힘
  const a = playing(0);
  race(a, 1, targets, misses);
  assert.equal(a.over, true);
  assert.deepEqual(subs.result(a), { winner: 1, score: [0, 5], unit: '척 격침', reason: '14발 만에 상대 배를 먼저 다 가라앉혔어요.' });
  // 먼저 쏜 쪽(자리0)이 끝냄, 자리1은 아직 많이 남음 → 바로 끝
  const b = playing(0);
  race(b, 0, targets, misses);
  assert.equal(b.over, true); assert.equal(subs.result(b).winner, 0);
  // 자리1이 한 칸만 남겨 둔 상태에서 자리0이 끝냄 → 자리1 마지막 한 발 → 맞히면 비김
  const c = playing(0);
  for (let i = 0; i < targets.length; i++) {
    assert.ok(fire(c, 0, ...targets[i]).ok);
    if (c.stage === 'over') break;
    if (c.lastChance) break;
    assert.ok(fire(c, 1, ...(i < targets.length - 1 ? targets[i] : misses[0])).ok, `자리1 ${i}`);
  }
  assert.equal(c.lastChance, true); assert.equal(c.over, false); assert.equal(subs.result(c), null);
  let v1 = subs.view(c, 1);
  assert.equal(v1.lastChance, true); assert.equal(v1.myTurn, true); assert.equal(subs.view(c, 0).myTurn, false);
  assert.ok(v1.myShips.every(sh => sh.sunk), '내 배는 다 가라앉음');
  assert.equal(v1.oppShips.filter(sh => sh.sunk).length, 4, '상대 배는 1칸 남음');
  assert.ok(fire(c, 1, ...targets[targets.length - 1]).ok);
  assert.deepEqual(subs.result(c), { winner: -1, score: [5, 5], unit: '척 격침', reason: '둘 다 14발 만에 다 가라앉혀서 비겼어요.' });
  // 같은 상황에서 마지막 한 발이 빗나가면 먼저 끝낸 쪽 승
  const d = playing(0);
  for (let i = 0; i < targets.length; i++) {
    fire(d, 0, ...targets[i]);
    if (d.lastChance) break;
    fire(d, 1, ...(i < targets.length - 1 ? targets[i] : misses[0]));
  }
  assert.ok(fire(d, 1, ...misses[1]).ok);
  assert.deepEqual(subs.result(d), { winner: 0, score: [5, 4], unit: '척 격침', reason: '14발 만에 먼저 다 가라앉혔고, 마지막 한 발이 빗나갔어요.' });
  const v = subs.view(d, 1);
  assert.equal(v.over, true); assert.equal(v.myTurn, false);
  assert.ok(v.oppShips.every(sh => Number.isInteger(sh.r)), '끝나면 상대 배 모두 공개');
  assert.equal(fire(d, 0, 7, 7).ok, false, '끝난 뒤엔 못 쏨');
});

test('이상한 요청은 err(던지지 않음), view는 상태를 못 건드림, 상태는 JSON 그대로', () => {
  const s = subs.create(seeded(3), 0);
  for (const bad of [null, undefined, 'x', 3, [], {}, { type: 7 }, { type: 'nope' }, { type: 'place' }, { type: 'place', ship: 5, r: 0, c: 0, dir: 'h' },
    { type: 'place', ship: 0, r: '0', c: 0, dir: 'h' }, { type: 'place', ship: 0, r: 0, c: 0, dir: 'd' }, { type: 'place', ship: 0, r: 0.5, c: 0, dir: 'h' },
    { type: 'place', ship: 0, r: 8, c: 0, dir: 'h' }, { type: 'fire', r: 0, c: 0 }]) {
    const r = act(s, 0, bad);
    assert.equal(r.ok, false, JSON.stringify(bad)); assert.equal(typeof r.error, 'string');
  }
  assert.equal(act(s, 2, { type: 'ready' }).ok, false, '없는 자리');
  const p = playing(0);
  for (const bad of [{ type: 'fire' }, { type: 'fire', r: -1, c: 0 }, { type: 'fire', r: 0, c: 8 }, { type: 'fire', r: '1', c: 1 }, { type: 'fire', r: [1], c: 1 }, { type: 'shuffle' }, { type: 'ready' }]) {
    assert.equal(act(p, 0, bad).ok, false, JSON.stringify(bad));
  }
  assert.deepEqual(p.shots, [[], []]);
  const v = subs.view(p, 0);
  v.myShips[0].r = 5; v.myShots.push({ r: 0, c: 0 });
  assert.equal(p.fleets[0][0].r, 0, 'view를 고쳐도 상태는 그대로');
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p, '상태는 JSON 그대로');
});

/** 화면 데이터만 보고 할 수 있는 행동 하나(무작위) */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'setup') {
    const x = rng();
    if (x < 0.25) return { type: 'shuffle' };
    if (x < 0.6) {
      const i = Math.floor(rng() * v.myShips.length), dir = rng() < 0.5 ? 'h' : 'v';
      const spots = [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (canPlace(v.myShips, i, r, c, dir)) spots.push([r, c]);
      if (spots.length) { const [r, c] = pick(rng, spots); return { type: 'place', ship: i, r, c, dir }; }
    }
    return { type: 'ready' };
  }
  // 쏘기: 아직 안 쏜 칸 중, 가라앉지 않은 맞음 옆 칸을 먼저(사람처럼)
  const shot = new Set(v.myShots.map(x => x.r * N + x.c)), open = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!shot.has(r * N + c)) open.push([r, c]);
  const sunkCells = new Set(v.oppShips.filter(sh => sh.sunk).flatMap(sh => cellsOf(sh).map(([r, c]) => r * N + c)));
  const near = open.filter(([r, c]) => v.myShots.some(x => x.res === 'hit' && !sunkCells.has(x.r * N + x.c) && Math.abs(x.r - r) + Math.abs(x.c - c) === 1));
  const [r, c] = near.length && rng() < 0.85 ? pick(rng, near) : pick(rng, open);
  return { type: 'fire', r, c };
}
/** 화면 상태(local)를 무작위로: 어긋난 선택·지난 조준도 섞는다 */
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.2) return {};
  if (x < 0.45) return { sel: Math.floor(rng() * 8) - 1 };
  if (x < 0.75) return { aim: { k: v.myShots.length, r: Math.floor(rng() * N), c: Math.floor(rng() * N) } };
  if (x < 0.9) return { aim: { k: v.myShots.length - 1, r: 0, c: 0 }, sel: 'a' };
  return { aim: 'x', sel: { i: 1 } };
}

test('배 찾기: 무작위로 끝까지 30판(Room 흐름, 두 자리 모두 배치, 예외·멈춤 없음, 숨김 유지, 화면도 매번 그림)', () => {
  const rng = seeded(2027);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, 'subs').ok);
  const ends = { hit: 0, first: 0, both: 0 };
  let shuffles = 0, places = 0;
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 400, '끝나지 않음');
      if (steps % 29 === 0) { room.restore(room.serialize()); room.join('B', 'tb'); }   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of rng() < 0.5 ? [0, 1] : [1, 0]) {
        if (room.phase !== 'playing') break;
        const v = views[seat].game;
        // 숨김: 가라앉지 않은 상대 배는 길이만, 맞음은 어느 배인지 없음
        for (const sh of v.oppShips) if (!sh.sunk) assert.deepEqual(Object.keys(sh).sort(), ['len', 'sunk']);
        for (const x of v.myShots) if (x.res !== 'sunk') assert.ok(!('len' in x) && !('ship' in x));
        assert.ok(legal(v.myShips));
        assert.equal(typeof render(v, C(seat, randomLocal(v, rng))), 'string');
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        if (a.type === 'shuffle') shuffles++;
        if (a.type === 'place') places++;
        moved = true;
      }
      assert.ok(moved, `아무도 할 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const res = room.result;
    assert.ok([0, 1, -1].includes(res.winner)); assert.equal(typeof res.reason, 'string');
    if (res.winner >= 0) assert.equal(res.score[res.winner], 5);
    ends[room.state.why]++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      assert.ok(v.oppShips.every(sh => Number.isInteger(sh.r)), '끝나면 공개');
      const h = render(v, C(seat, { sel: 1, aim: { k: v.myShots.length, r: 0, c: 0 } }));
      assert.ok(!h.includes('data-send') && !h.includes('data-local'), '끝나면 누를 곳 없음');
    }
  }
  assert.equal(ends.hit + ends.first + ends.both, 30);
  assert.ok(ends.hit > 0 && shuffles > 0 && places > 0, `${JSON.stringify(ends)} 섞기 ${shuffles} 옮기기 ${places}`);
});

test('화면: 배치(배 고르기 → 옮길 칸 점·밀기·돌리기, 섞기·시작), 시작 뒤엔 기다림, 어긋난 선택은 무시', () => {
  const s = subs.create(seeded(1), 0);
  s.fleets[0] = FLEET();
  let h = render(subs.view(s, 0), C(0));
  assert.ok(h.includes('subs-board') && h.includes('subs-big'));
  assert.equal(countOf(h, '"sel"'), 14, '배 칸마다 고르기');
  assert.ok(dec(h).includes('"type":"shuffle"') && dec(h).includes('"type":"ready"'));
  assert.ok(!dec(h).includes('"type":"place"'), '고르기 전엔 옮기기 없음');
  h = render(subs.view(s, 0), C(0, { sel: 4 }));
  assert.ok(h.includes('subs-sel') && h.includes('subs-spot'));
  assert.ok(dec(h).includes('"type":"place","ship":4,"r":6,"c":3,"dir":"v"'), '빈 칸(D7)으로 옮기기');
  assert.ok(dec(h).includes('"type":"place","ship":4,"r":5,"c":5,"dir":"v"'), '↑ 한 칸 밀기');
  assert.ok(dec(h).includes('"type":"place","ship":4,"r":6,"c":5,"dir":"h"'), '돌리기');
  assert.ok(h.includes('<button disabled aria-label="↓아래">'), '판 밖으로는 못 밂');
  for (const bad of [9, -1, '1', null, { i: 1 }]) assert.ok(!dec(render(subs.view(s, 0), C(0, { sel: bad }))).includes('"type":"place"'), `선택 ${JSON.stringify(bad)} 무시`);
  act(s, 0, { type: 'ready' });
  h = render(subs.view(s, 0), C(0, { sel: 4 }));
  assert.ok(!h.includes('data-send') && !h.includes('data-local'), '시작 뒤엔 못 고침');
  assert.ok(h.includes('상대가 배를 놓는 중'));
  const h1 = render(subs.view(s, 1), C(1));
  assert.ok(h1.includes('준비 끝') && dec(h1).includes('"type":"ready"'), '상대는 아직 배치');
});

test('화면: 쏘기(칸 → 조준 → 쏘기), 내 차례 아니면 누를 곳 없음, 쏜 자리·격침·마지막 발 표시, 이름은 esc', () => {
  const s = playing(0);
  let h = render(subs.view(s, 0), C(0));
  assert.equal(countOf(h, '"aim"'), 64, '상대 바다 64칸 모두 조준 가능');
  assert.ok(h.includes('쏠 칸을 고르세요') && !dec(h).includes('"type":"fire"'));
  h = render(subs.view(s, 0), C(0, { aim: { k: 0, r: 6, c: 5 } }));
  assert.equal(countOf(h, '"type":"fire","r":6,"c":5'), 2, '조준한 칸 + 쏘기 버튼');
  assert.ok(h.includes('F7 쏘기') && h.includes('subs-aim'));
  assert.ok(!dec(render(subs.view(s, 0), C(0, { aim: { k: 3, r: 6, c: 5 } }))).includes('"type":"fire"'), '다른 발 번호의 조준은 무시');
  assert.equal(countOf(render(subs.view(s, 1), C(1, { aim: { k: 0, r: 1, c: 1 } })), 'data-'), 0, '상대 차례엔 누를 곳 없음');
  fire(s, 0, 6, 5);
  h = render(subs.view(s, 0), C(0, { aim: { k: 0, r: 6, c: 5 } }));
  assert.ok(!dec(h).includes('"type":"fire"'), '쏜 뒤엔 조준 무시');
  assert.ok(h.includes('F7') && h.includes('맞았어요') && h.includes('subs-lastshot'));
  fire(s, 1, 0, 7);
  h = render(subs.view(s, 0), C(0));
  assert.equal(countOf(h, '"aim"'), 63, '쏜 칸은 빼고');
  assert.ok(h.includes('빗나갔어요') && h.includes('subs-dot'));
  fire(s, 0, 7, 5);
  h = render(subs.view(s, 1), C(1));
  assert.ok(h.includes('내 2칸 배가 가라앉았어요') && h.includes('subs-sunk') && h.includes('subs-fl-sunk'));
  h = render(subs.view(s, 0), C(0));
  assert.ok(h.includes('subs-ship subs-v subs-head subs-sunk'), '격침된 상대 배는 모양 공개');
  const n = subs.create(seeded(2), 0);
  assert.ok(!render(subs.view(n, 0), { ...C(0), meName: '<b>x' }).includes('<b>x'), '이름은 esc');
  assert.equal(typeof render(subs.view(n, 0), { me: 0, meName: 'a', oppName: 'b' }), 'string', 'local 없어도');
});
