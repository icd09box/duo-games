// 육각 숫자: 판·줄 구성, 외우기 → 가리기, 고르기·없어요(맞음·틀림), 차례, 승리·40차례, 숨김 정보, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { CELLS, LINES, DIRS, lineOf, cellAt, matchingLines, GOAL, MAX_TURNS } from '../js/games/hexagon.js';
import render from '../js/ui/board/hexagon.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const R = seeded(77);
const ok = (s, seat, a) => { const r = G.act(s, seat, a, R); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a, R); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const attrs = (html, name) => [...html.matchAll(new RegExp(`data-${name}='([^']*)'`, 'g'))].map(m => JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')));
const sumOf = (nums, l) => l.reduce((n, i) => n + nums[i], 0);

function started(seed, first = 0) {
  const s = G.create(seeded(seed), first);
  ok(s, 0, { type: 'ready' }); ok(s, 1, { type: 'ready' });
  return s;
}
/** 목표를 맞히는 줄 / 틀리는 줄(안 쓴 것 중) */
const usedLines = s => new Set(s.used.map(u => u.line));
const hitOf = s => { const m = matchingLines(s); return m.length ? LINES[m[0]] : null; };
const missOf = s => LINES.find((l, i) => !usedLines(s).has(i) && sumOf(s.nums, l) !== s.target);
/** 목표를 지정(있는 합 / 없는 합) */
const setTarget = (s, exists) => {
  if (exists) { s.target = sumOf(s.nums, LINES.find((l, i) => !usedLines(s).has(i))); return; }
  const sums = new Set(LINES.filter((l, i) => !usedLines(s).has(i)).map(l => sumOf(s.nums, l)));
  for (let t = 6; t <= 27; t++) if (!sums.has(t)) { s.target = t; return; }
  s.target = 99;
};

test('육각 숫자: 칸 19개(반지름 2), 한 줄 세 칸 27묶음은 세 방향으로 이웃하게 이어짐', () => {
  assert.equal(CELLS.length, 19);
  assert.ok(CELLS.every(([q, r]) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 2));
  assert.equal(new Set(CELLS.map(c => c.join(','))).size, 19);
  assert.equal(LINES.length, 27);
  const dirCount = [0, 0, 0];
  for (const l of LINES) {
    const [a, b, c] = l.map(i => CELLS[i]);
    const d = [b[0] - a[0], b[1] - a[1]];
    assert.deepEqual([c[0] - b[0], c[1] - b[1]], d, '같은 방향으로 이어짐');
    const k = DIRS.findIndex(x => x[0] === d[0] && x[1] === d[1]);
    assert.ok(k >= 0); dirCount[k]++;
  }
  assert.deepEqual(dirCount, [9, 9, 9]);
  assert.equal(new Set(LINES.map(l => l.slice().sort((x, y) => x - y).join(','))).size, 27, '중복 없음');
  // 순서 무관하게 알아보고, 아닌 건 -1
  const c0 = cellAt(0, 0), e = cellAt(1, 0), w = cellAt(-1, 0), ne = cellAt(1, -1), n2 = cellAt(0, -1);
  assert.ok(lineOf([e, c0, w]) >= 0); assert.ok(lineOf([cellAt(-1, 1), c0, ne]) >= 0);
  for (const bad of [[c0, e, ne], [c0, e], [c0, e, w, n2], [c0, c0, e], [w, e, cellAt(2, 0)], 'x', null, [0, 1, 19], [0, 1, 1.5]]) assert.equal(lineOf(bad), -1, JSON.stringify(bad));
  for (let seed = 1; seed <= 20; seed++) {
    const s = G.create(seeded(seed), 0);
    assert.equal(s.nums.length, 19); assert.ok(s.nums.every(n => Number.isInteger(n) && n >= 1 && n <= 9));
  }
});

test('육각 숫자: 외우기 단계엔 숫자 전체가 보이고, 둘 다 다 외우면 가려진다(view에서 빠짐)', () => {
  const s = G.create(seeded(2), 1);
  let v = G.view(s, 0);
  assert.equal(v.stage, 'memorize'); assert.deepEqual(v.nums, s.nums); assert.equal(v.myTurn, true); assert.equal(v.target, null);
  no(s, 1, { type: 'none' }, '아직 외우는 중');
  ok(s, 1, { type: 'ready' }); ok(s, 1, { type: 'ready' });
  assert.equal(G.view(s, 1).myTurn, false); assert.equal(G.view(s, 0).oppReady, true);
  ok(s, 0, { type: 'ready' });
  v = G.view(s, 0);
  assert.equal(v.stage, 'play'); assert.ok(v.nums.every(n => n === null)); assert.equal(v.myTurn, false, 'first(1)부터');
  assert.equal(G.view(s, 1).myTurn, true);
  assert.ok(Number.isInteger(v.target) && v.target >= 3 && v.target <= 27);
  no(s, 0, { type: 'ready' }, '외우기 끝남');
});

test('육각 숫자: 가려진 숫자는 view 어디에도 새지 않는다(맞힌 줄만 공개)', () => {
  const s = started(3);
  setTarget(s, true);
  const hit = hitOf(s);
  ok(s, 0, { type: 'pick', cells: hit });
  const miss = missOf(s);
  ok(s, 1, { type: 'pick', cells: miss });   // 틀린 고르기도 값은 안 드러남
  const shown = new Set(hit);
  const t = JSON.parse(JSON.stringify(s));
  t.nums = t.nums.map((n, i) => (shown.has(i) ? n : (n % 9) + 1));
  for (const seat of [0, 1]) {
    const v = G.view(s, seat);
    assert.deepEqual(G.view(t, seat), v);
    assert.deepEqual(v.nums.map((n, i) => n != null && i).filter(x => x !== false), [...shown].sort((a, b) => a - b));
    assert.equal(render(G.view(t, seat), ctx(seat)), render(v, ctx(seat)), '화면도 똑같음');
  }
});

test('육각 숫자: 맞히면 +1·줄 공개(끝까지)·새 목표, 틀리면 차례만 넘어감(목표 그대로), 쓴 줄·잘못된 칸은 거절', () => {
  const s = started(4, 0);
  for (const cells of [undefined, 'x', [0, 1], [0, 1, 2, 3], [0, 0, 1], [0, 1, 19], [-1, 0, 1], [0, 1, 1.5], [0, 1, 5]]) no(s, 0, { type: 'pick', cells });
  for (const bad of [null, 'x', {}, { type: 'zzz' }]) no(s, 0, bad);
  setTarget(s, true);
  const hit = hitOf(s);
  no(s, 1, { type: 'pick', cells: hit }, '상대 차례');
  ok(s, 0, { type: 'pick', cells: hit.slice().reverse() });   // 순서 무관
  assert.deepEqual(s.pts, [1, 0]); assert.equal(s.turn, 1); assert.equal(s.turns, 1);
  let v = G.view(s, 1);
  assert.equal(v.myTurn, true); assert.deepEqual(v.last, { who: 'opp', kind: 'pick', cells: hit, ok: true, target: v.last.target, delta: 1 });
  assert.deepEqual(v.used, [{ cells: hit, who: 'opp' }]);
  for (const i of hit) assert.equal(v.nums[i], s.nums[i]);
  no(s, 1, { type: 'pick', cells: hit }, '이미 맞힌 줄');
  // 틀리면 점수 그대로, 목표 그대로, 차례 넘어감
  setTarget(s, true);
  const t0 = s.target, miss = missOf(s);
  ok(s, 1, { type: 'pick', cells: miss });
  assert.deepEqual(s.pts, [1, 0]); assert.equal(s.target, t0); assert.equal(s.turn, 0);
  v = G.view(s, 0);
  assert.equal(v.last.ok, false); assert.equal(v.last.delta, 0); assert.ok(miss.every(i => v.nums[i] === null || hit.includes(i)), '틀린 칸은 안 열림');
  // 맞힌 줄의 칸은 다른 줄의 일부로 다시 쓸 수 있음
  const shared = LINES.find(l => l.some(i => hit.includes(i)) && lineOf(l) !== lineOf(hit));
  s.target = sumOf(s.nums, shared);
  ok(s, 0, { type: 'pick', cells: shared });
  assert.deepEqual(s.pts, [2, 0]);
  assert.equal(G.view(s, 1).used.length, 2);
});

test('육각 숫자: "없어요" — 정말 없으면 +1·새 목표, 있으면 −1(0 아래 없음)·차례 넘어감', () => {
  const s = started(5, 1);
  setTarget(s, true);
  const t0 = s.target;
  ok(s, 1, { type: 'none' });
  assert.deepEqual(s.pts, [0, 0], '0점 아래로는 안 내려감'); assert.equal(s.turn, 0); assert.equal(s.target, t0);
  assert.deepEqual(G.view(s, 0).last, { who: 'opp', kind: 'none', cells: null, ok: false, target: t0, delta: 0 });
  s.pts = [2, 1];
  ok(s, 0, { type: 'none' });
  assert.deepEqual(s.pts, [1, 1]); assert.equal(G.view(s, 0).last.delta, -1);
  setTarget(s, false);
  assert.equal(matchingLines(s).length, 0);
  ok(s, 1, { type: 'none' });
  assert.deepEqual(s.pts, [1, 2]); assert.equal(G.view(s, 1).last.ok, true); assert.equal(G.view(s, 1).last.delta, 1);
  assert.equal(s.turn, 0);
  // 쓴 줄의 합은 "있는" 것으로 안 침
  const u = started(6, 0);
  const l = LINES[0];
  u.used.push({ line: 0, by: 1 });
  u.target = sumOf(u.nums, l);
  const same = LINES.some((x, i) => i !== 0 && sumOf(u.nums, x) === u.target);
  ok(u, 0, { type: 'none' });
  assert.equal(u.pts[0], same ? 0 : 1);
});

test('육각 숫자: 5점 먼저 내면 승리, 40차례가 지나면 점수로(같으면 무승부)', () => {
  const s = started(7, 0);
  s.pts = [GOAL - 1, 3];
  setTarget(s, true);
  ok(s, 0, { type: 'pick', cells: hitOf(s) });
  assert.deepEqual(G.result(s), { winner: 0, score: [GOAL, 3], unit: '점', reason: `${GOAL}점을 먼저 냈어요.` });
  no(s, 1, { type: 'none' }, '끝난 게임');
  const v = G.view(s, 1);
  assert.equal(v.over, true); assert.equal(v.stage, 'over'); assert.equal(v.myTurn, false); assert.deepEqual(v.nums, s.nums, '끝나면 전부 공개');

  const t = started(8, 1);
  t.turns = MAX_TURNS - 1; t.pts = [2, 2];
  setTarget(t, true);
  ok(t, 1, { type: 'pick', cells: missOf(t) });
  assert.deepEqual(G.result(t), { winner: -1, score: [2, 2], unit: '점', reason: `${MAX_TURNS}차례가 다 지났어요.` });

  const u = started(9, 0);
  u.turns = MAX_TURNS - 1; u.pts = [1, 3];
  setTarget(u, false);
  ok(u, 0, { type: 'none' });
  assert.equal(G.result(u).winner, 1); assert.deepEqual(G.result(u).score, [2, 3]);
  assert.equal(G.result(started(10)), null);
});

test('육각 숫자: 목표는 80%가 안 쓴 줄의 합, 20%는 6~27 아무 수', () => {
  let fromLine = 0, total = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const s = started(seed);
    total++;
    assert.ok(Number.isInteger(s.target) && s.target >= 3 && s.target <= 27);
    if (matchingLines(s).length) fromLine++;
  }
  assert.ok(fromLine / total > 0.7, `줄의 합에서 나온 목표 비율 ${fromLine}/${total}`);
  assert.ok(fromLine < total, '가끔은 없는 수가 나옴');
});

test('육각 숫자: 상태를 JSON으로 저장·복원해도 이어서 할 수 있음', () => {
  let s = G.create(seeded(11), 0);
  ok(s, 0, { type: 'ready' });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'ready' });
  setTarget(s, true);
  ok(s, 0, { type: 'pick', cells: hitOf(s) });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'none' });
  assert.equal(s.turns, 2); assert.equal(s.turn, 0);
});

/** 무작위 선수: 외우기 화면의 숫자를 기억해 두고(진짜 사람처럼), 가끔은 기억으로 맞히고 가끔은 아무 줄이나 "없어요" */
function randomAction(v, rng, memory) {
  if (!v.myTurn) return null;
  if (v.stage === 'memorize') return { type: 'ready' };
  if (v.stage !== 'play') return null;
  const used = new Set(v.used.map(u => u.cells.slice().sort((a, b) => a - b).join(',')));
  const open = LINES.filter(l => !used.has(l.slice().sort((a, b) => a - b).join(',')));
  if (memory && rng() < 0.4) {
    const hits = open.filter(l => sumOf(memory, l) === v.target);
    if (hits.length) return { type: 'pick', cells: pick(rng, hits) };
    return { type: 'none' };
  }
  if (rng() < 0.15) return { type: 'none' };
  const l = pick(rng, open).slice();
  return { type: 'pick', cells: rng() < 0.5 ? l.reverse() : l };
}
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.4) { const l = pick(rng, LINES); return { hx: l.slice(0, Math.floor(rng() * 4)), hxT: v.turns }; }
  if (x < 0.5) return { hx: [0, 1, 2], hxT: v.turns - 1 };
  if (x < 0.6) return { hx: 'x', hxT: 'y' };
  if (x < 0.7) return { hx: [0, 0, 99, -1, 2.5, 3], hxT: v.turns };
  if (x < 0.8) return { hx: [0, 9, 18], hxT: v.turns };
  return {};
}

test('육각 숫자: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(53);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { goal: 0, turns: 0, draw: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const memory = [null, null];
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 200, '끝나지 않음');
      if (steps % 13 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        if (v.stage === 'memorize') memory[seat] = v.nums.slice();
        if (v.stage === 'play') {
          const shown = new Set(v.used.flatMap(u => u.cells));
          assert.ok(v.nums.every((n, i) => (n != null) === shown.has(i)), '맞힌 줄의 칸만 보임');
        }
        assert.equal(typeof render(v, ctx(seat, randomLocal(v, rng))), 'string');
        const a = randomAction(v, rng, memory[seat]);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 할 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const res = room.result;
    assert.ok([0, 1, -1].includes(res.winner)); assert.equal(typeof res.reason, 'string');
    assert.ok(res.score.every(n => n >= 0 && n <= GOAL));
    if (res.winner === -1) ends.draw++; else if (res.score[res.winner] === GOAL) ends.goal++; else ends.turns++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.stage, 'over'); assert.ok(v.nums.every(n => n != null));
      assert.ok(v.turns <= MAX_TURNS);
      assert.match(render(v, ctx(seat)), /hexagon-board/);
    }
  }
  assert.ok(ends.goal > 0, '5점 승리가 나와야');
});

test('육각 숫자 화면: 외우기, 세 칸 고르기(같은 줄만 이어짐)·취소·고르기·없어요, 상대 차례, 끝', () => {
  const s = G.create(seeded(12), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="hexagon-cell/g) || []).length, 19);
  assert.deepEqual(attrs(html, 'auto-send'), [{ type: 'ready' }]);
  assert.match(html, /class="countdown[^"]*"/); assert.match(html, /data-after-ms="30000"/); assert.match(html, /data-auto-key="hexagon-memo"/);
  assert.deepEqual(attrs(html, 'send'), [{ type: 'ready' }]);
  assert.equal((html.match(/hexagon-hidden/g) || []).length, 0, '외우기 땐 다 보임');
  ok(s, 0, { type: 'ready' });
  html = render(G.view(s, 0), ctx(0));
  assert.doesNotMatch(html, /data-auto-send/); assert.match(html, /상대가 외우는 중/);
  ok(s, 1, { type: 'ready' });
  setTarget(s, true);

  let v = G.view(s, 0);
  html = render(v, ctx(0));
  assert.equal((html.match(/hexagon-hidden/g) || []).length, 19);
  assert.match(html, new RegExp(`<b>${s.target}</b>`));
  assert.equal(attrs(html, 'local').length, 19, '처음엔 아무 칸이나 고를 수 있음');
  assert.deepEqual(attrs(html, 'send'), [{ type: 'none' }]); assert.match(html, /disabled>고르기/);
  assert.equal((html.match(/hexagon-can/g) || []).length, 19);
  // 가운데 칸을 고르면 이어질 수 있는 칸(이웃 6칸 + 두 칸 떨어진 6칸)만 후보
  const c0 = cellAt(0, 0);
  html = render(v, ctx(0, { hx: [c0], hxT: 0 }));
  assert.equal((html.match(/hexagon-can/g) || []).length, 12);
  const e = cellAt(1, 0);
  html = render(v, ctx(0, { hx: [c0, e], hxT: 0 }));
  const locs = attrs(html, 'local');
  const adds = locs.filter(l => l.hx && l.hx.length === 3).map(l => l.hx[2]).sort((a, b) => a - b);
  assert.deepEqual(adds, [cellAt(-1, 0), cellAt(2, 0)].sort((a, b) => a - b), '같은 줄 양끝만');
  assert.ok(locs.some(l => JSON.stringify(l) === JSON.stringify({ hx: [e], hxT: 0 })), '다시 누르면 취소');
  assert.ok(locs.some(l => JSON.stringify(l) === JSON.stringify({ hx: [cellAt(0, 1)], hxT: 0 })), '다른 줄 칸은 새로 시작');
  assert.match(html, /hexagon-order">1</); assert.match(html, /hexagon-order">2</);
  html = render(v, ctx(0, { hx: [c0, e, cellAt(2, 0)], hxT: 0 }));
  assert.deepEqual(attrs(html, 'send-local'), [{ type: 'pick', cells: '$hx' }]);
  assert.equal(attrs(render(v, ctx(0, { hx: [c0, e, cellAt(0, 1)], hxT: 0 })), 'send-local').length, 0, '한 줄이 아니면 못 보냄');
  assert.equal(attrs(render(v, ctx(0, { hx: [c0, e, cellAt(2, 0)], hxT: 5 })), 'send-local').length, 0, '지난 차례 선택은 무시');
  // 상대 화면엔 누를 것 없음
  html = render(G.view(s, 1), ctx(1, { hx: [c0], hxT: 0 }));
  assert.equal(attrs(html, 'local').length + attrs(html, 'send').length + attrs(html, 'send-local').length, 0);
  assert.match(html, /상대가 고르는 중/);
  // 화면이 만든 줄을 그대로 받아 줌 → 맞힌 줄은 다시 못 고름
  const hit = hitOf(s);
  ok(s, 0, { type: 'pick', cells: hit });
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /상대가 맞혔어요 \+1/); assert.match(html, /hexagon-line-opp/); assert.equal((html.match(/hexagon-shown/g) || []).length, 3);
  html = render(G.view(s, 1), ctx(1, { hx: hit.slice(0, 2), hxT: 1 }));
  assert.ok(!attrs(html, 'local').some(l => l.hx && l.hx.length === 3 && lineOf(l.hx) === lineOf(hit)), '맞힌 줄은 후보에서 빠짐');
  ok(s, 1, { type: 'pick', cells: missOf(s) });
  html = render(G.view(s, 0), ctx(0));
  assert.match(html, /상대가 고른 세 칸은 틀렸어요/); assert.equal((html.match(/hexagon-wrong/g) || []).length, 3);
  ok(s, 0, { type: 'none' });
  assert.match(render(G.view(s, 1), ctx(1)), /상대가 "없어요"/);
  // 끝
  s.pts = [0, GOAL - 1]; setTarget(s, false);
  ok(s, 1, { type: 'none' });
  html = render(G.view(s, 0), ctx(0, { hx: [0], hxT: 4 }));
  assert.match(html, /숫자를 모두 공개/); assert.equal((html.match(/hexagon-hidden/g) || []).length, 0);
  assert.equal(attrs(html, 'local').length + attrs(html, 'send').length + attrs(html, 'send-local').length, 0);
});
