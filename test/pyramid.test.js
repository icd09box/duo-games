// 수식 피라미드: 왼쪽부터 계산, 부르기·다 찾았어요 점수, 60번 제한, 남은 정답 숨김, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { calc, solutionsFor, ROWS } from '../js/games/pyramid.js';
import render from '../js/ui/board/pyramid.js';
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

// 손으로 계산하기 쉬운 타일
const T = [['+', 2], ['×', 3], ['−', 4], ['÷', 2], ['+', 5], ['×', 2], ['÷', 3], ['−', 1], ['+', 1], ['×', 1]].map(([op, n]) => ({ op, n }));
function fixed(targets = [9, 2, 6, 7, 3]) {
  const s = G.create(seeded(1), 0);
  s.tiles = T.map(t => ({ ...t })); s.targets = targets;
  return s;
}

test('수식 피라미드: 고른 순서대로 왼쪽부터 계산, 첫 타일 기호는 무시, ÷는 나누어떨어질 때만', () => {
  assert.equal(calc(T, [0, 1, 2]), 2);        // 2 × 3 − 4
  assert.equal(calc(T, [2, 4, 1]), 27);       // (4 + 5) × 3, 곱셈 먼저 아님
  assert.equal(calc(T, [3, 4, 0]), 9);        // 첫 타일 ÷ 2는 무시: 2 + 5 + 2
  assert.equal(calc(T, [4, 3, 0]), null);     // 5 ÷ 2 안 나누어떨어짐
  assert.equal(calc(T, [5, 3, 2]), -3);       // 2 ÷ 2 − 4
  assert.equal(calc(T, [1, 6, 9]), 1);        // 3 ÷ 3 × 1
  const sols = solutionsFor(T, 9);
  assert.ok(sols.length >= 2);
  for (const t of sols) assert.equal(calc(T, t), 9);
  assert.ok(sols.some(t => t.join() === '3,4,0'));
  assert.deepEqual(ROWS.flat(), range(0, 9), '피라미드 1·2·3·4장');
});

test('수식 피라미드: 만들 때 타일 10장, 목표 5개는 서로 다르고 정답이 2개 이상, rng만 씀', () => {
  const orig = Math.random;
  Math.random = () => { throw new Error('Math.random 쓰면 안 돼요'); };
  try {
    for (let seed = 1; seed < 60; seed++) {
      const s = G.create(seeded(seed), seed % 2);
      assert.equal(s.tiles.length, 10);
      for (const t of s.tiles) { assert.ok(['+', '−', '×', '÷'].includes(t.op)); assert.ok(Number.isInteger(t.n) && t.n >= 1 && t.n <= 9); }
      assert.equal(s.targets.length, 5); assert.equal(new Set(s.targets).size, 5);
      for (const x of s.targets) assert.ok(solutionsFor(s.tiles, x).length >= 2, `목표 ${x}`);
      ok(s, 0, { type: 'claim', tiles: [0, 1, 2] }); ok(s, 1, { type: 'done' });
    }
  } finally { Math.random = orig; }
  assert.deepEqual(G.create(seeded(5), 0), G.create(seeded(5), 1), '같은 rng면 같은 판');
});

test('수식 피라미드: 부르기 — 새 답 +1, 이미 나온 답·틀림·안 나누어떨어짐 −1(0 아래로 안 내려감)', () => {
  const s = fixed();
  for (const tiles of [undefined, 'x', [0, 1], [0, 1, 2, 3], [0, 0, 1], [0, 1, 10], [0, 1, -1], [0, 1, 1.5], [0, 1, '2'], [0, 1, null]]) no(s, 0, { type: 'claim', tiles });
  for (const bad of [null, 'x', {}, { type: 'zzz' }]) no(s, 0, bad);
  assert.equal(s.moves, 0, '잘못된 요청은 행동으로 안 셈');
  ok(s, 1, { type: 'claim', tiles: [0, 1, 2] });            // 2 ≠ 9, 0점이라 그대로
  assert.deepEqual(s.pts, [0, 0]); assert.equal(s.last.why, 'wrong'); assert.equal(s.last.gain, 0);
  ok(s, 0, { type: 'claim', tiles: [3, 4, 0] });            // 9 새 답
  assert.deepEqual(s.pts, [1, 0]);
  ok(s, 1, { type: 'claim', tiles: [3, 4, 0] });            // 이미 나온 답
  assert.deepEqual(s.pts, [1, 0]); assert.equal(s.last.why, 'dup');
  ok(s, 0, { type: 'claim', tiles: [3, 4, 0] });            // 내가 찾은 것도 다시 부르면 −1
  assert.deepEqual(s.pts, [0, 0]);
  ok(s, 0, { type: 'claim', tiles: [3, 4, 0].reverse() });  // 순서가 다르면 다른 묶음: 2 + 5 ÷ 2 → 안 나누어떨어짐
  assert.equal(s.last.why, 'div');
  s.pts = [4, 4];
  ok(s, 1, { type: 'claim', tiles: [4, 3, 0] });
  assert.deepEqual(s.pts, [4, 3]); assert.equal(s.last.why, 'div'); assert.equal(s.last.gain, -1);
  ok(s, 1, { type: 'claim', tiles: [0, 1, 2] });
  assert.deepEqual(s.pts, [4, 2]); assert.equal(s.last.why, 'wrong');
  assert.equal(s.moves, 7);
  const v = G.view(s, 1);
  assert.deepEqual(v.found, [{ tiles: [3, 4, 0], by: 'opp' }]);
  assert.deepEqual(G.view(s, 0).found, [{ tiles: [3, 4, 0], by: 'me' }]);
  assert.equal(v.myTurn, true); assert.equal(G.view(s, 0).myTurn, true, '빨리 하기: 둘 다 할 수 있음');
});

test('수식 피라미드: 다 찾았어요 — 남아 있으면 −1, 정말 없으면 +3과 다음 라운드, 5라운드 뒤 끝', () => {
  const s = fixed();
  const sols9 = solutionsFor(s.tiles, 9);
  s.pts = [2, 2];
  ok(s, 0, { type: 'done' });
  assert.deepEqual(s.pts, [1, 2]); assert.equal(s.round, 1); assert.equal(s.last.why, 'left');
  sols9.forEach((t, k) => ok(s, k % 2, { type: 'claim', tiles: t }));
  assert.equal(s.round, 1, '다 찾아도 누군가 "다 찾았어요"를 해야 넘어감');
  ok(s, 1, { type: 'done' });
  assert.equal(s.round, 2); assert.equal(s.found.length, 0); assert.equal(s.moves, 0);
  const expect1 = 2 + 3 + sols9.filter((_, k) => k % 2 === 1).length;
  assert.equal(s.pts[1], expect1);
  const v = G.view(s, 0);
  assert.equal(v.target, 2); assert.equal(v.round, 2);
  assert.equal(v.lastRound.round, 1); assert.equal(v.lastRound.end, 'done'); assert.equal(v.lastRound.by, 'opp');
  assert.equal(v.lastRound.sols.length, sols9.length);
  assert.ok(v.lastRound.sols.every(x => x.by === 'me' || x.by === 'opp'));
  assert.equal(v.history[0].total, sols9.length);
  // 남은 라운드는 바로 끝내기(정답 다 부르고 다 찾았어요)
  for (let r = 2; r <= 5; r++) {
    for (const t of solutionsFor(s.tiles, s.targets[r - 1])) ok(s, 0, { type: 'claim', tiles: t });
    assert.equal(G.result(s), null);
    ok(s, 0, { type: 'done' });
  }
  assert.equal(s.over, true);
  const r = G.result(s);
  assert.equal(r.winner, s.pts[0] > s.pts[1] ? 0 : s.pts[0] < s.pts[1] ? 1 : -1);
  assert.deepEqual(r.score, s.pts); assert.equal(r.unit, '점');
  no(s, 0, { type: 'done' }, '끝난 게임'); no(s, 1, { type: 'claim', tiles: [0, 1, 2] });
  const end = G.view(s, 1);
  assert.equal(end.over, true); assert.equal(end.myTurn, false); assert.equal(end.target, null);
  assert.equal(end.lastRound.round, 5); assert.equal(end.history.length, 5);
});

test('수식 피라미드: 같은 점수면 무승부', () => {
  const s = fixed();
  for (let r = 1; r <= 5; r++) {
    const sols = solutionsFor(s.tiles, s.targets[r - 1]);
    sols.forEach(t => ok(s, 0, { type: 'claim', tiles: t }));
    ok(s, 1, { type: 'done' });
  }
  s.pts = [7, 7];
  assert.equal(G.result(s).winner, -1);
});

test('수식 피라미드: 라운드에 둘이 합쳐 60번 행동하면 정답 공개하고 다음 라운드', () => {
  const s = fixed();
  for (let k = 0; k < 59; k++) ok(s, k % 2, { type: 'claim', tiles: [0, 1, 2] });
  assert.equal(s.round, 1); assert.equal(G.view(s, 0).movesLeft, 1);
  ok(s, 1, { type: 'done' });
  assert.equal(s.round, 2);
  const v = G.view(s, 0);
  assert.equal(v.lastRound.end, 'limit'); assert.equal(v.lastRound.by, null);
  assert.ok(v.lastRound.sols.length >= 2 && v.lastRound.sols.every(x => x.by === null), '아무도 못 찾음');
  assert.equal(v.movesLeft, 60);
});

test('수식 피라미드: 이번 라운드의 남은 정답(개수·묶음)은 화면 데이터에 없음', () => {
  const s = fixed();
  const sols = solutionsFor(s.tiles, 9);
  ok(s, 0, { type: 'claim', tiles: sols[0] });
  for (const seat of [0, 1]) {
    const v = G.view(s, seat), json = JSON.stringify(v);
    assert.equal(v.lastRound, null); assert.deepEqual(v.history, []);
    for (const t of sols.slice(1)) assert.ok(!json.includes(JSON.stringify(t)), `남은 정답 ${t}가 보임`);
    assert.ok(Object.keys(v).every(k => !/^(sols|solutions|total|left|remain|remaining)$/i.test(k)));
    assert.ok(!json.includes('targets'), '다음 라운드 목표도 안 보임');
  }
});

test('수식 피라미드: 상태를 JSON으로 저장·복원해도 이어서 함', () => {
  let s = G.create(seeded(9), 0);
  const t0 = s.targets[0], sols = solutionsFor(s.tiles, t0);
  ok(s, 0, { type: 'claim', tiles: sols[0] });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'claim', tiles: sols[0] });
  for (const t of sols.slice(1)) ok(s, 1, { type: 'claim', tiles: t });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'done' });
  assert.equal(s.round, 2);
  assert.equal(G.view(JSON.parse(JSON.stringify(s)), 0).lastRound.sols.length, sols.length);
});

/** 화면 데이터만 보고 하는 무작위 행동: 가끔은 직접 계산해서 맞는 답을 부름 */
function randomAction(v, rng, good) {
  if (!v.myTurn) return null;
  const x = rng();
  if (x < good) {
    const left = solutionsFor(v.tiles, v.target).filter(t => !v.found.some(f => f.tiles.join() === t.join()));
    return left.length && rng() < 0.85 ? { type: 'claim', tiles: pick(rng, left) } : { type: 'done' };
  }
  if (x < good + 0.04) return { type: 'done' };
  return { type: 'claim', tiles: shuffle(range(0, 9), rng).slice(0, 3) };
}
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.5) return { pick: shuffle(range(0, 9), rng).slice(0, Math.floor(rng() * 4)), pr: v.round };
  if (x < 0.6) return { pick: [0, 1, 2], pr: v.round - 1 };
  if (x < 0.7) return { pick: [0, 0, 1], pr: v.round };
  if (x < 0.8) return { pick: 'x', pr: 'y' };
  return {};
}

test('수식 피라미드: 무작위로 끝까지 30판(방을 거쳐, 둘이 아무 때나, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(31);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { done: 0, limit: 0 }, wins = { 0: 0, 1: 0, '-1': 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const good = game % 4 === 0 ? 0.01 : 0.4;
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 400, '끝나지 않음');
      if (steps % 37 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of shuffle([0, 1], rng)) {               // 누가 먼저 보낼지 무작위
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
      assert.match(render(v, ctx(seat)), /pyramid-board/);
    }
  }
  assert.ok(ends.done > 0 && ends.limit > 0, `라운드 끝 방식이 골고루 ${JSON.stringify(ends)}`);
  assert.ok(wins[0] + wins[1] > 0);
});

test('수식 피라미드 화면: 타일 고르기(순서 번호) → 미리보기 → 부르기, 다 찾았어요, 정답 공개', () => {
  const s = fixed();
  let v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.equal((html.match(/class="pyramid-tile/g) || []).length, 10);
  assert.equal((html.match(/pyramid-row/g) || []).length, 4);
  assert.match(html, /목표 <b>9<\/b>/);
  assert.deepEqual(sends(html), [{ type: 'done' }]);
  assert.equal(sendLocals(html).length, 0, '3장 고르기 전엔 부르기 못 함');
  assert.deepEqual(locals(html).filter(l => l.pick.length === 1).map(l => l.pick[0]).sort((a, b) => a - b), range(0, 9), '모든 타일 누를 수 있음');
  // 2장 고름: 계산 과정과 번호
  html = render(v, ctx(0, { pick: [3, 4], pr: 1 }));
  assert.match(html, /2 \+ 5 = 7/); assert.match(html, /pyramid-order">1</); assert.match(html, /pyramid-order">2</);
  assert.ok(locals(html).some(l => l.pick.join() === '3,4,0'), '다음 타일을 누르면 3장 경로');
  assert.ok(locals(html).some(l => l.pick.join() === '4'), '고른 타일을 다시 누르면 빠짐');
  // 3장: 목표와 같음, 부르기
  html = render(v, ctx(0, { pick: [3, 4, 0], pr: 1 }));
  assert.match(html, /7 \+ 2 = 9/); assert.match(html, /목표와 같아요/);
  assert.deepEqual(sendLocals(html), [{ type: 'claim', tiles: '$pick' }]);
  assert.ok(!locals(html).some(l => l.pick && l.pick.length === 4), '3장이면 더 못 고름');
  // 나누어떨어지지 않음
  assert.match(render(v, ctx(0, { pick: [4, 3, 0], pr: 1 })), /나누어떨어지지 않아요/);
  // 다른 라운드에서 고른 것·이상한 값은 무시
  for (const local of [{ pick: [3, 4, 0], pr: 2 }, { pick: [3, 3, 0], pr: 1 }, { pick: [1, 2, 3, 4], pr: 1 }, { pick: 'x', pr: 1 }, { pick: [99], pr: 1 }]) {
    assert.equal(sendLocals(render(v, ctx(0, local))).length, 0, JSON.stringify(local));
  }
  // 부른 뒤: 지난 행동 띠, 나온 답 목록
  ok(s, 1, { type: 'claim', tiles: [3, 4, 0] });
  html = render(G.view(s, 0), ctx(0, { pick: [3, 4, 0], pr: 1 }));
  assert.match(html, /상대가 2 \+ 5 \+ 2 = 9 → 새 답!/); assert.match(html, /이미 상대가 찾은 답이에요/);
  assert.match(html, /나온 답 <b>1<\/b>/);
  // 라운드 끝: 정답 공개 상자
  for (const t of solutionsFor(s.tiles, 9)) if (t.join() !== '3,4,0') ok(s, 0, { type: 'claim', tiles: t });
  ok(s, 0, { type: 'done' });
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /1라운드 정답 \(목표 9\)/); assert.match(html, /상대가 &quot;다 찾았어요&quot;로 끝냈어요/);
  assert.match(html, /<details class="pyramid-reveal" open>/);
  assert.match(html, /목표 <b>2<\/b>/);
  // 끝난 화면
  ok(s, 1, { type: 'done' });
  assert.equal(s.round, 2, '남아 있으면 −1점일 뿐');
  while (!s.over) ok(s, (s.moves % 2), { type: 'claim', tiles: [0, 1, 2] });
  html = render(G.view(s, 0), ctx(0, { pick: [1, 2, 3], pr: 5 }));
  assert.equal(sends(html).length + sendLocals(html).length + locals(html).length, 0, '끝나면 누를 것 없음');
  assert.match(html, /5라운드 정답/); assert.match(html, /행동 다 씀/);
});
