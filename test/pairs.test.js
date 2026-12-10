// 같은 그림 찾기: 뒤집기 규칙, 짝이면 한 번 더, 짝 아닌 두 장은 상대 첫 장까지 보임, 엎어진 그림이 화면 데이터에 안 샘, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { PICS } from '../js/games/pairs.js';
import render from '../js/ui/board/pairs.js';
import { range } from '../js/games/util.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const flip = (s, seat, i) => ok(s, seat, { type: 'flip', i });
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sends = html => [...html.matchAll(/data-send='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));

/** 짝이 (0,1) (2,3) … 로 놓인 판 */
function fixed(first = 0) {
  const s = G.create(seeded(1), first);
  s.cards = range(0, 23).map(i => Math.floor(i / 2));
  return s;
}

/** 엎어진 카드 그림이 화면 데이터 어디에도 없는지: 그림마다 JSON에 나온 횟수 = 보이는 카드 수 */
function assertNoLeak(s, seat) {
  const v = G.view(s, seat), json = JSON.stringify(v);
  v.cards.forEach((x, i) => {
    if (x.state === 'down') { assert.equal(x.pic, null, `${i}번 엎어진 카드에 그림`); assert.deepEqual(Object.keys(x).sort(), ['pic', 'state']); }
    else assert.equal(x.pic, PICS[s.cards[i]]);
  });
  for (const p of PICS) {
    const inJson = json.split(p).length - 1;
    const visible = v.cards.filter(x => x.pic === p).length;
    assert.equal(inJson, visible, `${p}가 보이는 카드 말고도 들어 있음`);
  }
  assert.ok(!('cards' in (v.last || {})) || v.last.cards.every(Number.isInteger), '지난 행동에는 자리만');
  return v;
}

test('같은 그림 찾기: 24장(12쌍)을 rng로 섞고, first부터', () => {
  const orig = Math.random;
  Math.random = () => { throw new Error('Math.random 쓰면 안 돼요'); };
  try {
    for (let seed = 1; seed < 30; seed++) {
      const s = G.create(seeded(seed), seed % 2);
      assert.equal(s.cards.length, 24);
      for (let p = 0; p < 12; p++) assert.equal(s.cards.filter(x => x === p).length, 2);
      assert.equal(s.turn, seed % 2);
      assert.equal(G.view(s, seed % 2).myTurn, true); assert.equal(G.view(s, 1 - seed % 2).myTurn, false);
      flip(s, seed % 2, 0);
    }
  } finally { Math.random = orig; }
  assert.notDeepEqual(G.create(seeded(1), 0).cards, G.create(seeded(2), 0).cards);
  assert.equal(PICS.length, 12); assert.equal(new Set(PICS).size, 12);
});

test('같은 그림 찾기: 잘못된 뒤집기는 막힘', () => {
  const s = fixed(0);
  no(s, 1, { type: 'flip', i: 0 }, '상대 차례');
  for (const i of [undefined, -1, 24, 1.5, '3', null]) no(s, 0, { type: 'flip', i });
  for (const bad of [null, 'x', {}, { type: 'pick', i: 0 }]) no(s, 0, bad);
  flip(s, 0, 4);
  no(s, 0, { type: 'flip', i: 4 }, '같은 카드 두 번');
  flip(s, 0, 5);                                  // 짝
  no(s, 0, { type: 'flip', i: 5 }, '이미 찾은 카드');
  no(s, 1, { type: 'flip', i: 0 }, '짝 찾으면 같은 사람이 한 번 더');
});

test('같은 그림 찾기: 짝이면 +1쌍·앞면 고정·한 번 더, 아니면 상대가 첫 장을 뒤집을 때까지 둘 다 보임', () => {
  const s = fixed(1);
  flip(s, 1, 0);
  let v0 = assertNoLeak(s, 0), v1 = assertNoLeak(s, 1);
  assert.deepEqual(v0.cards[0], { state: 'up', pic: PICS[0], miss: false }, '첫 장은 둘 다 봄');
  assert.equal(v1.second, true); assert.equal(v1.myTurn, true); assert.equal(v0.myTurn, false);
  flip(s, 1, 1);
  assert.deepEqual(s.pts, [0, 1]);
  v0 = assertNoLeak(s, 0);
  assert.deepEqual(v0.cards[0], { state: 'found', pic: PICS[0], by: 'opp' });
  assert.deepEqual(G.view(s, 1).cards[1], { state: 'found', pic: PICS[0], by: 'me' });
  assert.equal(G.view(s, 1).myTurn, true, '한 번 더'); assert.deepEqual(G.view(s, 1).last, { by: 'me', cards: [0, 1], match: true });
  assert.equal(G.view(s, 1).left, 11);
  // 짝이 아님: 2(🐱)와 4(🐰)
  flip(s, 1, 2); flip(s, 1, 4);
  v0 = assertNoLeak(s, 0); v1 = assertNoLeak(s, 1);
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false); assert.equal(v0.second, false);
  for (const v of [v0, v1]) {
    assert.deepEqual(v.cards[2], { state: 'up', pic: PICS[1], miss: true });
    assert.deepEqual(v.cards[4], { state: 'up', pic: PICS[2], miss: true });
  }
  assert.deepEqual(v0.last, { by: 'opp', cards: [2, 4], match: false });
  // 상대(0)가 첫 장을 뒤집으면 두 장은 다시 엎어짐
  flip(s, 0, 7);
  v0 = assertNoLeak(s, 0); v1 = assertNoLeak(s, 1);
  for (const v of [v0, v1]) {
    assert.deepEqual(v.cards[2], { state: 'down', pic: null });
    assert.deepEqual(v.cards[4], { state: 'down', pic: null });
    assert.equal(v.cards[7].pic, PICS[3]);
  }
  flip(s, 0, 3);                                  // 🐱 ≠ 🐻
  assert.equal(s.turn, 1);
  // 보이는 짝 아닌 카드를 첫 장으로 다시 뒤집을 수 있음
  flip(s, 1, 3);
  assert.deepEqual(G.view(s, 1).cards[3], { state: 'up', pic: PICS[1], miss: false });
  assert.deepEqual(G.view(s, 1).cards[7], { state: 'down', pic: null });
  flip(s, 1, 2);
  assert.deepEqual(s.pts, [0, 2]);
});

test('같은 그림 찾기: 다 찾으면 쌍이 많은 쪽 승, 같으면 무승부, 끝나면 못 뒤집음', () => {
  const s = fixed(0);
  for (let p = 0; p < 12; p++) flip(s, 0, 2 * p), flip(s, 0, 2 * p + 1);
  assert.deepEqual(G.result(s), { winner: 0, score: [12, 0], unit: '쌍' });
  no(s, 0, { type: 'flip', i: 0 });
  const v = assertNoLeak(s, 1);
  assert.equal(v.over, true); assert.equal(v.myTurn, false); assert.equal(v.left, 0);

  const t = fixed(0);
  // 0번 자리: 6쌍, 그 사이 한 번 틀려서 1번 자리가 나머지 6쌍
  for (let p = 0; p < 6; p++) flip(t, 0, 2 * p), flip(t, 0, 2 * p + 1);
  flip(t, 0, 12); flip(t, 0, 14);
  for (let p = 6; p < 12; p++) flip(t, 1, 2 * p), flip(t, 1, 2 * p + 1);
  assert.equal(G.result(t).winner, -1); assert.deepEqual(G.result(t).score, [6, 6]);
});

test('같은 그림 찾기: 짝 못 찾은 차례가 둘이 합쳐 100번이면 그때 쌍 수로 끝, 숨은 그림 공개', () => {
  const s = fixed(0);
  flip(s, 0, 0); flip(s, 0, 1);                  // 0번 자리 1쌍
  for (let k = 0; k < 99; k++) { const seat = s.turn; flip(s, seat, 2); flip(s, seat, 4); }
  assert.equal(s.over, false); assert.equal(G.view(s, 0).missesLeft, 1);
  const seat = s.turn;
  flip(s, seat, 6); flip(s, seat, 8);
  assert.equal(s.over, true);
  const r = G.result(s);
  assert.equal(r.winner, 0); assert.deepEqual(r.score, [1, 0]); assert.match(r.reason, /100번/);
  const v = G.view(s, 1);
  assert.ok(v.cards.every((x, i) => x.pic === PICS[s.cards[i]]), '끝나면 전부 공개');
});

test('같은 그림 찾기: 상태를 JSON으로 저장·복원해도 이어서 함', () => {
  let s = fixed(0);
  flip(s, 0, 2);
  s = JSON.parse(JSON.stringify(s));
  flip(s, 0, 5);
  s = JSON.parse(JSON.stringify(s));
  assertNoLeak(s, 1);
  flip(s, 1, 2); flip(s, 1, 3);
  assert.deepEqual(s.pts, [0, 1]);
});

/** 화면 데이터만 보고 두는 무작위 행동(본 그림을 기억하는 정도는 seat별 memory로) */
function randomAction(v, rng, memory) {
  v.cards.forEach((x, i) => { if (x.pic) memory[i] = x.pic; else if (x.state === 'found') delete memory[i]; });
  for (const [i, x] of v.cards.entries()) if (x.state === 'found') delete memory[i];
  if (!v.myTurn) return null;
  const can = v.cards.map((x, i) => (x.state === 'down' || (x.state === 'up' && x.miss) ? i : -1)).filter(i => i >= 0);
  const smart = rng() < 0.6;
  if (v.second) {
    const first = v.cards.findIndex(x => x.state === 'up' && !x.miss);
    const known = can.find(i => i !== first && memory[i] === v.cards[first].pic);
    if (smart && known != null) return { type: 'flip', i: known };
    return { type: 'flip', i: pick(rng, can.filter(i => i !== first)) };
  }
  if (smart) {
    const seen = new Map();
    for (const i of can) if (memory[i]) { if (seen.has(memory[i])) return { type: 'flip', i: seen.get(memory[i]) }; seen.set(memory[i], i); }
  }
  return { type: 'flip', i: pick(rng, can) };
}

test('같은 그림 찾기: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 그림 안 샘, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(53);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { all: 0, cap: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const memory = [{}, {}];
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 600, '끝나지 않음');
      if (steps % 41 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      assertNoLeak(room.state, 0); assertNoLeak(room.state, 1);
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        assert.equal(typeof render(v, ctx(seat)), 'string');
        if (game % 5 === 0) memory[seat] = {};                  // 가끔은 기억 없이(수 제한까지 가 보기)
        const a = randomAction(v, rng, memory[seat]);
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
    ends[v.left === 0 ? 'all' : 'cap']++;
    assert.ok(v.cards.every(x => x.pic), '끝나면 전부 공개');
    assert.match(render(v, ctx(0)), /pairs-board/);
  }
  assert.ok(ends.all > 0 && ends.cap > 0, `끝 방식이 골고루 ${JSON.stringify(ends)}`);
});

test('같은 그림 찾기 화면: 24칸, 내 차례엔 엎어진 카드 누르면 뒤집기, 찾은 짝은 자리별 테두리', () => {
  const s = fixed(0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="pairs-card/g) || []).length, 24);
  assert.deepEqual(sends(html).map(a => a.i), range(0, 23));
  assert.ok(sends(html).every(a => a.type === 'flip'));
  for (const p of PICS) assert.ok(!html.includes(p), '엎어진 그림은 화면에도 없음');
  assert.equal(sends(render(G.view(s, 1), ctx(1))).length, 0, '상대 차례엔 누를 것 없음');
  assert.match(render(G.view(s, 1), ctx(1)), /상대가 카드를 고르는 중/);
  flip(s, 0, 0);
  html = render(G.view(s, 0), ctx(0));
  assert.ok(!sends(html).some(a => a.i === 0), '뒤집은 카드는 또 못 누름');
  assert.match(html, /두 번째 카드/); assert.match(html, /pairs-now/);
  flip(s, 0, 1);
  html = render(G.view(s, 0), ctx(0));
  assert.match(html, /pairs-found pairs-me/); assert.match(html, /한 번 더/);
  assert.match(render(G.view(s, 1), ctx(1)), /pairs-found pairs-opp/);
  flip(s, 0, 2); flip(s, 0, 4);
  html = render(G.view(s, 1), ctx(1));
  assert.equal((html.match(/pairs-miss/g) || []).length, 2); assert.match(html, /짝이 아니에요/);
  assert.ok(sends(html).some(a => a.i === 2), '보이는 짝 아닌 카드도 첫 장으로 누를 수 있음');
  assert.ok(html.includes(PICS[1]) && html.includes(PICS[2]));
  flip(s, 1, 8);
  html = render(G.view(s, 0), ctx(0));
  assert.ok(!html.includes(PICS[1]) && !html.includes(PICS[2]), '상대가 첫 장을 뒤집으면 다시 엎어짐');
  assert.doesNotMatch(html, /짝이 아니에요/);
  // 끝난 화면
  while (!s.over) { const seat = s.turn, i = s.owner.findIndex(o => o == null); flip(s, seat, i); if (!s.over && s.up != null) flip(s, seat, s.cards.findIndex((p, k) => k !== i && p === s.cards[i] && s.owner[k] == null)); }
  html = render(G.view(s, 0), ctx(0));
  assert.equal(sends(html).length, 0); assert.match(html, /모든 짝을 찾았어요/);
});
