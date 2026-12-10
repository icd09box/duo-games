// 리버시: 시작 배치, 합법·불법 수, 8방향 뒤집기, 자동 넘김, 둘 다 못 두면 끝(승·무), 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { flipsAt, legalMoves, countOf } from '../js/games/reversi.js';
import render from '../js/ui/board/reversi.js';

if (!Object.hasOwn(GAMES, G.id)) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const sends = html => [...html.matchAll(/data-send='([^']*)'/g)].map(m => JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')));
const sortCells = list => list.map(p => p.join(',')).sort();
/** 빈 판에 돌을 직접 놓은 상태: stones = { '0': [[r,c],...], '1': [...] } */
function setup(stones, turn = 0) {
  const s = G.create(seeded(1), 0);
  s.board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (const who of [0, 1]) for (const [r, c] of stones[who] || []) s.board[r][c] = who;
  s.turn = turn;
  return s;
}

test('리버시: 시작은 가운데 네 칸 엇갈림, 먼저 하는 사람이 검은 돌', () => {
  const s = G.create(seeded(1), 0);
  assert.equal(s.board[3][3], 1); assert.equal(s.board[4][4], 1);
  assert.equal(s.board[3][4], 0); assert.equal(s.board[4][3], 0);
  assert.equal(countOf(s.board, null), 60);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myColor, 'black'); assert.equal(v0.oppColor, 'white'); assert.equal(v1.myColor, 'white');
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false); assert.equal(v0.over, false);
  assert.deepEqual(sortCells(v0.moves), ['2,3', '3,2', '4,5', '5,4']);
  assert.deepEqual(v1.moves, [], '차례 아니면 둘 곳 목록 없음');
  assert.equal(v0.myCount, 2); assert.equal(v0.oppCount, 2);
  assert.equal(v0.board[3][4], 1); assert.equal(v1.board[3][4], 2, '판은 자리 기준(1 내 돌 · 2 상대 돌)');
  assert.equal(v0.last, null); assert.equal(v0.passed, null); assert.deepEqual(v0.log, []);
  assert.equal(G.result(s), null);

  const t = G.create(seeded(2), 1);
  assert.equal(t.turn, 1); assert.equal(t.board[3][4], 1, '자리1이 먼저면 자리1이 검은 돌');
  assert.equal(G.view(t, 1).myColor, 'black'); assert.equal(G.view(t, 1).myTurn, true);
});

test('리버시: 차례·빈 칸·끼우기 확인, 이상한 요청은 err', () => {
  const s = G.create(seeded(3), 0);
  no(s, 1, { type: 'place', r: 2, c: 3 }, '차례 아님');
  for (const bad of [null, 'x', 7, {}, { type: 'zzz' }, { type: 5, r: 2, c: 3 }]) no(s, 0, bad);
  for (const [r, c] of [[-1, 0], [8, 0], [0, 8], [2.5, 3], ['2', 3], [null, 3], [2, undefined], [[2], 3]]) no(s, 0, { type: 'place', r, c });
  no(s, 0, { type: 'place', r: 3, c: 3 }, '돌이 있는 칸');
  no(s, 0, { type: 'place', r: 0, c: 0 }, '아무것도 못 끼움');
  no(s, 0, { type: 'place', r: 2, c: 2 }, '대각선 끝이 빈 칸이라 못 끼움');
  no(s, 0, { type: 'place', r: 5, c: 3 }, '내 돌 옆일 뿐');
  ok(s, 0, { type: 'place', r: 2, c: 3 });
  assert.equal(s.board[2][3], 0); assert.equal(s.board[3][3], 0, '끼운 돌 뒤집힘');
  assert.equal(countOf(s.board, 0), 4); assert.equal(countOf(s.board, 1), 1);
  assert.equal(s.turn, 1);
  no(s, 0, { type: 'place', r: 2, c: 2 }, '두 번 연속 못 둠');
  const v1 = G.view(s, 1);
  assert.deepEqual(v1.last, { mine: false, at: [2, 3], flipped: [[3, 3]] });
  assert.deepEqual(v1.log, [{ n: 1, mine: false, at: [2, 3], flips: 1, pass: false }]);
  assert.deepEqual(sortCells(v1.moves), ['2,2', '2,4', '4,2']);
});

test('리버시: 8방향을 한 번에 뒤집고, 끝이 빈 칸·판 밖이면 그 방향은 안 뒤집음', () => {
  const s = setup({
    0: [[1, 3], [6, 3], [3, 0], [3, 5], [1, 1], [1, 5], [5, 1], [7, 7]],
    1: [[2, 3], [4, 3], [5, 3], [3, 2], [3, 1], [3, 4], [2, 2], [2, 4], [4, 2], [4, 4], [5, 5], [6, 6], [7, 3]],
  });
  const want = ['2,3', '4,3', '5,3', '3,2', '3,1', '3,4', '2,2', '2,4', '4,2', '4,4', '5,5', '6,6'];
  assert.deepEqual(sortCells(flipsAt(s.board, 3, 3, 0)), want.sort());
  ok(s, 0, { type: 'place', r: 3, c: 3 });
  for (const k of want) { const [r, c] = k.split(',').map(Number); assert.equal(s.board[r][c], 0, `${k} 뒤집힘`); }
  assert.equal(s.board[7][3], 1, '내 돌 너머의 상대 돌은 그대로');
  assert.equal(s.last.flipped.length, 12); assert.equal(s.log[0].flips, 12);

  // (0,0): 오른쪽은 끝이 빈 칸, 아래는 판 끝까지 상대 돌 → 안 뒤집힘. 대각선만 뒤집힘
  const t = setup({ 0: [[2, 2], [5, 5]], 1: [[0, 1], [0, 2], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [1, 1]] });
  assert.deepEqual(flipsAt(t.board, 0, 0, 0), [[1, 1]]);
  assert.deepEqual(flipsAt(t.board, 0, 0, 1), [], '상대 기준으로는 끼울 게 없음');
  assert.deepEqual(flipsAt(t.board, 2, 2, 1), [], '빈 칸이 아니면 []');
  ok(t, 0, { type: 'place', r: 0, c: 0 });
  assert.equal(t.board[1][1], 0); assert.equal(t.board[0][1], 1); assert.equal(t.board[1][0], 1); assert.equal(t.board[7][0], 1);
});

test('리버시: 상대가 둘 곳이 없으면 자동으로 넘어가 기록되고, 상대 돌이 다 없어지면 끝', () => {
  // (0,2)에 두면 위 줄이 다 내 돌 → 상대는 (5,1) 하나뿐이고 둘 곳이 없음. 나는 (5,2)에 또 둘 수 있음
  const s = setup({ 0: [[0, 0], [5, 0]], 1: [[0, 1], [5, 1]] });
  ok(s, 0, { type: 'place', r: 0, c: 2 });
  assert.deepEqual(legalMoves(s.board, 1), []);
  assert.equal(s.turn, 0, '넘어가서 다시 내 차례'); assert.equal(s.over, false);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false);
  assert.equal(v0.passed, 'opp'); assert.equal(v1.passed, 'me');
  assert.deepEqual(v0.log.map(e => [e.mine, e.pass]), [[true, false], [false, true]]);
  assert.deepEqual(v0.moves, [[5, 2]]);
  assert.match(render(v0, ctx(0)), /상대가 둘 곳이 없어 넘어갔어요/);
  assert.match(render(v1, ctx(1)), /내가 둘 곳이 없어 차례가 넘어갔어요/);
  assert.match(render(v1, ctx(1)), /둘 곳이 없어 넘어감/, '기록 표에도 남음');
  no(s, 1, { type: 'place', r: 6, c: 1 }, '넘어간 쪽은 못 둠');
  ok(s, 0, { type: 'place', r: 5, c: 2 });
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: 0, score: [6, 0], unit: '개', reason: '한쪽 돌이 모두 뒤집혔어요.' });
  const end = G.view(s, 1);
  assert.equal(end.over, true); assert.equal(end.myTurn, false); assert.deepEqual(end.moves, []); assert.equal(end.passed, null);
  no(s, 1, { type: 'place', r: 6, c: 1 }, '끝난 게임');
});

test('리버시: 둘 다 둘 곳이 없으면 끝(돌 많은 쪽 승), 판이 다 차서 같으면 무승부', () => {
  // 둘 다 돌이 남았지만 아무도 못 끼움
  const s = setup({ 0: [[0, 0]], 1: [[0, 1], [7, 7]] });
  ok(s, 0, { type: 'place', r: 0, c: 2 });
  assert.deepEqual(G.result(s), { winner: 0, score: [3, 1], unit: '개', reason: '둘 다 둘 곳이 없어요.' });
  assert.ok(!s.log.some(e => e.pass), '끝날 때는 넘김을 따로 안 적음');

  // 남은 한 칸 (0,0)을 채우면 32 : 32
  const t = setup({ 0: [[0, 2], [1, 0], [1, 1]], 1: [[0, 1]] });
  let zeros = 27;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if ((r === 0 && c < 3) || (r === 1 && c < 2)) continue;
    t.board[r][c] = zeros-- > 0 ? 0 : 1;
  }
  assert.equal(countOf(t.board, null), 1);
  assert.equal(countOf(t.board, 0), 30); assert.equal(countOf(t.board, 1), 33);
  assert.deepEqual(flipsAt(t.board, 0, 0, 0), [[0, 1]]);
  ok(t, 0, { type: 'place', r: 0, c: 0 });
  assert.deepEqual(G.result(t), { winner: -1, score: [32, 32], unit: '개', reason: '판이 다 찼어요.' });

  // 자리1이 이기는 경우: 결과의 score는 [자리0, 자리1]
  const u = setup({ 0: [[7, 7]], 1: [[0, 0], [0, 1]] }, 1);
  u.board[0][2] = 0;
  ok(u, 1, { type: 'place', r: 0, c: 3 });
  assert.deepEqual(G.result(u), { winner: 1, score: [1, 4], unit: '개', reason: '둘 다 둘 곳이 없어요.' });
});

test('리버시: 상태를 JSON으로 저장·복원해도 이어서 둘 수 있음', () => {
  let s = G.create(seeded(4), 1);
  ok(s, 1, { type: 'place', r: 4, c: 5 });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'place', r: 5, c: 5 });
  s = JSON.parse(JSON.stringify(s));
  assert.equal(s.placed, 2); assert.equal(s.turn, 1);
  assert.deepEqual(G.view(s, 1).last, { mine: false, at: [5, 5], flipped: [[4, 4]] });
});

/** 화면 데이터만 보고 둘 수 있는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  const [r, c] = pick(rng, v.moves);
  return { type: 'place', r, c };
}

test('리버시: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면이 보내는 수 = view의 둘 곳)', () => {
  const rng = seeded(61);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { win: 0, draw: 0 };
  let passes = 0;
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 200, '끝나지 않음');
      if (steps % 17 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        const html = render(v, ctx(seat));
        assert.equal(typeof html, 'string');
        assert.deepEqual(sortCells(sends(html).map(a => [a.r, a.c])), sortCells(v.moves));
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const res = room.result;
    assert.ok([0, 1, -1].includes(res.winner));
    assert.equal(res.score[0] + res.score[1], countOf(room.state.board, 0) + countOf(room.state.board, 1));
    assert.equal(res.winner, res.score[0] === res.score[1] ? -1 : res.score[0] > res.score[1] ? 0 : 1);
    ends[res.winner === -1 ? 'draw' : 'win']++;
    passes += room.state.log.filter(e => e.pass).length;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      const html = render(v, ctx(seat));
      assert.match(html, /reversi-board/); assert.equal(sends(html).length, 0, '끝나면 누를 칸 없음');
    }
  }
  assert.ok(ends.win > 0);
  assert.ok(passes > 0, '무작위로 두면 가끔은 넘김이 나와야');
});

test('리버시 화면: 둘 수 있는 칸만 누르면 보내고, 마지막 수·뒤집힌 돌 표시', () => {
  const s = G.create(seeded(5), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="reversi-cell/g) || []).length, 64);
  assert.deepEqual(sortCells(sends(html).map(a => [a.r, a.c])), ['2,3', '3,2', '4,5', '5,4']);
  for (const a of sends(html)) assert.equal(a.type, 'place');
  assert.match(html, /reversi-myturn/); assert.match(html, /검은 돌/);
  assert.match(html, /아직 둔 수가 없어요/);
  html = render(G.view(s, 1), ctx(1));
  assert.equal(sends(html).length, 0); assert.match(html, /상대가 생각 중/);
  assert.equal((html.match(/reversi-stone reversi-white"/g) || []).length, 2, '판 위 흰 돌 2');

  ok(s, 0, { type: 'place', r: 5, c: 4 });
  html = render(G.view(s, 1), ctx(1));
  assert.equal((html.match(/reversi-cell reversi-last"/g) || []).length, 1);
  assert.equal((html.match(/reversi-cell reversi-flip"/g) || []).length, 1);
  assert.match(html, /상대 마지막 수 e6 · 1개 뒤집음/);
  assert.match(html, /<details class="history"/);
  assert.equal(sends(html).length, G.view(s, 1).moves.length);
  // 이상한 local이 와도 그대로 그림
  assert.equal(typeof render(G.view(s, 0), ctx(0, { sel: 'x', a: [9, 9] })), 'string');
  assert.equal(typeof render(G.view(s, 0), { me: 0, meName: '<b>', oppName: '"', local: undefined }), 'string');
  assert.match(render(G.view(s, 0), { me: 0, meName: '<b>', oppName: 'x', local: {} }), /&lt;b&gt;/, '이름은 esc');
});
