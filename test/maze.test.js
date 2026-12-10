// 기억의 미로: 미로 생성(항상 출구까지 길)·걸음 규칙·벽에 부딪히면 출발점·벽은 내 다음 차례 2번만 보임(길은 계속)·두 배 기회·승패,
// 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { makeMaze, stepOf, isWall, N, START, EXIT, DIRS } from '../js/games/maze.js';
import render from '../js/ui/board/maze.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sends = html => [...html.matchAll(/data-send='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const locals = html => [...html.matchAll(/data-local='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const count = (html, re) => (html.match(re) || []).length;

/** 미로에서 출발점부터 닿는 칸들과, 출구까지 가장 짧은 방향 목록 */
function bfs(m, from = START) {
  const prev = new Map([[`${from}`, null]]), q = [from];
  while (q.length) {
    const [r, c] = q.shift();
    for (const d of Object.keys(DIRS)) {
      const e = stepOf(r, c, d);
      if (!e || isWall(m, e) || prev.has(`${e.to}`)) continue;
      prev.set(`${e.to}`, [[r, c], d]); q.push(e.to);
    }
  }
  const route = [];
  for (let k = `${EXIT}`; prev.get(k); ) { const [p, d] = prev.get(k); route.unshift(d); k = `${p}`; }
  return { reach: prev.size, route };
}
/** 벽 없는 미로에 원하는 벽만 세운 상태 */
function openState(first = 0, walls = []) {
  const s = G.create(seeded(1), first);
  s.hw = s.hw.map(row => row.map(() => 0)); s.vw = s.vw.map(row => row.map(() => 0));
  for (const [k, r, c] of walls) (k === 'h' ? s.hw : s.vw)[r][c] = 1;
  return s;
}
const skip = (s, seat) => ok(s, seat, { type: 'move', dirs: ['e', 'w'] });   // 제자리 돌아오기(벽 없는 곳에서)

test('기억의 미로: 미로는 항상 모든 칸이 이어지고 출구까지 길이 있음(300개), 벽 8개를 더 터서 갈래 길', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const m = makeMaze(seeded(seed));
    assert.equal(m.hw.length, N - 1); assert.equal(m.hw[0].length, N); assert.equal(m.vw.length, N); assert.equal(m.vw[0].length, N - 1);
    const walls = m.hw.flat().filter(Boolean).length + m.vw.flat().filter(Boolean).length;
    assert.equal(walls, 84 - 48 - 8, '안쪽 변 84개 − 신장 트리 48개 − 더 튼 8개');
    const { reach, route } = bfs(m);
    assert.equal(reach, N * N, `seed ${seed}: 모든 칸에 닿음`);
    assert.ok(route.length >= 12, '출구까지 길이 있음(최소 12걸음)');
  }
  assert.deepEqual(makeMaze(seeded(5)), makeMaze(seeded(5)), '같은 rng면 같은 미로');
  assert.notDeepEqual(makeMaze(seeded(5)), makeMaze(seeded(6)));
  const s = G.create(seeded(7), 1);
  assert.deepEqual(s.pos, [START, START]); assert.equal(s.turn, 1);
  assert.equal(G.view(s, 1).myTurn, true); assert.equal(G.view(s, 0).myTurn, false);
});

test('기억의 미로: 차례·방향 검사, 1~3걸음, 두 배 기회는 한 번 6걸음까지', () => {
  const s = openState(0);
  no(s, 1, { type: 'move', dirs: ['n'] }, '상대 차례');
  for (const bad of [null, 'x', {}, { type: 'zzz' }, { type: 'move' }, { type: 'move', dirs: [] }, { type: 'move', dirs: 'n' }, { type: 'move', dirs: ['x'] },
    { type: 'move', dirs: ['n', 'constructor'] }, { type: 'move', dirs: [1] }, { type: 'move', dirs: ['n', 'n', 'n', 'n', 'n', 'n', 'n'], double: true }]) no(s, 0, bad);
  no(s, 0, { type: 'move', dirs: ['n', 'n', 'n', 'n'] }, '두 배 기회 없이 4걸음');
  no(s, 0, { type: 'move', dirs: ['n', 'n', 'n', 'n'], double: 'yes' });
  assert.equal(s.turns[0], 0, '거절되면 차례 그대로');
  ok(s, 0, { type: 'move', dirs: ['n', 'n', 'e'], double: true });   // 3걸음이면 두 배 기회를 안 씀
  assert.deepEqual(s.pos[0], [4, 1]); assert.equal(s.dblUsed[0], false); assert.equal(s.turn, 1);
  ok(s, 1, { type: 'move', dirs: ['e', 'e', 'e', 'e', 'n', 'n'], double: true });
  assert.deepEqual(s.pos[1], [4, 4]); assert.equal(s.dblUsed[1], true);
  assert.equal(G.view(s, 1).myDouble, false); assert.equal(G.view(s, 0).oppDouble, false);
  skip(s, 0);
  no(s, 1, { type: 'move', dirs: ['n', 'n', 'n', 'n'], double: true }, '두 배 기회는 한 번');
  ok(s, 1, { type: 'move', dirs: ['n'] });
  const v = G.view(s, 0);
  assert.deepEqual(v.me, [4, 1]); assert.deepEqual(v.opp, [3, 4], '서로 위치는 보임');
});

test('기억의 미로: 벽에 부딪히면 그 자리에서 멈추고 출발점으로, 벽은 나에게만 다음 차례 2번 동안 보임', () => {
  const s = openState(0, [['h', 5, 1]]);   // (5,1)과 (6,1) 사이 가로 벽
  ok(s, 0, { type: 'move', dirs: ['e', 'n', 'n'] });
  assert.deepEqual(s.pos[0], START, '출발점으로');
  let v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.deepEqual(v0.myLast, { dirs: ['e', 'n'], steps: 1, hit: 'wall', stop: [6, 1], double: false, exited: false });
  assert.deepEqual(v0.walls, [{ k: 'h', r: 5, c: 1, left: 2, fresh: true }]);
  assert.deepEqual(v0.paths, [{ k: 'v', r: 6, c: 0 }], '지나간 길');
  assert.deepEqual(v1.oppLast, { hit: true, double: false, exited: false }, '상대는 부딪힌 사실만');
  assert.deepEqual(v1.walls, []); assert.deepEqual(v1.paths, []);
  assert.equal(v1.maze, null); assert.equal(JSON.stringify(v1).includes('stop'), false, '어디서 멈췄는지 안 보임');
  assert.equal(v0.maze, null, '끝나기 전엔 미로 비공개');
  assert.equal(v0.lastMover, 'me'); assert.equal(v1.lastMover, 'opp');
  ok(s, 1, { type: 'move', dirs: ['n'] });   // 상대가 움직여도 내 벽은 그대로
  assert.equal(G.view(s, 0).walls[0].left, 2);
  ok(s, 0, { type: 'move', dirs: ['n'] });   // 내 다음 차례 1번째
  v0 = G.view(s, 0);
  assert.deepEqual(v0.walls, [{ k: 'h', r: 5, c: 1, left: 1, fresh: false }]);
  assert.deepEqual(v0.paths, [{ k: 'v', r: 6, c: 0 }, { k: 'h', r: 5, c: 0 }]);
  ok(s, 1, { type: 'move', dirs: ['n'] });
  ok(s, 0, { type: 'move', dirs: ['n'] });   // 내 다음 차례 2번째 → 이제 숨음
  v0 = G.view(s, 0);
  assert.deepEqual(v0.walls, [], '다음 차례 2번이 지나면 벽이 다시 숨음');
  assert.deepEqual(v0.paths, [{ k: 'v', r: 6, c: 0 }, { k: 'h', r: 5, c: 0 }, { k: 'h', r: 4, c: 0 }], '지나간 길은 계속 보임');
  assert.deepEqual(G.view(s, 1).paths, [{ k: 'h', r: 5, c: 0 }, { k: 'h', r: 4, c: 0 }], '상대 화면엔 상대가 지나간 길만');
  // 같은 벽에 다시 부딪히면 다시 보임
  ok(s, 1, { type: 'move', dirs: ['n'] });
  s.pos[0] = [6, 1];
  ok(s, 0, { type: 'move', dirs: ['n'] });
  assert.deepEqual(G.view(s, 0).walls, [{ k: 'h', r: 5, c: 1, left: 2, fresh: true }]);
  assert.deepEqual(s.pos[0], START);
});

test('기억의 미로: 판 끝에 부딪혀도 출발점으로, 출구에 닿으면 남은 걸음 무시하고 바로 승리', () => {
  const s = openState(1);
  ok(s, 1, { type: 'move', dirs: ['n', 'w', 'n'] });
  assert.deepEqual(s.pos[1], START); assert.equal(G.view(s, 1).myLast.hit, 'edge'); assert.equal(G.view(s, 1).myLast.steps, 1);
  assert.deepEqual(G.view(s, 1).walls, [], '판 끝은 벽 목록에 안 들어감');
  s.pos[0] = [1, 5];
  ok(s, 0, { type: 'move', dirs: ['n', 'e', 's'] });
  assert.deepEqual(s.pos[0], EXIT);
  assert.deepEqual(G.result(s), { winner: 0, reason: '1번째 차례에 출구에 먼저 닿았어요.' });
  no(s, 1, { type: 'move', dirs: ['n'] }, '끝난 게임');
  const v = G.view(s, 1);
  assert.equal(v.over, true); assert.equal(v.myTurn, false); assert.ok(v.maze, '끝나면 미로 공개');
  assert.deepEqual(v.oppLast, { hit: false, double: false, exited: true });
  assert.deepEqual(G.view(s, 0).myLast.dirs, ['n', 'e']);
});

test('기억의 미로: 각자 60차례가 지나면 무승부(상태 JSON 저장·복원 포함)', () => {
  let s = openState(0);
  for (let i = 0; i < 60; i++) {
    skip(s, 0);
    s = JSON.parse(JSON.stringify(s));
    if (i < 59) { assert.equal(G.result(s), null); skip(s, 1); }
  }
  assert.equal(G.result(s), null, '먼저 한 쪽만 60차례');
  skip(s, 1);
  assert.deepEqual(G.result(s), { winner: -1, reason: '60차례가 지나도 아무도 못 빠져나갔어요.' });
  assert.equal(G.view(s, 0).myTurns, 60);
});

test('기억의 미로: 길을 아는 둘이 겨루면 먼저 하는 쪽이 먼저 빠져나감', () => {
  for (const first of [0, 1]) {
    const s = G.create(seeded(30 + first), first);
    const { route } = bfs(s);
    for (let turn = 0; !s.over; turn++) {
      const seat = s.turn, done = Math.floor(turn / 2) * 3;
      ok(s, seat, { type: 'move', dirs: route.slice(done, done + 3) });
    }
    assert.equal(G.result(s).winner, first);
  }
});

/** 화면 데이터만 보고 둘 수 있는 무작위 행동: 위·오른쪽을 좋아하고, 보이는 벽·판 끝은 대개 피함 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  const known = new Set(v.walls.map(w => `${w.k}${w.r}-${w.c}`));
  const useDouble = v.myDouble && rng() < 0.1;
  const len = useDouble ? 4 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 3);
  const dirs = [];
  let at = v.me;
  for (let i = 0; i < len; i++) {
    let d = rng() < 0.75 ? pick(rng, ['n', 'e']) : pick(rng, ['s', 'w']);
    const e = stepOf(at[0], at[1], d);
    if ((!e || known.has(`${e.k}${e.r}-${e.c}`)) && rng() < 0.9) {
      const okDirs = Object.keys(DIRS).filter(x => { const f = stepOf(at[0], at[1], x); return f && !known.has(`${f.k}${f.r}-${f.c}`); });
      if (okDirs.length) d = pick(rng, okDirs);
    }
    dirs.push(d);
    const f = stepOf(at[0], at[1], d);
    if (f) at = f.to;
  }
  return useDouble ? { type: 'move', dirs, double: true } : { type: 'move', dirs };
}
function randomLocal(v, rng) {
  const r = rng();
  const dirs = () => Array.from({ length: Math.floor(rng() * 8) }, () => pick(rng, ['n', 'e', 's', 'w', 'x', 3, null]));
  if (r < 0.4) return { path: dirs(), pk: v.myTurns, dk: rng() < 0.3 ? v.myTurns : null };
  if (r < 0.5) return { path: dirs(), pk: v.myTurns - 1 };
  if (r < 0.6) return { path: 'nnn', pk: v.myTurns, dk: 'x' };
  return {};
}

test('기억의 미로: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(77);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { win: 0, draw: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 200, '끝나지 않음');
      if (steps % 29 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        assert.equal(typeof render(v, ctx(seat, randomLocal(v, rng))), 'string');
        assert.equal(v.maze, null, '게임 중엔 미로 비공개');
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const w = room.result.winner;
    assert.ok([0, 1, -1].includes(w)); assert.equal(typeof room.result.reason, 'string');
    ends[w === -1 ? 'draw' : 'win']++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.ok(v.maze);
      assert.ok(v.myTurns <= 60 && v.oppTurns <= 60);
      assert.match(render(v, ctx(seat)), /maze-board/);
    }
  }
  assert.ok(ends.win > 0, '무작위로도 가끔은 빠져나가야');
});

test('기억의 미로 화면: 방향 버튼·옆 칸으로 길 만들기, 미리보기 화살표, 두 배 기회, 끝', () => {
  const s = openState(0, [['h', 5, 0]]);   // 출발점 바로 위가 벽
  let v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.equal(count(html, /class="maze-cell/g), 49);
  assert.equal(sends(html).length, 0, '길을 정하기 전엔 가기 없음');
  // 출발점 (6,0): 위(벽은 아직 모름)·오른쪽만, 아래·왼쪽은 판 밖이라 꺼짐
  assert.deepEqual(locals(html).filter(l => l.path && l.path.length === 1).map(l => l.path[0]).sort(), ['e', 'e', 'n', 'n'], '버튼 2개 + 옆 칸 2개');
  assert.match(html, /maze-ds" disabled/); assert.match(html, /maze-dw" disabled/);
  assert.match(html, /두 배 기회 쓰기/);
  html = render(v, ctx(0, { path: ['n', 'n', 'e', 'e'], pk: 0 }));
  assert.equal(count(html, /class="maze-a /g), 3, '3걸음까지만 미리보기');
  assert.deepEqual(sends(html), [{ type: 'move', dirs: ['n', 'n', 'e'] }]);
  assert.match(html, /maze-end/); assert.match(html, /3\/3/);
  assert.equal(sends(render(v, ctx(0, { path: ['n'], pk: 5 }))).length, 0, '다른 차례에 만든 길은 무시');
  // 두 배 기회 켜면 6걸음
  html = render(v, ctx(0, { path: ['n', 'n', 'e', 'e', 'e'], pk: 0, dk: 0 }));
  assert.deepEqual(sends(html), [{ type: 'move', dirs: ['n', 'n', 'e', 'e', 'e'], double: true }]);
  assert.match(html, /두 배 기회 끄기/);
  assert.ok(locals(html).some(l => l.dk === null && l.path.length === 3), '끄면 3걸음으로 자름');
  // 화면이 보내는 행동을 그대로 받아 줌 → 벽에 부딪힘
  ok(s, 0, sends(render(v, ctx(0, { path: ['n', 'e'], pk: 0 })))[0]);
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /상대가 벽에 부딪혀 출발점으로 돌아갔어요/); assert.doesNotMatch(html, /maze-w /, '상대 화면엔 내 벽이 없음');
  assert.equal(sends(html).length, 0);
  ok(s, 1, { type: 'move', dirs: ['e', 'w'] });
  v = G.view(s, 0);
  html = render(v, ctx(0, { path: ['n', 'e'], pk: 1 }));
  assert.match(html, /maze-w maze-ws l2 fresh/); assert.match(html, /1걸음째에 벽에 부딪혔어요/);
  assert.equal(count(html, /class="maze-a /g), 0, '보이는 벽을 지나는 길은 잘라 냄');
  assert.match(html, /maze-dn" disabled/, '보이는 벽 쪽 버튼은 꺼짐');
  assert.match(html, /maze-pair/, '두 말이 같은 칸(출발점)');
  // 두 배 기회를 쓰고 나면 토글이 없고 3걸음으로 잘림
  ok(s, 0, { type: 'move', dirs: ['e', 'e', 'e', 'e'], double: true });
  ok(s, 1, { type: 'move', dirs: ['e'] });
  html = render(G.view(s, 0), ctx(0, { path: ['n', 'n', 'n', 'n'], pk: 2, dk: 2 }));
  assert.doesNotMatch(html, /두 배 기회 쓰기|두 배 기회 끄기/);
  assert.deepEqual(sends(html), [{ type: 'move', dirs: ['n', 'n', 'n'] }]);
  // 끝: 미로 공개
  s.pos[0] = [0, 5];
  ok(s, 0, { type: 'move', dirs: ['e'] });
  html = render(G.view(s, 1), ctx(1, { path: ['n'], pk: 2 }));
  assert.match(html, /maze-w maze-ws all/); assert.equal(sends(html).length, 0); assert.match(html, /출구에 먼저 닿았어요/);
  assert.match(render(G.view(s, 0), ctx(0)), /출구에 닿았어요/);
});
