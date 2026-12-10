// 벽 쌓기: 놓기 순서·이동·벽·구역 점수·끝 판정 + 무작위로 끝까지 30판 + 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { territory, destinations, canAct, wallSlot } from '../js/games/walls.js';
import render from '../js/ui/board/walls.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const key = list => list.map(String).sort();
/** 놓기를 끝낸 상태: 자리 0 말 (1,1)(5,5)(3,0)(0,6), 자리 1 말 (1,5)(5,1)(3,6)(6,0) */
function mainState(first = 0) {
  const s = G.create(Math.random, first), o = 1 - first;
  const at = { 0: [[3, 0], [0, 6]], 1: [[3, 6], [6, 0]] };
  for (const seat of [first, o, o, first]) assert.ok(G.act(s, seat, { type: 'place', to: at[seat].shift() }).ok);
  return s;
}
/** (r,c)의 변에 벽을 직접 세움(시험용) */
function wall(s, r, c, side, seat = 0) { const w = wallSlot(r, c, side); (w.k === 'h' ? s.hw : s.vw)[w.r][w.c] = seat; }

test('시작 배치와 뱀 순서 놓기(먼저·상대·상대·먼저)', () => {
  const s = G.create(Math.random, 1);
  assert.deepEqual(s.pieces, [[[1, 1], [5, 5]], [[1, 5], [5, 1]]]);
  assert.equal(s.phase, 'place'); assert.equal(s.turn, 1);
  assert.equal(G.act(s, 0, { type: 'place', to: [0, 0] }).ok, false, '차례 아님');
  assert.equal(G.act(s, 1, { type: 'place', to: [1, 1] }).ok, false, '빈 칸 아님');
  assert.equal(G.act(s, 1, { type: 'move', from: [1, 5], to: [1, 5], wall: 'n' }).ok, false, '놓기 단계');
  for (const bad of [{ type: 'place' }, { type: 'place', to: [7, 0] }, { type: 'place', to: [1.5, 0] }, { type: 'place', to: [0, 0, 0] }, { type: 'place', to: 'a' }, null]) {
    assert.equal(G.act(s, 1, bad).ok, false, JSON.stringify(bad));
  }
  assert.ok(G.act(s, 1, { type: 'place', to: [0, 0] }).ok); assert.equal(s.turn, 0);
  assert.deepEqual(G.view(s, 0).placeLeft, [2, 1]);
  assert.ok(G.act(s, 0, { type: 'place', to: [0, 1] }).ok); assert.equal(s.turn, 0);
  assert.ok(G.act(s, 0, { type: 'place', to: [0, 2] }).ok); assert.equal(s.turn, 1);
  assert.ok(G.act(s, 1, { type: 'place', to: [0, 3] }).ok);
  assert.equal(s.phase, 'main'); assert.equal(s.turn, 1);
  assert.equal(s.pieces[0].length, 4); assert.equal(s.pieces[1].length, 4);
});

test('이동: 0~2칸·꺾기 가능, 벽·말은 못 지나감, 벽은 그 칸의 빈 변에만', () => {
  const s = mainState(0);
  // (1,1)에서 갈 수 있는 칸: 거리 2 이내 13칸 중 판 밖 2칸을 뺀 11칸
  assert.equal(destinations(s, [1, 1]).length, 11);
  assert.equal(G.act(s, 0, { type: 'move', from: [1, 1], to: [1, 4], wall: 'n' }).ok, false, '3칸');
  assert.equal(G.act(s, 0, { type: 'move', from: [1, 5], to: [1, 4], wall: 'n' }).ok, false, '상대 말');
  assert.equal(G.act(s, 0, { type: 'move', from: [1, 1], to: [2, 2], wall: 'x' }).ok, false, '없는 변');
  assert.equal(G.act(s, 0, { type: 'move', from: [0, 6], to: [0, 6], wall: 'n' }).ok, false, '가장자리는 원래 벽');
  assert.ok(G.act(s, 0, { type: 'move', from: [1, 1], to: [2, 2], wall: 'e' }).ok, '꺾어서 2칸 + 동쪽 벽');
  assert.deepEqual(s.pieces[0][0], [2, 2]);
  assert.equal(s.vw[2][2], 0);
  assert.equal(s.turn, 1);
  // 자리 1: (1,5) 제자리 + 서쪽 벽
  assert.ok(G.act(s, 1, { type: 'move', from: [1, 5], to: [1, 5], wall: 'w' }).ok);
  // 자리 0: (2,2)에서 동쪽은 벽이라 (2,3)으로 바로 못 감, 이미 벽인 변에 또 못 세움
  assert.ok(!key(destinations(s, [2, 2]).map(d => d.at)).includes('2,3'));
  assert.equal(G.act(s, 0, { type: 'move', from: [2, 2], to: [2, 2], wall: 'e' }).ok, false, '이미 벽');
  // (1,4)는 (1,5) 서쪽 벽 너머: (1,3)→(1,4)는 벽 없음, (1,4)→(1,5)는 벽. 말 (1,5) 때문에도 못 감
  assert.equal(G.act(s, 0, { type: 'move', from: [2, 2], to: [1, 5], wall: 'n' }).ok, false);
  // 말을 지나갈 수 없음: (3,0) 말 위쪽 (2,0)에서 (4,0)으로 가려면 (3,0)을 지나야 함
  const t = mainState(0);
  t.pieces[0][0] = [2, 0];
  assert.ok(!key(destinations(t, [2, 0]).map(d => d.at)).includes('4,0'));
});

test('구역 점수와 끝 판정: 모든 구역에 한 사람 말만 남으면 끝', () => {
  const s = G.create(Math.random, 0);
  s.phase = 'main';
  s.pieces = [[[0, 0]], [[6, 6]]];
  // 2행과 3행 사이를 가로로 전부 막으면: 위 3줄(21칸)은 자리 0, 아래 4줄(28칸)은 자리 1
  for (let c = 0; c < 7; c++) wall(s, 2, c, 's');
  const tr = territory(s);
  assert.equal(tr.settled, true);
  assert.deepEqual(tr.score, [21, 28]);
  assert.equal(tr.area[0][3], 0); assert.equal(tr.area[5][3], 1);
  // 한 칸만 남기고 막은 뒤 마지막 벽을 실제 행동으로 세우면 끝
  const t = G.create(Math.random, 0);
  t.phase = 'main'; t.turn = 0;
  t.pieces = [[[2, 6]], [[6, 0]]];
  for (let c = 0; c < 6; c++) wall(t, 2, c, 's');
  assert.equal(territory(t).settled, false);
  assert.equal(G.result(t), null);
  assert.ok(G.act(t, 0, { type: 'move', from: [2, 6], to: [2, 6], wall: 's' }).ok);
  assert.equal(t.over, true);
  assert.deepEqual(G.result(t), { winner: 1, score: [21, 28], unit: '칸' });
  assert.equal(G.act(t, 1, { type: 'move', from: [6, 0], to: [6, 0], wall: 'n' }).ok, false, '끝난 뒤');
  // 말이 없는 구역은 아무의 땅도 아님, 같으면 무승부
  const u = G.create(Math.random, 0);
  u.pieces = [[[0, 0]], [[0, 6]]];
  for (let r = 0; r < 7; r++) { wall(u, r, 2, 'e'); wall(u, r, 3, 'e'); }
  const tu = territory(u);
  assert.deepEqual(tu.score, [21, 21]); assert.equal(tu.area[3][3], null);
  u.over = true;
  assert.equal(G.result(u).winner, -1);
});

test('벽을 세울 말이 없으면 못 둠(canAct), 화면 데이터는 내 차례에만 수 목록', () => {
  const s = mainState(0);
  for (const side of ['n', 's', 'w', 'e']) { const w = wallSlot(1, 1, side); if (w) wall(s, 1, 1, side); }
  assert.ok(canAct(s, 0), '다른 말은 됨');
  s.pieces[0].forEach(([r, c]) => ['n', 's', 'w', 'e'].forEach(d => { if (wallSlot(r, c, d)) wall(s, r, c, d); }));
  assert.equal(canAct(s, 0), false);
  const t = mainState(1);
  const v1 = G.view(t, 1), v0 = G.view(t, 0);
  assert.equal(v1.myTurn, true); assert.equal(v0.myTurn, false);
  assert.ok(v1.moves.length === 4); assert.deepEqual(v0.moves, []);
  assert.deepEqual(v0.score, [0, 0]);
  assert.deepEqual(JSON.parse(JSON.stringify(t)), t, '상태는 JSON 그대로');
  // 화면 데이터를 고쳐도 상태는 안 바뀜
  v1.pieces[1][0][0] = 99; v1.hw[0][0] = 1;
  assert.equal(t.pieces[1][0][0], 1); assert.equal(t.hw[0][0], null);
});

/** 화면 데이터만 보고 고르는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.phase === 'place') {
    const free = [];
    for (let r = 0; r < v.n; r++) for (let c = 0; c < v.n; c++) if (!v.pieces.flat().some(p => p[0] === r && p[1] === c)) free.push([r, c]);
    return { type: 'place', to: pick(rng, free) };
  }
  const m = pick(rng, v.moves), d = pick(rng, m.to);
  return { type: 'move', from: m.from, to: d.at, wall: pick(rng, d.walls) };
}

test('무작위로 끝까지 30판(예외·멈춤 없음, 새로고침 복원 흉내)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 목록 연결 전에도 방으로 돌려 보기
  const rng = seeded(21);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const winners = { 0: 0, 1: 0, '-1': 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps <= 4 + 84 + 1, '끝나지 않음');   // 놓기 4번 + 벽 자리 84개
      room.state = JSON.parse(JSON.stringify(room.state));
      let moved = false;
      for (const seat of [0, 1]) {
        const a = randomAction(views[seat].game, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없음 ${JSON.stringify(views[0].game).slice(0, 300)}`);
      for (const seat of [0, 1]) assert.equal(typeof render(views[seat].game, { me: seat, meName: 'A', oppName: 'B', local: {} }), 'string');
    }
    const res = room.result;
    assert.equal(res.unit, '칸');
    assert.equal(res.winner, res.score[0] === res.score[1] ? -1 : res.score[0] > res.score[1] ? 0 : 1);
    assert.ok(res.score[0] + res.score[1] <= 49);
    winners[res.winner]++;
  }
  assert.ok(winners[0] > 0 && winners[1] > 0, JSON.stringify(winners));
});

test('화면: 놓기·말 고르기·칸 고르기(벽 버튼)·끝난 판·엉뚱한 화면 상태에서도 문자열', () => {
  const c = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
  const s = G.create(Math.random, 0);
  const hp = render(G.view(s, 0), c(0));
  assert.equal((hp.match(/class="walls-cell/g) || []).length, 49);
  assert.equal((hp.match(/data-send=/g) || []).length, 45, '빈 칸 45개에 놓기');
  assert.ok(!/data-send/.test(render(G.view(s, 1), c(1))), '상대 차례엔 누를 곳 없음');
  const m = mainState(0);
  const h1 = render(G.view(m, 0), c(0, { pc: [1, 1] }));
  assert.match(h1, /다시 고르기/);
  const h2 = render(G.view(m, 0), c(0, { pc: [1, 1], to: [1, 2] }));
  assert.equal((h2.match(/에 벽<\/button>/g) || []).length, 4);
  assert.match(h2, /&quot;\$pc&quot;/); assert.match(h2, /&quot;\$to&quot;/);
  assert.match(h2, /walls-pc me vacated/);
  const h3 = render(G.view(m, 0), c(0, { pc: [6, 6], to: [9, 9] }));   // 맞지 않는 화면 상태는 무시
  assert.ok(!/다시 고르기/.test(h3));
  m.over = true; m.turn = null;
  assert.ok(!/data-(send|local)/.test(render(G.view(m, 0), c(0, { pc: [1, 1], to: [1, 2] }))));
});
