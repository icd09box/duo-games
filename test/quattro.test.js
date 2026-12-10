// 네 장 모으기: 41장 나누기, 보따리 열기→꼭 바꾸기→펼치기, 보따리마다 한 번, 패 다시 받기(첫 차례 시작 때 한 번),
// 마지막 차례 자동 펼침, 승패(검은 0·완성·합·가장 큰 한 장), 숨김 정보(상대 손패·안 연 보따리·더미)가 화면 데이터에 안 샘,
// 저장·복원, 무작위로 끝까지 30판(방을 거쳐, 화면 버튼으로도), 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { COLORS, ZERO, cardOf, check, outcome } from '../js/games/quattro.js';
import render from '../js/ui/board/quattro.js';
import { range, shuffle } from '../js/games/util.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** 카드 번호: id('red', 3), id('black', 0) */
const id = (col, n) => (col === 'black' ? ZERO : COLORS.indexOf(col) * 10 + n - 1);
const ids = str => str.split(' ').map(t => id({ r: 'red', y: 'yellow', g: 'green', b: 'blue', k: 'black' }[t[0]], Number(t.slice(1))));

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

/** 한 차례: 보따리 b를 열어 내 mine번 카드와 보따리 take번을 바꾸고 rev번을 펼침(마지막 차례면 rev 없이) */
function turn(s, seat, b, mine, take, rev) {
  ok(s, seat, { type: 'open', b });
  ok(s, seat, { type: 'swap', mine, take });
  if (rev != null) ok(s, seat, { type: 'reveal', i: rev });
}

/** 이 자리가 모르는 카드(상대 숨긴 카드·내가 안 연 보따리·더미·상대가 버린 패)끼리 섞어도 화면 데이터가 그대로인지 */
function assertNoLeak(s, seat, rng = seeded(77)) {
  const v = G.view(s, seat), op = 1 - seat;
  if (s.over) return v;
  const at = [];   // [그 칸이 든 배열을 꺼내는 함수, 칸 번호]
  s.hands[op].forEach((_, i) => { if (!s.up[op][i]) at.push([t => t.hands[op], i]); });
  s.bundles.forEach((b, bi) => { if (!(s.turn === seat && s.openB === bi)) b.forEach((_, j) => at.push([t => t.bundles[bi], j])); });
  s.deck.forEach((_, i) => at.push([t => t.deck, i]));
  s.gone[op].forEach((_, i) => at.push([t => t.gone[op], i]));
  for (let k = 0; k < 2; k++) {
    const t = JSON.parse(JSON.stringify(s));
    const pool = shuffle(at.map(([f, i]) => f(t)[i]), rng);
    at.forEach(([f, i], j) => { f(t)[i] = pool[j]; });
    assert.deepEqual(G.view(t, seat), v, '모르는 카드 위치에 따라 화면 데이터가 달라짐');
  }
  v.oppHand.forEach((c, i) => { if (!s.up[op][i]) assert.deepEqual(c, { n: null, col: null, up: false }); else assert.deepEqual(c, { ...cardOf(s.hands[op][i]), up: true }); });
  v.bundles.forEach(b => assert.equal(b.cards, null));
  if (!(s.turn === seat && s.openB != null)) { assert.equal(v.openCards, null); assert.equal(v.cur, null); }
  assert.equal(v.oppGone, null);
  v.history.forEach(h => { if (h.by === 'opp' && h.type === 'turn') { assert.equal(h.gave, null); assert.equal(h.took, null); } });
  return v;
}

test('네 장 모으기: 41장(1~10 × 4색 + 검은 0)을 rng로 섞어 4장씩·보따리 3장 × 4, first부터', () => {
  const orig = Math.random;
  Math.random = () => { throw new Error('Math.random 쓰면 안 돼요'); };
  try {
    for (let seed = 1; seed < 30; seed++) {
      const first = seed % 2, s = G.create(seeded(seed), first);
      const all = [...s.hands[0], ...s.hands[1], ...s.bundles.flat(), ...s.deck];
      assert.equal(all.length, 41); assert.deepEqual(all.slice().sort((a, b) => a - b), range(0, 40));
      assert.equal(s.hands[0].length, 4); assert.equal(s.bundles.length, 4); assert.ok(s.bundles.every(b => b.length === 3));
      const v = G.view(s, first), w = G.view(s, 1 - first);
      assert.equal(v.myTurn, true); assert.equal(w.myTurn, false); assert.equal(v.stage, 'open');
      assert.equal(v.canRedraw, true); assert.equal(w.canRedraw, false);
      assert.equal(v.turnsLeft, 4); assert.equal(v.oppTurnsLeft, 4);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s, '상태는 JSON 그대로');
    }
  } finally { Math.random = orig; }
  assert.notDeepEqual(G.create(seeded(1), 0).hands, G.create(seeded(2), 0).hands);
  assert.deepEqual(cardOf(ZERO), { n: 0, col: 'black' });
  assert.deepEqual(cardOf(id('green', 7)), { n: 7, col: 'green' });
  assert.equal(new Set(range(0, 40).map(i => JSON.stringify(cardOf(i)))).size, 41);
});

test('네 장 모으기: 열기 → 꼭 바꾸기 → 펼치기, 잘못된 행동은 막힘', () => {
  const s = G.create(seeded(3), 0);
  no(s, 1, { type: 'open', b: 0 }, '상대 차례');
  for (const bad of [null, {}, { type: 'open' }, { type: 'open', b: 4 }, { type: 'open', b: -1 }, { type: 'open', b: '1' }, { type: 'open', b: 1.5 }, { type: 'swap', mine: 0, take: 0 }, { type: 'reveal', i: 0 }]) no(s, 0, bad);
  const hand = s.hands[0].slice(), bun = s.bundles[2].slice();
  ok(s, 0, { type: 'open', b: 2 });
  no(s, 0, { type: 'open', b: 1 }, '연 뒤에 다른 보따리로 못 바꿈');
  no(s, 0, { type: 'redraw' }, '연 뒤엔 다시 받기 안 됨');
  no(s, 0, { type: 'reveal', i: 0 }, '바꾸기부터');
  for (const [mine, take] of [[4, 0], [0, 3], [-1, 0], ['0', 0], [0, null]]) no(s, 0, { type: 'swap', mine, take });
  ok(s, 0, { type: 'swap', mine: 1, take: 2 });
  assert.equal(s.hands[0][1], bun[2]); assert.equal(s.bundles[2][2], hand[1]);
  assert.equal(G.view(s, 0).stage, 'reveal'); assert.equal(G.view(s, 0).myTurn, true);
  assert.deepEqual(G.view(s, 0).cur, { b: 2, i: 1, gave: cardOf(hand[1]), took: cardOf(bun[2]) });
  no(s, 0, { type: 'swap', mine: 0, take: 0 }, '한 번만 바꿈');
  no(s, 0, { type: 'reveal', i: 4 });
  ok(s, 0, { type: 'reveal', i: 1 });
  assert.deepEqual(s.up[0], [false, true, false, false]);
  assert.equal(s.turn, 1);
  let w = G.view(s, 1);
  assert.deepEqual(w.oppHand[1], { ...cardOf(bun[2]), up: true }, '펼친 카드는 상대도 봄');
  assert.deepEqual(w.bundles[2], { mine: false, opp: true, open: false, cards: null });
  assert.deepEqual(w.history, [{ by: 'opp', type: 'turn', b: 2, shown: cardOf(bun[2]), gave: null, took: null }]);
  assert.deepEqual(G.view(s, 0).history, [{ by: 'me', type: 'turn', b: 2, shown: cardOf(bun[2]), gave: cardOf(hand[1]), took: cardOf(bun[2]) }]);
  // 상대는 내가 바꾼 보따리도 열 수 있고, 내가 넣은 카드를 가져갈 수 있음
  ok(s, 1, { type: 'open', b: 2 });
  assert.ok(G.view(s, 1).openCards.some(c => c.n === cardOf(hand[1]).n && c.col === cardOf(hand[1]).col));
  ok(s, 1, { type: 'swap', mine: 0, take: 2 });
  assert.equal(s.hands[1][0], hand[1]);
  ok(s, 1, { type: 'reveal', i: 3 });
  // 내 두 번째 차례: 이미 바꾼 보따리는 못 열고, 펼친 카드는 못 바꿈
  no(s, 0, { type: 'open', b: 2 }, '이미 바꾼 보따리');
  ok(s, 0, { type: 'open', b: 0 });
  no(s, 0, { type: 'swap', mine: 1, take: 0 }, '펼친 카드');
  ok(s, 0, { type: 'swap', mine: 0, take: 0 });
  no(s, 0, { type: 'reveal', i: 1 }, '이미 펼친 카드');
  ok(s, 0, { type: 'reveal', i: 0 });
  w = G.view(s, 0);
  assert.equal(w.turnsLeft, 2); assert.equal(w.oppTurnsLeft, 3);
});

test('네 장 모으기: 각자 4번이면 끝, 마지막 차례는 바꾼 한 장이 저절로 펼쳐짐, 끝나면 다 공개', () => {
  const s = G.create(seeded(9), 1);
  for (let k = 0; k < 3; k++) { turn(s, 1, k, k, 0, k); turn(s, 0, k, k, 1, k); }
  assert.equal(G.view(s, 1).turnsLeft, 1);
  ok(s, 1, { type: 'open', b: 3 });
  no(s, 1, { type: 'swap', mine: 0, take: 0 }, '펼친 카드');
  ok(s, 1, { type: 'swap', mine: 3, take: 2 });
  assert.deepEqual(s.up[1], [true, true, true, true], '마지막 한 장은 저절로 펼침');
  assert.equal(s.turn, 0); assert.equal(s.stage, 'open'); assert.equal(s.over, false);
  assert.equal(G.result(s), null);
  turn(s, 0, 3, 3, 0);
  assert.equal(s.over, true);
  no(s, 0, { type: 'open', b: 0 }, '끝난 게임'); no(s, 1, { type: 'open', b: 0 });
  for (const seat of [0, 1]) {
    const v = G.view(s, seat);
    assert.equal(v.myTurn, false); assert.equal(v.over, true); assert.equal(v.turnsLeft, 0);
    assert.ok(v.oppHand.every(c => c.up && c.col), '상대 패 공개');
    assert.ok(v.bundles.every(b => b.cards.length === 3), '보따리 공개');
    assert.ok(v.history.every(h => h.gave && h.took), '끝나면 바꾼 카드도 공개');
    assert.deepEqual(v.oppCheck, check(s.hands[1 - seat].map(cardOf)));
    assert.ok(['me', 'opp', 'draw'].includes(v.final.winner));
  }
  assert.equal(s.history.length, 8);
  const r = G.result(s);
  assert.ok([0, 1, -1].includes(r.winner));
});

test('네 장 모으기: 패 다시 받기는 내 첫 차례 시작 때 한 번만(뒤 사람도 자기 첫 차례에)', () => {
  const s = G.create(seeded(4), 0);
  const old = s.hands[0].slice(), top = s.deck.slice(0, 4);
  ok(s, 0, { type: 'redraw' });
  assert.deepEqual(s.hands[0], top); assert.deepEqual(s.gone[0], old); assert.equal(s.deck.length, 21 - 4);
  no(s, 0, { type: 'redraw' }, '두 번은 안 됨');
  let v = G.view(s, 0);
  assert.equal(v.canRedraw, false); assert.equal(v.iRedrew, true); assert.equal(v.myTurn, true); assert.equal(v.stage, 'open');
  assert.deepEqual(v.myGone, old.map(cardOf));
  const w = assertNoLeak(s, 1);
  assert.equal(w.oppRedrew, true); assert.deepEqual(w.history, [{ by: 'opp', type: 'redraw' }]);
  assert.equal(w.oppGone, null, '상대가 버린 패는 안 보임');
  no(s, 1, { type: 'redraw' }, '상대 차례');
  turn(s, 0, 0, 0, 0, 0);
  assert.equal(G.view(s, 1).canRedraw, true, '뒤 사람도 첫 차례 시작 때');
  ok(s, 1, { type: 'open', b: 1 });
  no(s, 1, { type: 'redraw' }, '열고 나면 안 됨');
  ok(s, 1, { type: 'swap', mine: 0, take: 0 }); ok(s, 1, { type: 'reveal', i: 0 });
  no(s, 0, { type: 'redraw' }, '두 번째 차례엔 안 됨');
  const t = G.create(seeded(4), 1);
  turn(t, 1, 0, 0, 0, 0);
  turn(t, 0, 0, 0, 0, 0);
  no(t, 1, { type: 'redraw' }, '첫 차례를 넘기면 안 됨');
  assert.equal(G.view(t, 1).canRedraw, false);
});

/** 손패를 정한 끝난 판 */
function ended(a, b) {
  const s = G.create(seeded(1), 0);
  s.hands = [ids(a), ids(b)]; s.up = [[true, true, true, true], [true, true, true, true]]; s.over = true; s.stage = null;
  return s;
}

test('네 장 모으기: 승패 — 검은 0은 무조건 짐, 완성한 쪽 승, 둘 다면 합 → 가장 큰 한 장, 둘 다 못 하면 무승부', () => {
  assert.deepEqual(check(ids('r1 y2 g3 b4').map(cardOf)), { nums: 4, cols: 4, zero: false, complete: true, sum: 10, max: 4 });
  assert.equal(check(ids('r1 y1 g3 b4').map(cardOf)).complete, false, '숫자 겹침');
  assert.equal(check(ids('r1 r2 g3 b4').map(cardOf)).complete, false, '색 겹침');
  assert.equal(check(ids('k0 y2 g3 b4').map(cardOf)).complete, false, '검은 0은 완성 아님');

  let r = G.result(ended('r1 y2 g3 b4', 'r10 y9 g8 b7'));
  assert.deepEqual(r, { winner: 1, reason: '둘 다 완성해서 합으로 겨뤘어요', score: [10, 34], unit: '합' });
  r = G.result(ended('r1 y2 g3 b10', 'y1 r4 b5 g6'));
  assert.deepEqual(r, { winner: 0, score: [16, 16], unit: '합', tiebreak: [10, 6], tiebreakWhy: '합이 같아 가장 큰 한 장으로' });
  r = G.result(ended('r1 y2 g3 b4', 'y1 r2 b3 g4'));
  assert.deepEqual(r, { winner: -1, reason: '합도 가장 큰 카드도 같아 비겼어요', score: [10, 10], unit: '합' });
  r = G.result(ended('r5 r6 g7 b8', 'r1 y2 g3 b4'));
  assert.deepEqual(r, { winner: 1, reason: '한쪽만 네 장을 완성했어요' }, '합이 작아도 완성한 쪽');
  r = G.result(ended('k0 y2 g3 b4', 'r5 r6 r7 r8'));
  assert.deepEqual(r, { winner: 1, reason: '검은 0을 든 쪽이 졌어요' }, '상대가 미완성이어도');
  r = G.result(ended('r10 y9 g8 b7', 'k0 y1 y2 y3'));
  assert.equal(r.winner, 0);
  r = G.result(ended('r5 r6 g7 b8', 'y1 y2 g3 b4'));
  assert.deepEqual(r, { winner: -1, reason: '둘 다 완성하지 못해 비겼어요' });
  assert.equal(outcome(ended('r5 r6 g7 b8', 'y1 y2 g3 b4')).why, 'none');
  const v = G.view(ended('k0 y2 g3 b4', 'r5 r6 r7 r8'), 0);
  assert.deepEqual(v.final, { winner: 'opp', why: 'zero' });
  assert.equal(v.check.zero, true);
  assert.deepEqual(G.view(ended('k0 y2 g3 b4', 'r5 r6 r7 r8'), 1).final, { winner: 'me', why: 'zero' });
});

test('네 장 모으기: 상대 손패·안 연 보따리·더미는 화면 데이터(JSON)에 없음, 연 보따리는 연 사람만', () => {
  for (let seed = 1; seed < 20; seed++) {
    const s = G.create(seeded(seed), 0);
    for (const seat of [0, 1]) {
      const v = assertNoLeak(s, seat), json = JSON.stringify(v);
      assert.equal((json.match(/"col":"/g) || []).length, 4, '처음엔 내 4장만');
      for (const i of s.hands[1 - seat]) {
        const c = cardOf(i);
        if (!s.hands[seat].map(cardOf).some(x => x.n === c.n && x.col === c.col)) assert.ok(!json.includes(`"n":${c.n},"col":"${c.col}"`), '상대 카드가 들어 있음');
      }
    }
    ok(s, 0, { type: 'open', b: seed % 4 });
    const v0 = assertNoLeak(s, 0), v1 = assertNoLeak(s, 1);
    assert.equal((JSON.stringify(v0).match(/"col":"/g) || []).length, 7, '내 4장 + 연 보따리 3장');
    assert.equal((JSON.stringify(v1).match(/"col":"/g) || []).length, 4, '상대가 연 보따리는 안 보임');
    assert.equal(v1.openB, seed % 4, '어느 보따리를 열었는지는 보임');
    assert.equal(v1.bundles[seed % 4].open, true);
  }
});

test('네 장 모으기: 상태를 JSON으로 저장·복원해도 이어서 함', () => {
  let s = G.create(seeded(6), 0);
  ok(s, 0, { type: 'redraw' });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'open', b: 1 });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'swap', mine: 2, take: 1 });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'reveal', i: 2 });
  assertNoLeak(s, 0); assertNoLeak(s, 1);
  assert.equal(s.turn, 1);
});

/** 화면 데이터만 보고 두는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  const down = v.hand.map((c, i) => (c.up ? -1 : i)).filter(i => i >= 0);
  if (v.stage === 'open') {
    if (v.canRedraw && rng() < 0.3) return { type: 'redraw' };
    return { type: 'open', b: pick(rng, v.bundles.map((b, i) => (b.mine ? -1 : i)).filter(i => i >= 0)) };
  }
  if (v.stage === 'swap') return { type: 'swap', mine: pick(rng, down), take: Math.floor(rng() * v.openCards.length) };
  return { type: 'reveal', i: pick(rng, down) };
}
/** 화면 버튼을 무작위로 눌러 행동 하나 만들기(app.js 규칙: data-local은 화면 상태에 합치고 다시 그림) */
function clickAction(v, seat, rng, local) {
  for (let k = 0; k < 80; k++) {
    const list = clickables(render(v, ctx(seat, local)));
    if (!list.length) return null;
    const sendsOnly = list.filter(x => x.kind !== 'local');
    const x = sendsOnly.length && rng() < 0.6 ? pick(rng, sendsOnly) : pick(rng, list);
    if (x.kind === 'local') { Object.assign(local, x.a); continue; }
    assert.equal(x.kind, 'send');
    return x.a;
  }
  assert.fail('화면 버튼으로 행동을 못 만듦');
}

test('네 장 모으기: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 안 샘, 화면 버튼으로도)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(29);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const whys = {};
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const locals = [{}, {}], byButtons = game % 2 === 1;
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 60, '끝나지 않음');
      if (steps % 9 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      assertNoLeak(room.state, 0, rng); assertNoLeak(room.state, 1, rng);
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        assert.equal(typeof render(v, ctx(seat)), 'string');
        const a = byButtons ? clickAction(v, seat, rng, locals[seat]) : randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, '아무도 할 수 없는 상태');
    }
    assert.equal(room.phase, 'over');
    assert.ok([0, 1, -1].includes(room.result.winner));
    const v = views[0].game;
    whys[v.final.why] = (whys[v.final.why] || 0) + 1;
    assert.ok(v.hand.every(c => c.up) && v.oppHand.every(c => c.up), '끝나면 다 펼침');
    const html = render(v, ctx(0));
    assert.match(html, /quattro-board/);
    assert.equal(sends(html).length, 0, '끝나면 누를 것 없음');
  }
  assert.ok(Object.keys(whys).length >= 2, `끝 방식이 골고루 ${JSON.stringify(whys)}`);
});

test('네 장 모으기 화면: 보따리 누르기 → 카드 두 장 고르기 → 바꾸기 → 펼치기, 상대 화면엔 누를 것 없음', () => {
  const s = G.create(seeded(12), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="quattro-board"/g) || []).length, 1);
  assert.match(html, /^<p class="turn mine">/);
  assert.deepEqual(sends(html), [0, 1, 2, 3].map(b => ({ type: 'open', b })).concat([{ type: 'redraw' }]));
  assert.equal((html.match(/quattro-back/g) || []).length, 4, '상대 4장은 뒷면');
  html = render(G.view(s, 1), ctx(1));
  assert.equal(clickables(html).length, 0); assert.match(html, /상대가 열 보따리를 고르는 중/);

  ok(s, 0, { type: 'open', b: 1 });
  const v = G.view(s, 0), step = v.step;
  html = render(v, ctx(0));
  assert.equal(sends(html).length, 0, '두 장 고르기 전엔 바꾸기 버튼이 꺼짐');
  assert.match(html, /<button class="primary big" disabled>바꾸기<\/button>/);
  assert.match(html, /2번 보따리/);
  assert.equal(clickables(html).filter(x => x.kind === 'local').length, 4 + 3);
  html = render(v, ctx(0, { q: { k: step, m: 2, t: 0 } }));
  assert.deepEqual(sends(html), [{ type: 'swap', mine: 2, take: 0 }]);
  assert.match(html, /바꾸면 내 패/);
  assert.equal(sends(render(v, ctx(0, { q: { k: step - 1, m: 2, t: 0 } }))).length, 0, '지난 단계에서 고른 것은 무시');
  assert.equal(sends(render(v, ctx(0, { q: { k: step, m: 9, t: 0 } }))).length, 0, '이상한 값은 무시');
  html = render(G.view(s, 1), ctx(1));
  assert.equal(clickables(html).length, 0); assert.match(html, /상대가 2번 보따리를 보고 있어요/);
  assert.doesNotMatch(html, /quattro-open/, '상대가 연 보따리 내용은 안 그림');
  assert.match(html, /quattro-isopen/);

  ok(s, 0, { type: 'swap', mine: 2, take: 0 });
  const w = G.view(s, 0);
  html = render(w, ctx(0));
  assert.match(html, /quattro-new/); assert.match(html, /<button class="primary big" disabled>펼치기<\/button>/);
  html = render(w, ctx(0, { q: { k: w.step, r: 3 } }));
  assert.deepEqual(sends(html), [{ type: 'reveal', i: 3 }]);
  ok(s, 0, { type: 'reveal', i: 3 });
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /상대가 2번 보따리와 바꾸고/);
  assert.equal((html.match(/quattro-back/g) || []).length, 3, '상대가 펼친 한 장은 앞면');
  assert.deepEqual(sends(html).map(a => a.b ?? a.type), [0, 1, 2, 3, 'redraw'], '상대가 바꾼 보따리도 열 수 있음');
  assert.deepEqual(sends(render(G.view(s, 0), ctx(0))), []);

  // 끝난 화면: 보따리 속도 공개, 결과 띠
  while (!s.over) { const v2 = G.view(s, s.turn); ok(s, s.turn, randomAction(v2, seeded(s.step + 3))); }
  html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/quattro-small/g) || []).length, 12);
  assert.match(html, /class="last/); assert.equal(sends(html).length, 0);
});
