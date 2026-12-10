// 거짓말 주사위: 시작, 부름 순서(개수·눈, 1은 와일드, 1로 갈 때 절반 올림, 1에서 나올 때 두 배+1, 판 위 주사위 수 상한),
// "거짓말!" 판정(1 와일드 셈·같으면 외친 사람이 짐·1을 부르면 1만 셈), 진 사람이 다음 판 먼저, 주사위를 다 잃으면 끝,
// 숨김 정보(상대 주사위가 공개 전엔 화면 데이터에 없음), 저장·복원, 무작위로 끝까지 30판(방을 거쳐, 화면 버튼으로도), 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { minCount, minList, nextBid, countFace, bidText } from '../js/games/liardice.js';
import render from '../js/ui/board/liardice.js';

if (!Object.hasOwn(GAMES, G.id)) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const R = seeded(999);   // act에 넘길 rng(새 판 굴리기)
const ok = (s, seat, a) => { const r = G.act(s, seat, a, R); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a, R); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); return r.error; };
const bid = (n, face) => ({ type: 'bid', n, face });
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** 화면 HTML에서 누를 수 있는 것(disabled 제외) */
function clickables(html) {
  const out = [];
  for (const m of html.matchAll(/<[a-z]+\b([^>]*)>/g)) {
    const attrs = m[1];
    if (/\sdisabled(\s|$)/.test(attrs)) continue;
    const d = attrs.match(/data-(send|local|send-local)='([^']*)'/);
    if (d) out.push({ kind: d[1] === 'send-local' ? 'sendLocal' : d[1], a: JSON.parse(unesc(d[2])) });
  }
  return out;
}
const sends = html => clickables(html).filter(x => x.kind === 'send').map(x => x.a);
/** 주사위를 정해 둔 상태 */
function setup(d0, d1, turn = 0) {
  const s = G.create(seeded(1), turn);
  s.dice = [d0.slice(), d1.slice()]; s.count = [d0.length, d1.length];
  return s;
}

test('거짓말 주사위: 시작은 각자 5개, 먼저 부르는 사람 = first, 첫 부름은 아무 눈이나 1개부터', () => {
  for (const first of [0, 1]) {
    const s = G.create(seeded(3 + first), first);
    assert.deepEqual(s.count, [5, 5]);
    for (const d of s.dice) { assert.equal(d.length, 5); assert.ok(d.every(x => Number.isInteger(x) && x >= 1 && x <= 6)); }
    const v = G.view(s, first), w = G.view(s, 1 - first);
    assert.equal(v.myTurn, true); assert.equal(w.myTurn, false); assert.equal(v.over, false);
    assert.equal(v.iStarted, true); assert.equal(w.iStarted, false);
    assert.deepEqual(v.myDice, s.dice[first]); assert.equal(v.oppDice, null); assert.equal(v.oppCount, 5); assert.equal(v.total, 10);
    assert.equal(v.bid, null); assert.deepEqual(v.bids, []); assert.deepEqual(v.rounds, []);
    assert.deepEqual(v.minFor, [1, 1, 1, 1, 1, 1]); assert.deepEqual(v.minBid, { n: 1, face: 2 });
    assert.equal(v.canLiar, false, '부른 게 없으면 거짓말 못 외침'); assert.equal(v.round, 1);
    assert.equal(G.result(s), null);
  }
  // 굴린 눈이 고르게 나오는지(rng만 씀)
  const seen = new Set();
  for (let k = 1; k < 40; k++) G.create(seeded(k), 0).dice.flat().forEach(x => seen.add(x));
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6]);
});

test('거짓말 주사위: 부름 순서 계산(minCount) — 개수·눈, 1로 갈 때 절반 올림, 1에서 나올 때 두 배+1, 상한', () => {
  const T = 10;
  assert.equal(minCount(null, 1, T), 1); assert.equal(minCount(null, 6, T), 1);
  // 1이 아닌 눈끼리: 개수가 같으면 눈이 커야, 아니면 개수 +1
  assert.equal(minCount({ n: 3, face: 4 }, 5, T), 3);
  assert.equal(minCount({ n: 3, face: 4 }, 4, T), 4);
  assert.equal(minCount({ n: 3, face: 4 }, 2, T), 4);
  // 1로 갈 때: 절반(올림)까지 낮춰도 됨
  assert.equal(minCount({ n: 5, face: 4 }, 1, T), 3);
  assert.equal(minCount({ n: 4, face: 6 }, 1, T), 2);
  assert.equal(minCount({ n: 1, face: 2 }, 1, T), 1);
  assert.equal(minCount({ n: 7, face: 3 }, 1, T), 4);
  // 1에서: 1은 개수 +1, 다른 눈은 두 배 + 1
  assert.equal(minCount({ n: 3, face: 1 }, 1, T), 4);
  assert.equal(minCount({ n: 3, face: 1 }, 2, T), 7);
  assert.equal(minCount({ n: 3, face: 1 }, 6, T), 7);
  assert.equal(minCount({ n: 5, face: 1 }, 6, T), null, '11개는 판 위 10개를 넘음');
  // 상한: 판 위 주사위 수
  assert.equal(minCount({ n: 10, face: 6 }, 6, T), null);
  assert.equal(minCount({ n: 10, face: 5 }, 6, T), 10);
  assert.equal(minCount({ n: 10, face: 1 }, 1, T), null);
  assert.equal(minCount({ n: 10, face: 6 }, 1, T), 5);
  assert.deepEqual(minList({ n: 5, face: 5 }, T), [3, 6, 6, 6, 6, 5]);
  assert.deepEqual(minList({ n: 4, face: 1 }, T), [5, 9, 9, 9, 9, 9]);
  assert.deepEqual(nextBid({ n: 5, face: 5 }, T), { n: 5, face: 6 });
  assert.deepEqual(nextBid({ n: 4, face: 1 }, T), { n: 9, face: 2 });
  assert.deepEqual(nextBid({ n: 10, face: 6 }, T), { n: 5, face: 1 }, '다른 눈이 다 막히면 1');
  assert.equal(nextBid({ n: 10, face: 1 }, T), null, '더 부를 게 없음');
  // 부름은 항상 '더 높은' 쪽으로만 가서 한 판이 반드시 끝남: 1이 아닌 (n, f) = 12n + 2f, 1의 m개 = 24m + 13 이 늘 커짐
  const P = b => (b.face === 1 ? 24 * b.n + 13 : 12 * b.n + 2 * b.face);
  for (let n = 1; n <= T; n++) for (let f = 1; f <= 6; f++) {
    const cur = { n, face: f };
    for (let g = 1; g <= 6; g++) { const m = minCount(cur, g, T); if (m != null) assert.ok(P({ n: m, face: g }) > P(cur), `${n}개 ${f} → ${m}개 ${g}`); }
  }
});

test('거짓말 주사위: 부르기 — 차례·순서 위반·범위·이상한 요청은 err', () => {
  const s = G.create(seeded(5), 0);
  no(s, 1, bid(2, 3), '차례 아님');
  for (const bad of [null, 'x', 7, {}, { type: 'zzz' }, { type: 3 }, { type: 'bid' }]) no(s, 0, bad);
  for (const [n, face] of [[0, 3], [11, 3], [2.5, 3], ['2', 3], [2, 0], [2, 7], [2, 3.5], [2, '3'], [null, 3], [[2], 3], [2, undefined]]) no(s, 0, { type: 'bid', n, face });
  no(s, 0, { type: 'liar' }, '부른 게 없으면 거짓말 못 외침');
  ok(s, 0, bid(3, 4));
  assert.deepEqual(s.bid, { n: 3, face: 4, by: 0 }); assert.equal(s.turn, 1);
  no(s, 0, bid(5, 5), '두 번 연속 못 부름');
  no(s, 1, bid(3, 4), '같은 부름');
  no(s, 1, bid(3, 3), '같은 개수에 작은 눈');
  no(s, 1, bid(2, 6), '개수가 적음');
  assert.match(no(s, 1, bid(1, 1)), /2개 이상/, '1로 갈 땐 절반 올림(3 → 2)');
  ok(s, 1, bid(2, 1));
  assert.match(no(s, 0, bid(4, 5)), /5개 이상/, '1의 2개 다음 다른 눈은 5개(두 배 + 1)');
  no(s, 0, bid(2, 1), '1끼리는 개수를 늘려야');
  ok(s, 0, bid(5, 2));
  ok(s, 1, bid(5, 6));
  ok(s, 0, bid(3, 1));
  ok(s, 1, bid(7, 2));
  const v = G.view(s, 0);
  assert.deepEqual(v.bids, [
    { mine: true, n: 3, face: 4 }, { mine: false, n: 2, face: 1 }, { mine: true, n: 5, face: 2 },
    { mine: false, n: 5, face: 6 }, { mine: true, n: 3, face: 1 }, { mine: false, n: 7, face: 2 },
  ]);
  assert.deepEqual(v.bid, { n: 7, face: 2, mine: false });
  assert.deepEqual(v.minFor, [4, 8, 7, 7, 7, 7]);
  assert.equal(v.canLiar, true); assert.equal(G.view(s, 1).canLiar, false, '내가 부른 건 내가 의심 못 함');
  // 판 위 주사위 수(10)를 넘는 부름은 못 함, 다 막히면 거짓말만
  ok(s, 0, bid(10, 6));
  no(s, 1, bid(10, 6)); no(s, 1, bid(11, 2));
  ok(s, 1, bid(5, 1));
  assert.match(no(s, 0, bid(10, 6)), /더 높게 부를 수 없어요/, '1의 5개 다음 다른 눈은 11개 → 판 위 10개라 못 부름');
  assert.deepEqual(G.view(s, 0).minFor, [6, null, null, null, null, null]);
  ok(s, 0, bid(10, 1));
  assert.match(no(s, 1, bid(10, 6)), /더 높게 부를 수 없어요/);
  assert.match(no(s, 1, bid(10, 1)), /더 높게 부를 수 없어요/);
  const w = G.view(s, 1);
  assert.deepEqual(w.minFor, [null, null, null, null, null, null]); assert.equal(w.minBid, null); assert.equal(w.canLiar, true);
  const html = render(w, ctx(1));
  assert.deepEqual(sends(html), [{ type: 'liar' }], '부를 게 없으면 거짓말 버튼만');
  assert.match(html, /더 높게 부를 수 없어요/);
});

test('거짓말 주사위: "거짓말!" 판정 — 1은 와일드, 같으면 외친 사람이 짐, 1을 부르면 1만 셈, 진 사람이 다음 판 먼저', () => {
  assert.equal(countFace([1, 2, 3, 3, 5, 1, 3, 4, 6, 6], 3), 5, '3 셋 + 1 둘');
  assert.equal(countFace([1, 2, 3, 3, 5, 1, 3, 4, 6, 6], 1), 2, '1을 부르면 1만');
  assert.equal(countFace([2, 2, 4], 5), 0);

  // 실제 5개 ≥ 부른 4개 → 외친 자리1이 짐
  let s = setup([1, 2, 3, 3, 5], [1, 3, 4, 6, 6], 0);
  ok(s, 0, bid(4, 3)); ok(s, 1, { type: 'liar' });
  assert.deepEqual(s.count, [5, 4]); assert.equal(s.turn, 1, '진 사람이 다음 판 먼저'); assert.equal(s.starter, 1);
  assert.equal(s.round, 2); assert.equal(s.bid, null); assert.deepEqual(s.bids, []);
  assert.equal(s.dice[0].length, 5); assert.equal(s.dice[1].length, 4, '줄어든 개수로 새로 굴림');
  assert.deepEqual(s.rounds[0], { round: 1, bids: [{ by: 0, n: 4, face: 3 }], bid: { n: 4, face: 3 }, by: 0, caller: 1, actual: 5, loser: 1, dice: [[1, 2, 3, 3, 5], [1, 3, 4, 6, 6]] });
  for (const seat of [0, 1]) {
    const r = G.view(s, seat).rounds[0];
    assert.equal(r.actual, 5); assert.equal(r.loserMine, seat === 1); assert.equal(r.callerMine, seat === 1); assert.equal(r.bidMine, seat === 0);
    assert.deepEqual(r.myDice, s.rounds[0].dice[seat]); assert.deepEqual(r.oppDice, s.rounds[0].dice[1 - seat], '외친 뒤엔 두 사람 주사위 공개');
  }
  assert.equal(G.view(s, 1).myTurn, true); assert.equal(G.view(s, 1).canLiar, false);

  // 실제 = 부른 수(같음) → 외친 사람이 짐
  s = setup([2, 2, 5, 5, 6], [1, 4, 4, 6, 6], 1);
  ok(s, 1, bid(4, 6)); ok(s, 0, { type: 'liar' });
  assert.deepEqual(s.count, [4, 5]); assert.equal(s.rounds[0].actual, 4); assert.equal(s.turn, 0);

  // 1을 부름: 1만 셈(2개) < 3 → 부른 사람이 짐
  s = setup([1, 1, 3, 3, 3], [3, 3, 4, 4, 6], 0);
  ok(s, 0, bid(3, 1)); ok(s, 1, { type: 'liar' });
  assert.equal(s.rounds[0].actual, 2); assert.deepEqual(s.count, [4, 5]); assert.equal(s.turn, 0);

  // 1을 빼면 모자라지만 1을 와일드로 세면 채워짐 → 부른 사람이 맞음
  s = setup([1, 1, 2, 2, 2], [1, 5, 5, 6, 6], 0);
  ok(s, 0, bid(3, 4)); ok(s, 1, { type: 'liar' });
  assert.equal(s.rounds[0].actual, 3); assert.deepEqual(s.count, [5, 4]);

  // 모자람 → 부른 사람이 짐(1로 갔다가 다시 나온 부름)
  s = setup([2, 3, 4, 5, 6], [2, 3, 4, 5, 6], 1);
  ok(s, 1, bid(2, 5)); ok(s, 0, bid(1, 1)); ok(s, 1, bid(3, 6)); ok(s, 0, { type: 'liar' });
  assert.equal(s.rounds[0].actual, 2); assert.deepEqual(s.count, [5, 4]); assert.equal(s.turn, 1);
  assert.equal(s.rounds[0].bids.length, 3);
});

test('거짓말 주사위: 주사위를 다 잃으면 끝 — 결과·끝난 화면(상대 주사위 공개, 누를 것 없음)', () => {
  const s = setup([4], [2, 3, 6], 1);
  ok(s, 1, bid(2, 4)); ok(s, 0, bid(1, 1)); ok(s, 1, bid(3, 2)); ok(s, 0, { type: 'liar' });
  // 2(1 포함): 2 하나뿐 → 1 < 3, 부른 자리1이 짐
  assert.deepEqual(s.count, [1, 2]); assert.equal(s.over, false); assert.equal(s.turn, 1);
  s.dice = [[5], [2, 2]];
  ok(s, 1, bid(1, 5)); ok(s, 0, bid(2, 2)); ok(s, 1, { type: 'liar' });
  assert.deepEqual(s.count, [1, 1]);
  s.dice = [[6], [3]];
  ok(s, 1, bid(1, 6)); ok(s, 0, { type: 'liar' });
  assert.equal(s.over, true); assert.deepEqual(s.count, [0, 1]);
  assert.deepEqual(G.result(s), { winner: 1, score: [0, 1], unit: '남은 주사위', reason: '한쪽 주사위가 다 없어졌어요.' });
  no(s, 0, bid(1, 2), '끝난 게임'); no(s, 1, { type: 'liar' }, '끝난 게임');
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.over, true); assert.equal(v0.myTurn, false); assert.equal(v1.myTurn, false);
  assert.equal(v0.winner, 'opp'); assert.equal(v1.winner, 'me');
  assert.deepEqual(v0.oppDice, [3], '끝나면 상대 마지막 주사위 공개'); assert.deepEqual(v0.myDice, [6]);
  assert.equal(v0.canLiar, false); assert.equal(v0.minBid, null);
  for (const [v, me] of [[v0, 0], [v1, 1]]) {
    const html = render(v, ctx(me));
    assert.equal(clickables(html).length, 0, '끝나면 누를 것 없음');
    assert.match(html, /liardice-board/); assert.doesNotMatch(html, /liardice-back/, '뒷면 없음');
  }
  assert.match(render(v0, ctx(0)), /내 주사위가 다 없어졌어요/);
  assert.match(render(v1, ctx(1)), /상대 주사위를 다 없앴어요/);
});

/** 이 자리가 모르는 것(지금 판 상대 주사위)을 바꿔도 화면 데이터가 그대로인지 */
function assertNoLeak(s, seat, rng = seeded(77)) {
  const v = G.view(s, seat);
  if (s.over) return v;
  const op = 1 - seat;
  assert.equal(v.oppDice, null);
  for (let k = 0; k < 3; k++) {
    const t = JSON.parse(JSON.stringify(s));
    t.dice[op] = t.dice[op].map(() => 1 + Math.floor(rng() * 6)).sort((a, b) => a - b);
    assert.deepEqual(G.view(t, seat), v, '상대 주사위에 따라 화면 데이터가 달라짐');
  }
  return v;
}

test('거짓말 주사위: 상대 주사위는 공개 전엔 화면 데이터(JSON)에 없음, 외친 뒤엔 기록에 공개', () => {
  for (let seed = 1; seed < 25; seed++) {
    const s = G.create(seeded(seed), seed % 2);
    // 서로 다른 눈으로 굴려 두면 JSON에 상대 눈이 들어갔는지 바로 보임
    s.dice = [[2, 2, 2, 2, 2], [5, 5, 5, 5, 5]];
    for (const seat of [0, 1]) {
      const v = assertNoLeak(s, seat), json = JSON.stringify(v);
      assert.equal((json.match(/"myDice":\[[^\]]*\]/) || [''])[0], `"myDice":[${s.dice[seat].join(',')}]`);
      const theirs = s.dice[1 - seat][0];
      assert.ok(!json.includes(`${theirs},${theirs}`), '상대 주사위가 들어 있음');
      assert.ok(!/"oppDice":\[/.test(json), '상대 주사위 칸이 비어 있어야');
    }
    const t = s.turn;
    ok(s, t, bid(2, 3));
    assertNoLeak(s, 0); assertNoLeak(s, 1);
    ok(s, 1 - t, { type: 'liar' });
    for (const seat of [0, 1]) {
      const v = assertNoLeak(s, seat);
      assert.deepEqual(v.rounds[0].oppDice, seat === 0 ? [5, 5, 5, 5, 5] : [2, 2, 2, 2, 2], '외친 판은 공개');
    }
  }
});

test('거짓말 주사위: 상태를 JSON으로 저장·복원해도 이어서 함', () => {
  let s = G.create(seeded(6), 1);
  ok(s, 1, bid(2, 4));
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, bid(1, 1));
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'liar' });
  s = JSON.parse(JSON.stringify(s));
  assert.equal(s.round, 2); assert.equal(s.count[0] + s.count[1], 9);
  const loser = s.rounds[0].loser;
  assert.equal(s.turn, loser);
  ok(s, loser, bid(1, 6));
  assertNoLeak(s, 0); assertNoLeak(s, 1);
});

/** 화면 데이터만 보고 하는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.canLiar && (!v.minBid || rng() < 0.3)) return { type: 'liar' };
  const faces = v.minFor.map((m, i) => (m == null ? -1 : i + 1)).filter(f => f > 0);
  const face = pick(rng, faces), lo = v.minFor[face - 1];
  return bid(Math.min(v.total, lo + Math.floor(rng() * 3)), face);
}
/** 화면 버튼을 무작위로 눌러 행동 하나 만들기(app.js 규칙: data-local은 화면 상태에 합치고 다시 그림) */
function clickAction(v, seat, rng, local) {
  for (let k = 0; k < 80; k++) {
    const list = clickables(render(v, ctx(seat, local)));
    if (!list.length) return null;
    const out = list.filter(x => x.kind !== 'local');
    const x = out.length && rng() < 0.35 ? pick(rng, out) : pick(rng, list);
    if (x.kind === 'local') { Object.assign(local, x.a); continue; }
    assert.equal(x.kind, 'send', '이 화면은 data-send-local을 안 씀');
    return x.a;
  }
  assert.fail('화면 버튼으로 행동을 못 만듦');
}

test('거짓말 주사위: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 안 샘, 화면 버튼으로도)', () => {
  const rng = seeded(41);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const wins = [0, 0];
  let ones = 0, maxBids = 0;
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const locals = [{}, {}], byButtons = game % 2 === 1;
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 600, '끝나지 않음');
      if (steps % 13 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      assertNoLeak(room.state, 0, rng); assertNoLeak(room.state, 1, rng);
      maxBids = Math.max(maxBids, room.state.bids.length);
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        const html = render(v, ctx(seat));
        assert.equal(typeof html, 'string');
        assert.equal((html.match(/liardice-back/g) || []).length, v.oppCount, '상대 주사위는 뒷면으로 개수만');
        const a = byButtons ? clickAction(v, seat, rng, locals[seat]) : randomAction(v, rng);
        if (!a) continue;
        if (a.type === 'bid' && a.face === 1) ones++;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, '아무도 할 수 없는 상태');
    }
    assert.equal(room.phase, 'over');
    const res = room.result;
    assert.ok(res.winner === 0 || res.winner === 1);
    assert.equal(res.score[1 - res.winner], 0); assert.ok(res.score[res.winner] >= 1);
    assert.equal(room.state.rounds.length, 10 - res.score[res.winner], '판마다 주사위 하나씩 줄어듦');
    wins[res.winner]++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      assert.equal(clickables(render(v, ctx(seat))).length, 0, '끝나면 누를 것 없음');
    }
  }
  assert.ok(wins[0] > 0 && wins[1] > 0, `양쪽 다 이겨 봐야 ${wins}`);
  assert.ok(ones > 0, '1 부름도 나와야'); assert.ok(maxBids >= 4, '한 판에 여러 번 부름');
});

test('거짓말 주사위 화면: 눈 고르기·개수 −/+ → 부르기가 보낸 값 = 화면에 보인 부름, 상대 화면엔 누를 것 없음', () => {
  const s = setup([1, 2, 4, 4, 5], [3, 3, 3, 6, 6], 0);
  let v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.equal((html.match(/class="liardice-board/g) || []).length, 1);
  assert.equal((html.match(/liardice-back/g) || []).length, 5, '상대 주사위 5개 뒷면');
  assert.match(html, /이번 판 첫 부름/);
  assert.deepEqual(sends(html), [bid(1, 2)], '처음 고른 부름 = 한 단계 위(2가 1개), 거짓말 버튼 없음');
  // 눈 4 → + 두 번 → 4가 3개
  const local = {};
  const clickLocal = pred => { const x = clickables(render(v, ctx(0, local))).find(y => y.kind === 'local' && pred(y.a)); assert.ok(x, '버튼 없음'); Object.assign(local, x.a); };
  clickLocal(a => a.ldF === 4 && a.ldN === 1);
  clickLocal(a => a.ldN === 2); clickLocal(a => a.ldN === 3);
  html = render(v, ctx(0, local));
  assert.deepEqual(sends(html), [bid(3, 4)]);
  assert.match(html, /부르기: 4가 3개 이상/);
  assert.match(html, /들어가는 것 3개\(1 포함\)/, '내 4 둘 + 1 하나');
  assert.equal((html.match(/liardice-die liardice-f\d liardice-hit"/g) || []).length, 3, '내 주사위 중 세는 것 강조');
  // 상대 화면: 누를 것 없음, 내 주사위만 보임
  html = render(G.view(s, 1), ctx(1));
  assert.equal(clickables(html).length, 0); assert.match(html, /상대가 생각 중/);
  ok(s, 0, bid(3, 4));
  v = G.view(s, 1);
  html = render(v, ctx(1, local));   // 다른 판·차례에서 쓰던 local(ldK가 다름)은 무시
  assert.deepEqual(sends(html), [bid(3, 5), { type: 'liar' }]);
  assert.match(html, /상대 부름/); assert.match(html, /4가 3개/);
  // 1 버튼은 절반 올림(2개)부터, 다른 눈으로 넘어가면 그 눈 최소부터
  const ldK = `${v.round}.${v.bids.length}`;
  html = render(v, ctx(1, { ldK, ldF: 1, ldN: 2 }));
  assert.deepEqual(sends(html)[0], bid(2, 1));
  assert.ok(clickables(html).some(x => x.kind === 'local' && x.a.ldF === 6 && x.a.ldN === 3), '1 → 6이면 6의 최소 3개부터');
  assert.match(html, /<button data-local='[^']*' disabled>−<\/button>/, '최소면 − 못 누름');
  // 이상한 local 값은 최소 부름으로 바로잡음
  html = render(v, ctx(1, { ldK, ldF: 3, ldN: 99 }));
  assert.deepEqual(sends(html)[0], bid(10, 3));
  html = render(v, ctx(1, { ldK, ldF: 9, ldN: -4 }));
  assert.deepEqual(sends(html)[0], bid(3, 5));
  assert.equal(typeof render(v, ctx(1, { ldK: 5, ldF: 'x', ldN: [1] })), 'string');
  // 거짓말 → 지난 판 상자(두 사람 주사위 공개, 세는 주사위 강조)와 기록
  ok(s, 1, { type: 'liar' });
  html = render(G.view(s, 0), ctx(0));
  assert.match(html, /1판: 상대가 &quot;거짓말!&quot; → 내 부름 4가 3개 중 실제 3개/);
  assert.match(html, /상대 주사위가 1개 줄었어요/);
  assert.match(html, /<details class="history" open>/);
  assert.equal((html.match(/liardice-back/g) || []).length, 4, '새 판: 상대 4개 뒷면');
  assert.match(render(G.view(s, 0), { me: 0, meName: '<b>', oppName: '"', local: {} }), /&lt;b&gt;/, '이름은 esc');
  assert.equal(bidText({ n: 3, face: 6 }), '6이 3개');
});
