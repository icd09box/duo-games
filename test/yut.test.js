// 눈치 윷놀이 규칙·화면 검증: 윷판 길 표, 이동(지름길·바깥길·가운데·백도·도착), 던지기 결과, 업기·잡기·한 번 더,
// 동시에 면 내기와 숨김 정보, 120번 비김, 이상한 요청, 무작위 30판(Room 흐름), 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import yut, { POS, LANES, ROUTE, BACK, START, OUT, CENTER, MAX_THROWS, dest, rollOf, movesFor } from '../js/games/yut.js';
import render from '../js/ui/board/yut.js';

// index.js에 아직 연결 전이어도 Room으로 돌릴 수 있게 테스트 안에서만 끼워 넣는다
if (!Object.hasOwn(GAMES, 'yut')) GAMES.yut = yut;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const C = (me, local = {}) => ({ me, meName: '나나', oppName: '너너', local });
const dec = h => h.replaceAll('&quot;', '"');
const countOf = (h, sub) => dec(h).split(sub).length - 1;
const T = true, F = false;
// 원하는 결과가 나오는 두 사람의 면 [자리0, 자리1] (자리마다 [백도 가락, 보통 가락]이 배인지)
const FACES = {
  모: [[F, F], [F, F]], 도: [[F, T], [F, F]], 백도: [[T, F], [F, F]],
  개: [[F, T], [F, T]], 걸: [[T, T], [F, T]], 윷: [[T, T], [T, T]],
};
/** 두 자리가 차례로 면을 내서 name 결과를 낸다 */
function roll(s, name) {
  const [a, b] = FACES[name];
  assert.ok(yut.act(s, 0, { type: 'throw', flat: a }).ok, `${name}: 자리0 내기`);
  assert.ok(yut.act(s, 1, { type: 'throw', flat: b }).ok, `${name}: 자리1 내기`);
}
/** 말 위치를 직접 정한 상태 */
function at(p0, p1, turn = 0) {
  const s = yut.create(Math.random, turn);
  s.pcs = [p0.slice(), p1.slice()];
  return s;
}

test('윷판 표: 점 29개(겹침 없음), 길 표는 판 위 점만 쓰고 끝은 도착점, 모든 점에서 끝까지 갈 수 있음', () => {
  assert.equal(POS.length, 29); assert.equal(new Set(POS.map(String)).size, 29);
  assert.equal(BACK.length, 29); assert.equal(ROUTE.length, 29);
  for (const lane of Object.values(LANES)) {
    assert.equal(lane[lane.length - 1], 0, '길 끝은 도착점');
    lane.forEach(p => assert.ok(Number.isInteger(p) && p >= 0 && p < 29));
  }
  // 길 위 이웃 두 점은 판 그림에서 한 칸 거리(바깥 6, 대각선 5·5 → √50)
  const d2 = (p, q) => (POS[p][0] - POS[q][0]) ** 2 + (POS[p][1] - POS[q][1]) ** 2;
  for (const lane of Object.values(LANES)) for (let i = 1; i < lane.length; i++) assert.ok([36, 50].includes(d2(lane[i - 1], lane[i])), `${lane[i - 1]}-${lane[i]}`);
  for (let p = 1; p < 29; p++) {
    assert.equal(ROUTE[p][0], p);
    assert.ok(ROUTE[p].length >= 2 && ROUTE[p].length <= 20);
  }
  // 대각선 9점 + 바깥 20점이 모두 어떤 길에 들어 있음
  const used = new Set(Object.values(LANES).flat());
  for (let p = 0; p < 29; p++) assert.ok(used.has(p), `${p} 빠짐`);
});

test('이동: 출발 → 바깥길, 모서리(5·10)에 멈추면 지름길, 지나가기만 하면 바깥길', () => {
  assert.equal(dest(START, 1), 1); assert.equal(dest(START, 5), 5, '처음 모 → 오른쪽 위 모서리');
  // 오른쪽 위 모서리(5)에 멈춰 있던 말
  assert.equal(dest(5, 1), 20); assert.equal(dest(5, 2), 21); assert.equal(dest(5, 3), CENTER);
  assert.equal(dest(5, 4), 23, '가운데를 지나치면 왼쪽 아래 모서리 쪽'); assert.equal(dest(5, 5), 24);
  // 모서리를 지나가기만 하면 바깥길
  assert.equal(dest(3, 3), 6); assert.equal(dest(4, 2), 6); assert.equal(dest(1, 5), 6); assert.equal(dest(2, 3), 5, '딱 멈추면 모서리');
  // 왼쪽 위 모서리(10)
  assert.equal(dest(10, 1), 25); assert.equal(dest(10, 2), 26); assert.equal(dest(10, 3), CENTER);
  assert.equal(dest(10, 4), 27, '뒷모 지름길은 가운데를 지나 도착점 쪽'); assert.equal(dest(10, 5), 28);
  assert.equal(dest(8, 3), 11, '10을 지나가면 바깥길'); assert.equal(dest(9, 1), 10);
  // 왼쪽 아래 모서리(15)는 들어오는 지름길만 있고 나가는 길은 바깥길
  assert.equal(dest(15, 1), 16); assert.equal(dest(14, 2), 16); assert.equal(dest(24, 1), 15); assert.equal(dest(24, 2), 16);
});

test('이동: 가운데에 멈추면 도착 쪽, 지름길에서 가운데를 지나치면 그 대각선 그대로, 도착점에 닿거나 지나가면 남', () => {
  assert.equal(dest(CENTER, 1), 27); assert.equal(dest(CENTER, 2), 28);
  assert.equal(dest(CENTER, 3), OUT, '가운데에서 걸 = 도착점에 닿음 → 남'); assert.equal(dest(CENTER, 5), OUT);
  assert.equal(dest(20, 2), CENTER); assert.equal(dest(20, 3), 23, '모 지름길에서 가운데를 지나치면 왼쪽 아래로');
  assert.equal(dest(21, 5), 16);
  assert.equal(dest(25, 3), 27, '뒷모 지름길에서 가운데를 지나치면 도착 쪽'); assert.equal(dest(26, 2), 27);
  assert.equal(dest(27, 1), 28); assert.equal(dest(27, 2), OUT); assert.equal(dest(28, 1), OUT);
  assert.equal(dest(19, 1), OUT, '도착점에 딱 닿아도 남'); assert.equal(dest(18, 5), OUT, '지나가도 남');
  assert.equal(dest(14, 5), 19, '아직 못 남'); assert.equal(dest(16, 3), 19); assert.equal(dest(16, 4), OUT);
  // 가장 빠른 길: 모 → 걸(가운데) → 걸(남) = 3번
  let p = dest(START, 5); p = dest(p, 3); assert.equal(p, CENTER); assert.equal(dest(p, 3), OUT);
  // 바깥만 돌면 20칸
  assert.equal(dest(START, 4), 4); assert.equal(dest(19, 1), OUT);
});

test('이동: 백도는 1칸 뒤로(첫 칸이면 출발로, 가운데는 26, 왼쪽 아래 모서리는 14), 모서리·가운데로 물러나면 그다음엔 지름길', () => {
  assert.equal(dest(3, -1), 2); assert.equal(dest(1, -1), START); assert.equal(dest(5, -1), 4);
  assert.equal(dest(6, -1), 5); assert.equal(dest(5, 1), 20, '물러나 멈춘 모서리에서 지름길');
  assert.equal(dest(20, -1), 5); assert.equal(dest(21, -1), 20); assert.equal(dest(CENTER, -1), 26);
  assert.equal(dest(23, -1), CENTER); assert.equal(dest(24, -1), 23); assert.equal(dest(15, -1), 14);
  assert.equal(dest(25, -1), 10); assert.equal(dest(26, -1), 25); assert.equal(dest(27, -1), CENTER); assert.equal(dest(28, -1), 27);
  assert.equal(dest(START, -1), START);
  // 백도 표는 한 칸 거리(판 위 이웃)로만 물러남
  const d2 = (p, q) => (POS[p][0] - POS[q][0]) ** 2 + (POS[p][1] - POS[q][1]) ** 2;
  for (let p = 2; p < 29; p++) assert.ok([36, 50].includes(d2(p, BACK[p])), `${p} → ${BACK[p]}`);
});

test('던지기 결과: 4가락의 배 개수 0 모·1 도·2 개·3 걸·4 윷, 배 1개가 백도 가락이면 백도(누구 가락이든)', () => {
  const r = (a, b) => rollOf([a, b]);
  assert.deepEqual(r([F, F], [F, F]), { name: '모', steps: 5, extra: true });
  assert.deepEqual(r([F, T], [F, F]), { name: '도', steps: 1, extra: false });
  assert.deepEqual(r([F, F], [F, T]), { name: '도', steps: 1, extra: false });
  assert.deepEqual(r([T, F], [F, F]), { name: '백도', steps: -1, extra: false });
  assert.deepEqual(r([F, F], [T, F]), { name: '백도', steps: -1, extra: false }, '상대 백도 가락도 백도');
  assert.equal(r([T, F], [T, F]).name, '개', '백도 가락 둘이 배면 그냥 개');
  assert.equal(r([T, T], [F, F]).name, '개');
  assert.equal(r([T, T], [T, F]).name, '걸');
  assert.deepEqual(r([T, T], [T, T]), { name: '윷', steps: 4, extra: true });
  for (const [name, faces] of Object.entries(FACES)) assert.equal(rollOf(faces).name, name);
});

test('동시에 내기: 둘 다 myTurn, 먼저 낸 쪽은 기다림, 낸 면은 공개 전까지 상대 view에 안 나옴, 둘 다 내면 공개', () => {
  const s = yut.create(Math.random, 1);
  assert.equal(yut.view(s, 0).myTurn, true); assert.equal(yut.view(s, 1).myTurn, true);
  assert.equal(yut.view(s, 1).iMove, true); assert.equal(yut.view(s, 0).iMove, false);
  assert.equal(yut.act(s, 1, { type: 'move', from: START }).ok, false, '면 고르기 중엔 옮기기 불가');
  assert.ok(yut.act(s, 0, { type: 'throw', flat: [T, F] }).ok);
  assert.equal(yut.act(s, 0, { type: 'throw', flat: [F, F] }).ok, false, '한 번만 냄');
  const v0 = yut.view(s, 0), v1 = yut.view(s, 1);
  assert.equal(v0.myTurn, false); assert.deepEqual(v0.myPick, [T, F]); assert.equal(v0.oppPicked, false);
  assert.equal(v1.myTurn, true); assert.equal(v1.myPick, null); assert.equal(v1.oppPicked, true);
  // 상대가 무엇을 냈든 내 view는 똑같다(숨김 정보가 데이터에 없음)
  const s2 = yut.create(Math.random, 1);
  yut.act(s2, 0, { type: 'throw', flat: [F, T] });
  assert.equal(JSON.stringify(yut.view(s2, 1)), JSON.stringify(v1));
  assert.ok(!JSON.stringify(v1).includes('true,false'), '상대 면 배열이 안 보임');
  // 공개: 백도 가락만 배 → 백도인데 판 위에 말이 없어 넘어감 → 차례가 자리0으로
  assert.ok(yut.act(s, 1, { type: 'throw', flat: [F, F] }).ok);
  const after = yut.view(s, 1);
  assert.equal(after.stage, 'throw'); assert.equal(after.throwNo, 2); assert.equal(after.iMove, false);
  assert.equal(after.last.name, '백도'); assert.equal(after.last.pass, true); assert.equal(after.last.mine, true);
  assert.deepEqual(after.last.sticks, { mine: [F, F], opp: [T, F] }, '공개 뒤엔 상대 면도 보임');
  assert.deepEqual(s.pcs, [[START, START], [START, START]]);
});

test('말 하나만 움직일 수 있으면 자동, 윷·모는 한 번 더(차례 유지), 도·개·걸은 차례 넘김', () => {
  const s = yut.create(Math.random, 0);
  roll(s, '모');
  assert.deepEqual(s.pcs[0], [5, START]); assert.equal(s.turn, 0, '모 → 한 번 더'); assert.equal(s.stage, 'throw');
  assert.equal(yut.view(s, 0).last.auto, true); assert.equal(yut.view(s, 0).last.extra, true);
  roll(s, '걸');                                   // 대기 말·5의 말 → 고르기
  assert.equal(s.stage, 'move');
  const v = yut.view(s, 0);
  assert.equal(v.myTurn, true); assert.equal(yut.view(s, 1).myTurn, false); assert.deepEqual(yut.view(s, 1).options, []);
  assert.deepEqual(v.options.map(o => [o.from, o.to]).sort((a, b) => a[0] - b[0]), [[START, 3], [5, CENTER]]);
  assert.equal(v.roll.name, '걸'); assert.equal(v.roll.steps, 3);
  assert.equal(yut.act(s, 1, { type: 'move', from: START }).ok, false, '옮기는 사람만');
  assert.equal(yut.act(s, 0, { type: 'throw', flat: [F, F] }).ok, false, '옮기기 중엔 못 냄');
  assert.equal(yut.act(s, 0, { type: 'move', from: 7 }).ok, false, '말 없는 점');
  assert.ok(yut.act(s, 0, { type: 'move', from: 5 }).ok);
  assert.deepEqual(s.pcs[0], [CENTER, START]); assert.equal(s.turn, 1, '걸 → 차례 넘김');
  roll(s, '윷'); assert.deepEqual(s.pcs[1], [4, START]); assert.equal(s.turn, 1, '윷 → 한 번 더');
  roll(s, '도');                                   // 자리1: 대기 말·4의 말 → 고르기
  assert.ok(yut.act(s, 1, { type: 'move', from: 4 }).ok);
  assert.deepEqual(s.pcs[1], [5, START], '4에서 도 → 모서리에 멈춤'); assert.equal(s.turn, 0);
  roll(s, '걸');                                   // 자리0: 가운데에서 걸 → 남
  assert.ok(yut.act(s, 0, { type: 'move', from: CENTER }).ok);
  assert.deepEqual(s.pcs[0], [OUT, START]); assert.equal(yut.result(s), null, '하나만 나면 아직');
});

test('업기: 내 말 칸에 멈추면 업혀서 같이 다님(한 묶음이라 자동), 출발 전 말은 하나씩 나옴', () => {
  const s = at([3, 1], [START, START]);
  roll(s, '개');
  const opts = yut.view(s, 0).options;
  assert.deepEqual(opts.find(o => o.from === 1), { from: 1, to: 3, pieces: [1], cap: 0, stack: true });
  assert.ok(yut.act(s, 0, { type: 'move', from: 1 }).ok);
  assert.deepEqual(s.pcs[0], [3, 3]); assert.equal(yut.view(s, 0).last.stack, true);
  s.turn = 0;
  roll(s, '개');                                   // 업힌 두 말은 한 묶음 → 자동으로 같이
  assert.deepEqual(s.pcs[0], [5, 5]); assert.equal(yut.view(s, 0).last.moved, 2);
  s.turn = 0; roll(s, '도');
  assert.deepEqual(s.pcs[0], [20, 20], '업힌 채 모서리 지름길');
  // 출발 전 말 둘은 업히지 않고 하나만 나옴
  const t = yut.create(Math.random, 0);
  assert.deepEqual(movesFor(t.pcs, 0, 2), [{ from: START, to: 2, pieces: [0], cap: 0, stack: false }]);
  // 업힌 말이 함께 나면 이김
  const w = at([28, 28], [START, 3]);
  roll(w, '도');
  assert.deepEqual(w.pcs[0], [OUT, OUT]);
  assert.deepEqual(yut.result(w), { winner: 0, score: [2, 0], unit: '나간 말', reason: '말 2개를 먼저 내보냈어요.' });
});

test('잡기: 상대 말 칸에 멈추면 그 말(업힌 것 모두)을 출발로 + 한 번 더, 지나가기만 하면 안 잡음', () => {
  const s = at([2, START], [4, START], 0);
  roll(s, '개');
  assert.equal(yut.view(s, 0).options.find(o => o.from === 2).cap, 1);
  assert.ok(yut.act(s, 0, { type: 'move', from: 2 }).ok);
  assert.deepEqual(s.pcs[0], [4, START]); assert.deepEqual(s.pcs[1], [START, START]);
  assert.equal(s.turn, 0, '잡으면 한 번 더'); assert.equal(yut.view(s, 1).last.cap, 1); assert.equal(yut.view(s, 1).last.mine, false);

  const u = at([1, OUT], [3, 3], 0);               // 업힌 상대 말 둘을 한 번에
  roll(u, '개');
  assert.deepEqual(u.pcs[1], [START, START]); assert.equal(u.turn, 0);

  const p = at([1, OUT], [3, START], 0);           // 지나가기만
  roll(p, '걸');
  assert.deepEqual(p.pcs, [[4, OUT], [3, START]]); assert.equal(p.turn, 1);

  const y = at([1, OUT], [5, START], 0);           // 윷으로 잡아도 한 번 더는 한 번만
  roll(y, '윷');
  assert.deepEqual(y.pcs[1], [START, START]); assert.equal(y.turn, 0); assert.equal(y.stage, 'throw');
  // 상대 대기 말(출발 전)은 판 위가 아니라서 안 잡힘
  const z = at([1, OUT], [START, START], 0);
  roll(z, '백도');
  assert.deepEqual(z.pcs, [[START, OUT], [START, START]]); assert.equal(z.turn, 1, '백도로 출발로 돌아감');
});

test('백도: 판 위 말만 뒤로(대기 말은 못 고름), 말이 없으면 넘어감, 백도로도 잡음', () => {
  const s = at([3, START], [START, START], 0);
  roll(s, '백도');                                 // 판 위 말 하나뿐 → 자동
  assert.deepEqual(s.pcs[0], [2, START]); assert.equal(s.turn, 1);
  const t = at([3, 6], [START, START], 0);
  roll(t, '백도');
  assert.deepEqual(yut.view(t, 0).options.map(o => [o.from, o.to]), [[3, 2], [6, 5]]);
  assert.equal(yut.act(t, 0, { type: 'move', from: START }).ok, false);
  assert.ok(yut.act(t, 0, { type: 'move', from: 6 }).ok);
  assert.deepEqual(t.pcs[0], [3, 5]);
  const c = at([3, START], [2, START], 0);         // 백도로 잡기 → 한 번 더
  roll(c, '백도');
  assert.deepEqual(c.pcs, [[2, START], [START, START]]); assert.equal(c.turn, 0);
  const n = at([START, OUT], [9, START], 0);       // 판 위에 내 말이 없음
  roll(n, '백도');
  assert.deepEqual(n.pcs, [[START, OUT], [9, START]]); assert.equal(n.turn, 1);
  assert.equal(yut.view(n, 0).last.pass, true); assert.equal(n.log.length, 1);
});

test(`던지기 ${MAX_THROWS}번 안에 못 끝나면 비김, 끝난 뒤엔 아무것도 못 함`, () => {
  const s = at([3, OUT], [7, START], 0);
  s.throws = MAX_THROWS - 1;
  roll(s, '도');
  assert.equal(s.over, true);
  assert.deepEqual(yut.result(s), { winner: -1, score: [1, 0], unit: '나간 말', reason: `던지기 ${MAX_THROWS}번 안에 승부가 안 나서 비겼어요.` });
  const v = yut.view(s, 0);
  assert.equal(v.over, true); assert.equal(v.myTurn, false); assert.equal(v.stage, 'over'); assert.equal(v.throwNo, MAX_THROWS);
  assert.equal(yut.act(s, 0, { type: 'throw', flat: [F, F] }).ok, false);
  // 마지막 던지기로 이기면 이긴 게 먼저
  const w = at([19, OUT], [7, START], 0);
  w.throws = MAX_THROWS - 1;
  roll(w, '도');
  assert.equal(yut.result(w).winner, 0);
});

test('이상한 요청·차례 아닌 사람은 err(던지지 않음), view는 상태를 못 건드림, 상태는 JSON 그대로', () => {
  const s = yut.create(Math.random, 0);
  for (const bad of [null, undefined, 'x', 3, [], {}, { type: 7 }, { type: 'nope' }, { type: 'throw' }, { type: 'throw', flat: [1, 0] }, { type: 'throw', flat: [T] },
    { type: 'throw', flat: [T, F, T] }, { type: 'throw', flat: 'TF' }, { type: 'throw', flat: { 0: T, 1: F, length: 2 } }, { type: 'throw', flat: [null, F] }, { type: 'move', from: START }]) {
    const r = yut.act(s, 0, bad);
    assert.equal(r.ok, false, JSON.stringify(bad)); assert.equal(typeof r.error, 'string');
  }
  assert.equal(yut.act(s, 2, { type: 'throw', flat: [F, F] }).ok, false, '없는 자리');
  assert.deepEqual(s.picks, [null, null]);
  const m = at([3, 6], [START, START], 0);
  roll(m, '개');
  for (const bad of [{ type: 'move' }, { type: 'move', from: '3' }, { type: 'move', from: 3.5 }, { type: 'move', from: -2 }, { type: 'move', from: 29 }, { type: 'move', from: 4 }, { type: 'move', from: START }, { type: 'move', from: [3] }]) {
    assert.equal(yut.act(m, 0, bad).ok, false, JSON.stringify(bad));
  }
  const v = yut.view(m, 0);
  v.mine[0] = 99; v.options.length = 0; v.options = null;
  assert.equal(m.pcs[0][0], 3, 'view를 고쳐도 상태는 그대로');
  assert.equal(yut.view(m, 0).options.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m, '상태는 JSON 그대로');
});

/** 화면 데이터만 보고 할 수 있는 행동 하나(무작위) */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'throw') return { type: 'throw', flat: [rng() < 0.5, rng() < 0.5] };
  if (v.stage === 'move') return { type: 'move', from: pick(rng, v.options).from };
  return null;
}
/** 화면 상태(local)를 무작위로: 어긋난 선택·지난 던지기의 면도 섞는다 */
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.25) return {};
  if (x < 0.5) return { sel: Math.floor(rng() * 31) - 2 };
  if (x < 0.7 && v.options.length) return { sel: pick(rng, v.options).from };
  if (x < 0.85) return { yp: { n: v.throwNo, f: [rng() < 0.5, rng() < 0.5] } };
  return { yp: { n: v.throwNo - 1, f: 'xx' }, sel: 'a' };
}

test('눈치 윷놀이: 무작위로 끝까지 30판(Room 흐름, 두 자리 모두 내기, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  const rng = seeded(2026);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, 'yut').ok);
  const ends = { win: 0, draw: 0 };
  let caps = 0, backs = 0, passes = 0, moveStages = 0;
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 2000, '끝나지 않음');
      if (steps % 23 === 0) { room.restore(room.serialize()); room.join('B', 'tb'); }   // 방장 새로고침 흉내
      assert.deepEqual(JSON.parse(JSON.stringify(room.state)), room.state, '상태는 JSON만');
      let moved = false;
      for (const seat of rng() < 0.5 ? [0, 1] : [1, 0]) {
        if (room.phase !== 'playing') break;
        const v = views[seat].game;
        if (v.stage === 'throw' && !v.myPick) {
          // 상대가 이미 냈어도 내 view엔 상대 면이 없다
          assert.equal(v.oppPicked, !!room.state.picks[1 - seat]);
          assert.ok(!('picks' in v));
        }
        if (v.stage === 'move') { moveStages += v.myTurn ? 1 : 0; assert.ok(v.myTurn ? v.options.length >= 2 : v.options.length === 0); }
        assert.equal(typeof render(v, C(seat, randomLocal(v, rng))), 'string');
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true;
      }
      assert.ok(moved, `아무도 할 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const res = room.result;
    assert.ok([0, 1, -1].includes(res.winner)); assert.equal(typeof res.reason, 'string');
    if (res.winner === -1) ends.draw++; else { ends.win++; assert.equal(res.score[res.winner], 2); }
    for (const e of room.state.log) { caps += e.cap; backs += e.name === '백도' ? 1 : 0; passes += e.pass ? 1 : 0; }
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      const h = render(v, C(seat, { sel: 3, yp: { n: v.throwNo, f: [T, T] } }));
      assert.ok(!h.includes('data-send') && !h.includes('data-local'), '끝나면 누를 곳 없음');
    }
  }
  assert.equal(ends.win + ends.draw, 30);
  assert.ok(ends.win > 0, '이기는 판이 있음');
  assert.ok(caps > 0 && backs > 0 && passes > 0 && moveStages > 0, `잡기 ${caps} · 백도 ${backs} · 넘어감 ${passes} · 고르기 ${moveStages}`);
});

test('화면: 면 고르기(가락 두 개·내기·결과 미리보기) → 낸 뒤 기다림, 지난 던지기 번호의 면은 무시', () => {
  const s = yut.create(Math.random, 0);
  let h = render(yut.view(s, 0), C(0));
  assert.ok(h.includes('yut-board') && h.includes('<svg') && h.includes('<line'));
  assert.equal(countOf(h, '"yp"'), 2, '가락 두 개를 눌러 바꿈');
  assert.ok(dec(h).includes('"type":"throw","flat":[false,false]'), '처음은 등·등');
  assert.ok(h.includes('큰 수가'));
  assert.ok(render(yut.view(s, 1), C(1)).includes('작은 수나 백도'));
  h = render(yut.view(s, 0), C(0, { yp: { n: 1, f: [T, F] } }));
  assert.ok(dec(h).includes('"type":"throw","flat":[true,false]'));
  assert.ok(h.includes('<b>백도</b>'), '상대 등·등이면 백도 미리보기');
  h = render(yut.view(s, 0), C(0, { yp: { n: 7, f: [T, T] } }));
  assert.ok(dec(h).includes('"flat":[false,false]'), '다른 던지기 번호의 면은 무시');
  h = render(yut.view(s, 0), C(0, { yp: { n: 1, f: 'xx' } }));
  assert.ok(dec(h).includes('"flat":[false,false]'), '이상한 값은 무시');
  yut.act(s, 0, { type: 'throw', flat: [T, F] });
  h = render(yut.view(s, 0), C(0));
  assert.ok(!h.includes('"type":"throw"') && !dec(h).includes('"type":"throw"'), '낸 뒤엔 내기 버튼 없음');
  assert.ok(h.includes('상대가 면을 고르는 중'));
  const h1 = render(yut.view(s, 1), C(1));
  assert.ok(h1.includes('냈어요') && dec(h1).includes('"type":"throw"'), '상대는 아직 낼 수 있음');
});

test('화면: 말 고르기(고른 말 → 도착 칸·버튼), 어긋난 선택은 무시, 나기·출발로, 이름은 esc', () => {
  const s = at([3, START], [5, START], 0);
  roll(s, '개');
  let h = render(yut.view(s, 0), C(0));
  assert.equal(countOf(h, '"sel"'), 2 + 2, '판 위 말·대기 말 + 버튼 두 개');
  assert.equal(countOf(h, '"$sel"'), 0, '고르기 전엔 보낼 곳 없음');
  assert.ok(h.includes('먼저 말을 고르세요'));
  h = render(yut.view(s, 0), C(0, { sel: 3 }));
  assert.ok(h.includes('class="yut-pt sel"'), '고른 말 표시');
  assert.ok(h.includes('class="yut-pt big can"'), '도착 칸(5, 상대 말) 표시');
  assert.equal(countOf(h, '"$sel"'), 2, '도착 칸(5, 상대 말) + 옮기기 버튼');
  assert.ok(h.includes('잡기 1개'));
  h = render(yut.view(s, 0), C(0, { sel: START }));
  assert.equal(countOf(h, '"$sel"'), 2); assert.ok(h.includes('yut-wait sel'));
  for (const bad of [9, 5, -2, '3', null, { x: 1 }]) assert.equal(countOf(render(yut.view(s, 0), C(0, { sel: bad })), '"$sel"'), 0, `선택 ${JSON.stringify(bad)} 무시`);
  h = render(yut.view(s, 1), C(1, { sel: 5 }));
  assert.ok(!h.includes('data-send') && h.includes('상대가 옮길 말을 고르는 중'));

  const o = at([19, 2], [START, START], 0);        // 나기
  roll(o, '도');
  h = render(yut.view(o, 0), C(0, { sel: 19 }));
  assert.ok(h.includes('여기로 나기')); assert.ok(h.includes('나기 옮기기'));
  const b = at([1, 4], [START, START], 0);         // 백도로 출발로
  roll(b, '백도');
  h = render(yut.view(b, 0), C(0, { sel: 1 }));
  assert.ok(h.includes('출발로')); assert.ok(h.includes('yut-wait back'));

  const n = yut.create(Math.random, 0);
  assert.ok(!render(yut.view(n, 0), { ...C(0), meName: '<b>x' }).includes('<b>x'), '이름은 esc');
  assert.equal(typeof render(yut.view(n, 0), { me: 0, meName: 'a', oppName: 'b' }), 'string', 'local 없어도');
});
