// 셋 맞추기: 합 판정, 합!·결! 점수, 60번 제한, 남은 합 숨김, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { isHap, hapsOf, attrsOf } from '../js/games/gyulhap.js';
import render from '../js/ui/board/gyulhap.js';
import { shuffle, range } from '../js/games/util.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sends = html => [...html.matchAll(/data-send='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const sendLocals = html => [...html.matchAll(/data-send-local='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const locals = html => [...html.matchAll(/data-local='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));

// 합이 6개인 판(카드 번호 = 모양×9 + 색×3 + 바탕): 자리 [0,1,2] [0,3,4] [0,5,6] [3,7,8] [4,5,7] [4,6,8]
const B = [0, 1, 2, 13, 26, 9, 18, 4, 22];
function fixed() {
  const s = G.create(seeded(1), 0);
  s.boards[0] = B.slice();
  return s;
}

test('셋 맞추기: 속성마다 셋 다 같거나 셋 다 다르면 합', () => {
  assert.deepEqual(attrsOf(14), { shape: 1, color: 1, fill: 2 });
  assert.ok(isHap(0, 1, 2), '모양·색 같고 바탕 셋 다 다름');
  assert.ok(isHap(0, 13, 26), '셋 다 다 다름');
  assert.ok(isHap(0, 9, 18), '모양만 다 다름');
  assert.ok(!isHap(0, 1, 3), '바탕이 둘만 같음');
  assert.ok(!isHap(0, 9, 19), '바탕이 둘만 같음');
  // 아무 두 장이든 합을 이루는 셋째 카드는 꼭 하나
  for (let a = 0; a < 27; a++) for (let b = a + 1; b < 27; b++) {
    assert.equal(range(0, 26).filter(c => c !== a && c !== b && isHap(a, b, c)).length, 1);
  }
  const haps = hapsOf(B);
  assert.deepEqual(haps, [[0, 1, 2], [0, 3, 4], [0, 5, 6], [3, 7, 8], [4, 5, 7], [4, 6, 8]]);
  for (const t of haps) assert.ok(t[0] < t[1] && t[1] < t[2] && isHap(B[t[0]], B[t[1]], B[t[2]]));
  assert.equal(hapsOf(range(0, 8)).length, 12, '한 모양 9장이면 합 12개');
});

test('셋 맞추기: 라운드마다 서로 다른 9장, 합이 하나 이상, rng만 씀', () => {
  const orig = Math.random;
  Math.random = () => { throw new Error('Math.random 쓰면 안 돼요'); };
  try {
    for (let seed = 1; seed < 40; seed++) {
      const s = G.create(seeded(seed), seed % 2);
      assert.equal(s.boards.length, 5);
      for (const b of s.boards) {
        assert.equal(b.length, 9); assert.equal(new Set(b).size, 9);
        assert.ok(b.every(k => Number.isInteger(k) && k >= 0 && k <= 26));
        assert.ok(hapsOf(b).length >= 1);
      }
      ok(s, 0, { type: 'hap', cards: [0, 1, 2] }); ok(s, 1, { type: 'gyul' });
    }
  } finally { Math.random = orig; }
  assert.deepEqual(G.create(seeded(3), 0), G.create(seeded(3), 1));
});

test('셋 맞추기: 합! — 새 합 +1, 이미 나온 합(순서 무관)·합 아님 −1(0 아래로 안 내려감)', () => {
  const s = fixed();
  for (const cards of [undefined, 'x', [0, 1], [0, 1, 2, 3], [0, 0, 1], [0, 1, 9], [0, 1, -1], [0, 1, 1.5], [0, 1, '2'], [0, 1, null]]) no(s, 0, { type: 'hap', cards });
  for (const bad of [null, 'x', {}, { type: 'zzz' }, { type: 'claim', tiles: [0, 1, 2] }]) no(s, 0, bad);
  assert.equal(s.moves, 0);
  ok(s, 0, { type: 'hap', cards: [0, 1, 3] });   // 합 아님, 0점이라 그대로
  assert.deepEqual(s.pts, [0, 0]); assert.equal(s.last.why, 'no'); assert.equal(s.last.gain, 0);
  ok(s, 1, { type: 'hap', cards: [2, 0, 1] });   // 새 합, 정렬해서 기록
  assert.deepEqual(s.pts, [0, 1]); assert.deepEqual(s.found, [{ cards: [0, 1, 2], seat: 1 }]);
  ok(s, 0, { type: 'hap', cards: [1, 2, 0] });   // 이미 나온 합
  assert.equal(s.last.why, 'dup'); assert.deepEqual(s.pts, [0, 1]);
  ok(s, 1, { type: 'hap', cards: [0, 1, 2] });   // 내가 찾은 것도 다시 외치면 −1
  assert.deepEqual(s.pts, [0, 0]);
  s.pts = [3, 3];
  ok(s, 0, { type: 'hap', cards: [0, 1, 3] });
  assert.deepEqual(s.pts, [2, 3]); assert.equal(s.last.gain, -1);
  const v = G.view(s, 0);
  assert.deepEqual(v.found, [{ cards: [0, 1, 2], by: 'opp' }]);
  assert.equal(v.myTurn, true); assert.equal(G.view(s, 1).myTurn, true, '빨리 하기: 둘 다 할 수 있음');
  assert.equal(v.cards.length, 9); assert.deepEqual(v.cards[3], attrsOf(13));
});

test('셋 맞추기: 결! — 남아 있으면 −1, 다 나왔으면 +3과 새 9장, 5라운드 뒤 끝', () => {
  const s = fixed();
  const haps = hapsOf(B);
  s.pts = [1, 0];
  ok(s, 0, { type: 'gyul' });
  assert.deepEqual(s.pts, [0, 0]); assert.equal(s.round, 1); assert.equal(s.last.why, 'left');
  haps.forEach((t, k) => ok(s, k % 2, { type: 'hap', cards: t }));
  assert.equal(s.round, 1, '다 나와도 누군가 결!을 해야 넘어감');
  ok(s, 1, { type: 'gyul' });
  assert.equal(s.round, 2); assert.equal(s.moves, 0); assert.deepEqual(s.found, []);
  assert.equal(s.pts[1], 3 + haps.filter((_, k) => k % 2 === 1).length);
  const v = G.view(s, 0);
  assert.deepEqual(v.cards, s.boards[1].map(attrsOf), '새 9장');
  assert.equal(v.lastRound.round, 1); assert.equal(v.lastRound.end, 'gyul'); assert.equal(v.lastRound.by, 'opp');
  assert.deepEqual(v.lastRound.cards, B.map(attrsOf));
  assert.equal(v.lastRound.haps.length, haps.length);
  assert.ok(v.lastRound.haps.every(x => x.by === 'me' || x.by === 'opp'));
  for (let r = 2; r <= 5; r++) {
    for (const t of hapsOf(s.boards[r - 1])) ok(s, 0, { type: 'hap', cards: t });
    assert.equal(G.result(s), null);
    ok(s, 0, { type: 'gyul' });
  }
  assert.equal(s.over, true);
  const r = G.result(s);
  assert.equal(r.winner, 0); assert.deepEqual(r.score, s.pts); assert.equal(r.unit, '점');
  no(s, 1, { type: 'gyul' }); no(s, 0, { type: 'hap', cards: [0, 1, 2] });
  const end = G.view(s, 1);
  assert.equal(end.over, true); assert.equal(end.myTurn, false); assert.equal(end.cards, null);
  assert.equal(end.lastRound.round, 5); assert.equal(end.history.length, 5);
  s.pts = [6, 6];
  assert.equal(G.result(s).winner, -1, '같은 점수면 무승부');
});

test('셋 맞추기: 라운드에 둘이 합쳐 60번 행동하면 남은 합 공개하고 다음 라운드', () => {
  const s = fixed();
  ok(s, 0, { type: 'hap', cards: [0, 1, 2] });
  for (let k = 1; k < 59; k++) ok(s, k % 2, { type: 'hap', cards: [0, 1, 3] });
  assert.equal(s.round, 1); assert.equal(G.view(s, 0).movesLeft, 1);
  ok(s, 1, { type: 'gyul' });
  assert.equal(s.round, 2);
  const v = G.view(s, 1);
  assert.equal(v.lastRound.end, 'limit'); assert.equal(v.lastRound.by, null);
  const byKey = Object.fromEntries(v.lastRound.haps.map(x => [x.cards.join(), x.by]));
  assert.equal(byKey['0,1,2'], 'opp');
  assert.equal(Object.values(byKey).filter(x => x === null).length, hapsOf(B).length - 1);
});

test('셋 맞추기: 이번 라운드의 남은 합(개수·묶음)과 다음 판은 화면 데이터에 없음', () => {
  const s = fixed();
  const haps = hapsOf(B);
  assert.ok(haps.length >= 2);
  ok(s, 0, { type: 'hap', cards: haps[0] });
  for (const seat of [0, 1]) {
    const v = G.view(s, seat), json = JSON.stringify(v);
    assert.equal(v.lastRound, null); assert.deepEqual(v.history, []);
    for (const t of haps.slice(1)) assert.ok(!json.includes(JSON.stringify(t)), `남은 합 ${t}가 보임`);
    assert.ok(Object.keys(v).every(k => !/^(haps|boards|board|total|left|remain|remaining)$/i.test(k)));
    assert.deepEqual(v.cards, B.map(attrsOf));
  }
});

test('셋 맞추기: 상태를 JSON으로 저장·복원해도 이어서 함', () => {
  let s = G.create(seeded(12), 1);
  const haps = hapsOf(s.boards[0]);
  ok(s, 1, { type: 'hap', cards: haps[0] });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'hap', cards: haps[0] });
  for (const t of haps.slice(1)) ok(s, 0, { type: 'hap', cards: t });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'gyul' });
  assert.equal(s.round, 2); assert.equal(s.pts[1], 4);
});

/** 화면 데이터(카드 속성)만 보고 합 찾기 */
function hapsFromView(cards) {
  const out = [];
  for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) for (let k = j + 1; k < 9; k++) {
    if (['shape', 'color', 'fill'].every(a => (cards[i][a] + cards[j][a] + cards[k][a]) % 3 === 0)) out.push([i, j, k]);
  }
  return out;
}
function randomAction(v, rng, good) {
  if (!v.myTurn) return null;
  const x = rng();
  if (x < good) {
    const left = hapsFromView(v.cards).filter(t => !v.found.some(f => f.cards.join() === t.join()));
    return left.length && rng() < 0.85 ? { type: 'hap', cards: shuffle(pick(rng, left), rng) } : { type: 'gyul' };
  }
  if (x < good + 0.04) return { type: 'gyul' };
  return { type: 'hap', cards: shuffle(range(0, 8), rng).slice(0, 3) };
}
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.5) return { pick: shuffle(range(0, 8), rng).slice(0, Math.floor(rng() * 4)), pr: v.round };
  if (x < 0.6) return { pick: [0, 1, 2], pr: v.round - 1 };
  if (x < 0.7) return { pick: [0, 0, 1], pr: v.round };
  if (x < 0.8) return { pick: { a: 1 }, pr: 'y' };
  return {};
}

test('셋 맞추기: 무작위로 끝까지 30판(방을 거쳐, 둘이 아무 때나, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(77);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { gyul: 0, limit: 0 }, wins = { 0: 0, 1: 0, '-1': 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const good = game % 4 === 0 ? 0.01 : 0.4;
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 400, '끝나지 않음');
      if (steps % 29 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of shuffle([0, 1], rng)) {
        const v = views[seat].game;
        assert.equal(typeof render(v, ctx(seat, randomLocal(v, rng))), 'string');
        const a = randomAction(v, rng, good);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, '아무도 할 수 없는 상태');
    }
    assert.equal(room.phase, 'over');
    wins[room.result.winner]++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.history.length, 5);
      for (const h of v.history) ends[h.end]++;
      assert.ok(v.pts.every(p => p >= 0));
      assert.match(render(v, ctx(seat)), /gyulhap-reveal/);
    }
  }
  assert.ok(ends.gyul > 0 && ends.limit > 0, `라운드 끝 방식이 골고루 ${JSON.stringify(ends)}`);
  assert.ok(wins[0] + wins[1] > 0);
});

test('셋 맞추기 화면: SVG 카드 9장, 3장 고르기 → 합!, 결!, 지난 라운드 공개', () => {
  const s = fixed();
  const v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.equal((html.match(/class="gyulhap-card/g) || []).length, 9);
  assert.equal((html.match(/<svg/g) || []).length, 9, '도형은 SVG');
  assert.match(html, /<circle/); assert.match(html, /<polygon/); assert.match(html, /<rect/);
  assert.match(html, /gyulhap-f0/); assert.match(html, /gyulhap-f1/); assert.match(html, /gyulhap-f2/);
  assert.match(html, /aria-label="1번 빨강 원, 흰색 바탕"/);
  assert.deepEqual(sends(html), [{ type: 'gyul' }]);
  assert.equal(sendLocals(html).length, 0);
  assert.deepEqual(locals(html).filter(l => l.pick.length === 1).map(l => l.pick[0]).sort(), range(0, 8));
  html = render(v, ctx(0, { pick: [4, 0], pr: 1 }));
  assert.equal((html.match(/gyulhap-sel/g) || []).length, 2);
  assert.ok(locals(html).some(l => l.pick.join() === '4,0,8'));
  assert.ok(locals(html).some(l => l.pick.join() === '0'), '고른 카드를 다시 누르면 빠짐');
  html = render(v, ctx(0, { pick: [4, 0, 8], pr: 1 }));
  assert.deepEqual(sendLocals(html), [{ type: 'hap', cards: '$pick' }]);
  assert.match(html, /gyulhap-off/);
  assert.doesNotMatch(html, /합이에요|합이 아니에요/, '고르는 중엔 합인지 알려 주지 않음');
  for (const local of [{ pick: [4, 0, 8], pr: 2 }, { pick: [1, 1, 2], pr: 1 }, { pick: [0, 1, 2, 3], pr: 1 }, { pick: 'x', pr: 1 }, { pick: [9], pr: 1 }]) {
    assert.equal(sendLocals(render(v, ctx(0, local))).length, 0, JSON.stringify(local));
  }
  // 지난 행동 띠
  ok(s, 1, { type: 'hap', cards: [0, 1, 2] });
  html = render(G.view(s, 0), ctx(0, { pick: [2, 1, 0], pr: 1 }));
  assert.match(html, /상대가 1·2·3 합! \+1점/); assert.match(html, /이미 상대가 찾은 합이에요/);
  ok(s, 0, { type: 'hap', cards: [0, 1, 3] });
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /상대가 1·2·4 → 합이 아니에요 \(.*바탕이 둘만 같아요\)/);
  // 라운드 끝 → 공개 상자(작은 판)
  for (const t of hapsOf(B).slice(1)) ok(s, 0, { type: 'hap', cards: t });
  ok(s, 0, { type: 'gyul' });
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /<details class="gyulhap-reveal" open>/); assert.match(html, /1라운드 합 \d+개/);
  assert.equal((html.match(/gyulhap-small/g) || []).length, 9);
  assert.match(html, /상대가 &quot;결!&quot;로 끝냈어요/);
  // 끝난 화면
  while (!s.over) ok(s, s.moves % 2, { type: 'hap', cards: [0, 1, 3] });
  html = render(G.view(s, 0), ctx(0, { pick: [0, 1, 2], pr: 5 }));
  assert.equal(sends(html).length + sendLocals(html).length + locals(html).length, 0, '끝나면 누를 것 없음');
  assert.match(html, /5라운드 합/);
});
