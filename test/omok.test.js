// 오목: 시작, 합법·불법 수, 5목·6목 승리, 흑 3·3 금지(열린 3 정의·5가 되면 허용·4·3/4·4 허용), 판이 다 차면 무승부,
// 무작위로 끝까지 30판(방을 거쳐), 화면 함수(두 번 눌러 두기, 금지 자리 ×)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { SIZE, fiveAt, openThreeCount, isDoubleThree, forbiddenCells } from '../js/games/omok.js';
import render from '../js/ui/board/omok.js';

if (!Object.hasOwn(GAMES, G.id)) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); return r.error; };
const unesc = t => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sends = html => [...html.matchAll(/data-send='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const locals = html => [...html.matchAll(/data-local='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const sortCells = list => list.map(p => p.join(',')).sort();
const emptyBoard = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
/** 빈 판에 돌을 직접 놓은 상태(자리0 흑): stones = { 0: [[r,c],...], 1: [...] } */
function setup(stones, turn = 0) {
  const s = G.create(seeded(1), 0);
  for (const who of [0, 1]) for (const [r, c] of stones[who] || []) s.board[r][c] = who;
  s.placed = (stones[0] || []).length + (stones[1] || []).length;
  s.turn = turn;
  return s;
}
/** 한 줄 무늬로 열린 3 세기: X 흑 · O 백 · . 빈 칸 · * 지금 둘 빈 칸(흑). col0부터 놓고 나머지는 빈 칸 */
function rowCount(pattern, r = 7, col0 = 2) {
  const b = emptyBoard();
  let at = null;
  [...pattern].forEach((ch, i) => {
    const c = col0 + i;
    if (ch === 'X') b[r][c] = 0; else if (ch === 'O') b[r][c] = 1; else if (ch === '*') at = c;
  });
  return openThreeCount(b, r, at, 0);
}

test('오목: 시작은 빈 15×15 판, 먼저 하는 사람이 흑', () => {
  const s = G.create(seeded(1), 0);
  assert.equal(s.board.length, 15); assert.ok(s.board.every(row => row.length === 15 && row.every(x => x === null)));
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myColor, 'black'); assert.equal(v0.oppColor, 'white'); assert.equal(v1.myColor, 'white');
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false); assert.equal(v0.over, false);
  assert.deepEqual(v0.ban, []); assert.equal(v0.placed, 0); assert.equal(v0.last, null); assert.equal(v0.line, null);
  assert.equal(G.result(s), null);
  const t = G.create(seeded(2), 1);
  assert.equal(G.view(t, 1).myColor, 'black'); assert.equal(G.view(t, 1).myTurn, true); assert.equal(G.view(t, 0).myTurn, false);
  assert.equal(G.rules.length >= 4 && G.rules.length <= 6, true);
});

test('오목: 차례·빈 칸·범위 확인, 이상한 요청은 err', () => {
  const s = G.create(seeded(3), 0);
  no(s, 1, { type: 'place', r: 7, c: 7 }, '차례 아님');
  for (const bad of [null, 'x', 7, {}, { type: 'zzz' }, { type: 5, r: 7, c: 7 }, { type: 'pass' }]) no(s, 0, bad);
  for (const [r, c] of [[-1, 0], [15, 0], [0, 15], [7.5, 3], ['7', 7], [null, 7], [7, undefined], [[7], 7]]) no(s, 0, { type: 'place', r, c });
  ok(s, 0, { type: 'place', r: 7, c: 7 });
  assert.equal(s.board[7][7], 0); assert.equal(s.turn, 1);
  no(s, 0, { type: 'place', r: 7, c: 8 }, '두 번 연속 못 둠');
  no(s, 1, { type: 'place', r: 7, c: 7 }, '돌이 있는 칸');
  ok(s, 1, { type: 'place', r: 0, c: 14 });
  const v = G.view(s, 0);
  assert.equal(v.board[7][7], 1); assert.equal(v.board[0][14], 2, '판은 자리 기준(1 내 돌 · 2 상대 돌)');
  assert.equal(G.view(s, 1).board[0][14], 1);
  assert.deepEqual(v.last, { mine: false, at: [0, 14] }); assert.equal(v.placed, 2);
});

test('오목: 5개를 이으면 바로 승리(가로·세로·대각선), 6개 이상도 승리(흑·백 모두)', () => {
  // 가로: 흑 다섯
  let s = setup({ 0: [[7, 3], [7, 4], [7, 5], [7, 6]], 1: [[0, 0], [0, 2], [0, 4], [0, 6]] });
  ok(s, 0, { type: 'place', r: 7, c: 7 });
  assert.deepEqual(G.result(s), { winner: 0, reason: '가로로 5개 이어졌어요.' });
  let v = G.view(s, 1);
  assert.equal(v.over, true); assert.equal(v.myTurn, false); assert.deepEqual(v.ban, []);
  assert.deepEqual(v.line, [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]]);
  no(s, 1, { type: 'place', r: 0, c: 8 }, '끝난 게임');

  // 세로: 백 다섯(판 가장자리)
  s = setup({ 0: [[7, 7], [8, 8], [9, 9], [3, 3]], 1: [[0, 14], [1, 14], [2, 14], [4, 14]] }, 1);
  ok(s, 1, { type: 'place', r: 3, c: 14 });
  assert.deepEqual(G.result(s), { winner: 1, reason: '세로로 5개 이어졌어요.' });

  // ↙ 대각선
  s = setup({ 0: [[2, 12], [3, 11], [5, 9], [6, 8]], 1: [[0, 0], [1, 1], [2, 2], [3, 3]] });
  ok(s, 0, { type: 'place', r: 4, c: 10 });
  assert.equal(G.result(s).winner, 0); assert.match(G.result(s).reason, /대각선으로 5개/);

  // 6목(흑): 자유 규칙이라 흑도 이김
  s = setup({ 0: [[7, 2], [7, 3], [7, 4], [7, 6], [7, 7]], 1: [[0, 0], [0, 2], [0, 4], [0, 6], [0, 8]] });
  ok(s, 0, { type: 'place', r: 7, c: 5 });
  assert.equal(G.result(s).winner, 0); assert.equal(G.view(s, 0).line.length, 6); assert.match(G.result(s).reason, /6개/);
  // 6목(백)
  s = setup({ 0: [[0, 0], [0, 2], [0, 4], [0, 6], [0, 8]], 1: [[3, 3], [4, 4], [5, 5], [7, 7], [8, 8]] }, 1);
  ok(s, 1, { type: 'place', r: 6, c: 6 });
  assert.equal(G.result(s).winner, 1); assert.equal(G.view(s, 0).line.length, 6);
});

test('오목: 열린 3 정의 — 한 수 더 두면 양 끝이 빈 4(·●●●●·)가 되는 3만 센다', () => {
  // 붙은 3
  assert.equal(rowCount('O..XX*.O'), 1, '··●●●· : 왼쪽에 하나 더 놓으면 ·●●●●·');
  assert.equal(rowCount('...XX*...'), 1);
  assert.equal(rowCount('O.XX*.O'), 0, '양쪽 끝이 백 돌 바로 옆이면 열린 4를 못 만듦');
  assert.equal(rowCount('OXX*...'), 0, '한쪽이 백 돌로 막힌 3');
  assert.equal(rowCount('O.XX*..'), 1, '오른쪽으로 ·●●●●· 가 됨');
  // 한 칸 띈 3
  assert.equal(rowCount('O.X.X*.O'), 1, '·●·●●· : 가운데를 채우면 ·●●●●·');
  assert.equal(rowCount('O.X*.X.O'), 1, '·●●·●·');
  assert.equal(rowCount('O.X*..X.O'), 0, '두 칸 띄면 3이 아님');
  assert.equal(rowCount('OX.X*.O'), 0, '띈 3인데 한쪽이 막힘');
  // 판 끝
  assert.equal(rowCount('XX*....', 7, 0), 0, '판 끝에 붙은 3은 열린 4를 못 만듦');
  assert.equal(rowCount('.XX*...', 7, 0), 1, '판 끝과 한 칸 떨어지면 ·●●●●· 가 될 수 있음');
  // 4는 3이 아님
  assert.equal(rowCount('O.XXX*.O'), 0, '이미 열린 4');
  assert.equal(rowCount('OX.XX*.O'), 0, '한 수로 5가 되는 4');
  // 2는 3이 아님
  assert.equal(rowCount('...X*...'), 0);
  // 세로·대각선도 같은 정의
  const b = emptyBoard();
  b[5][5] = 0; b[6][6] = 0;
  assert.equal(openThreeCount(b, 7, 7, 0), 1, '↘ 대각선 3');
  b[0][0] = 1;   // 멀리 있는 돌은 상관없음
  assert.equal(openThreeCount(b, 7, 7, 0), 1);
  b[3][3] = 1;   // ○·●●●·· : 아래로 하나 더 놓으면 (4,4)~(9,9)가 ·●●●●·
  assert.equal(openThreeCount(b, 7, 7, 0), 1);
  b[9][9] = 1;   // ○·●●●·○ : 어느 쪽으로 놓아도 한쪽 끝이 막힘
  assert.equal(openThreeCount(b, 7, 7, 0), 0);
  b[9][9] = null; b[3][3] = null; b[4][4] = 1;   // ○●●●·· : 바로 붙어 막힘
  assert.equal(openThreeCount(b, 7, 7, 0), 0);
});

test('오목: 흑만 3·3 금지 — 열린 3이 두 개 생기는 자리', () => {
  // 가로 (7,5)(7,6) + 세로 (5,7)(6,7) → (7,7)은 3·3
  const shape = [[7, 5], [7, 6], [5, 7], [6, 7]];
  const far = [[0, 0], [0, 2], [0, 4], [14, 14]];
  let s = setup({ 0: shape, 1: far });
  assert.equal(isDoubleThree(s.board, 7, 7, 0), true);
  const e = no(s, 0, { type: 'place', r: 7, c: 7 }, '흑 3·3');
  assert.match(e, /3·3/);
  assert.equal(s.board[7][7], null); assert.equal(s.turn, 0, '못 둔 수는 차례를 안 넘김');
  ok(s, 0, { type: 'place', r: 12, c: 12 });

  // 같은 모양이어도 백은 금지가 없다
  s = setup({ 0: far, 1: shape }, 1);
  ok(s, 1, { type: 'place', r: 7, c: 7 });
  assert.equal(s.board[7][7], 1);

  // 한 칸 띈 3 + 붙은 3도 3·3
  s = setup({ 0: [[7, 4], [7, 6], [5, 7], [6, 7]], 1: far });
  no(s, 0, { type: 'place', r: 7, c: 7 }, '띈 3 + 붙은 3');
  // ↘ 대각선 + ↙ 대각선
  s = setup({ 0: [[5, 5], [6, 6], [5, 9], [6, 8]], 1: far });
  no(s, 0, { type: 'place', r: 7, c: 7 }, '두 대각선');

  // 하나가 막히면 열린 3은 하나뿐이라 둘 수 있다
  s = setup({ 0: shape, 1: [...far, [7, 4]] });
  assert.equal(openThreeCount(s.board, 7, 7, 0), 1);
  ok(s, 0, { type: 'place', r: 7, c: 7 });
  // 판 끝에 붙은 3 + 열린 3 → 둘 수 있다
  s = setup({ 0: [[2, 0], [2, 1], [3, 2], [4, 2]], 1: far });
  assert.equal(openThreeCount(s.board, 2, 2, 0), 1);
  ok(s, 0, { type: 'place', r: 2, c: 2 });
});

test('오목: 3·3이어도 그 수로 5가 되면 허용, 4·3·4·4는 흑도 허용', () => {
  // (7,7): 가로로 5 + 세로·대각선 열린 3 두 개
  let s = setup({ 0: [[7, 3], [7, 4], [7, 5], [7, 6], [5, 7], [6, 7], [5, 5], [6, 6]], 1: [[0, 0], [0, 2], [0, 4], [0, 6], [0, 8], [0, 10], [0, 12], [14, 14]] });
  assert.equal(isDoubleThree(s.board, 7, 7, 0), false);
  ok(s, 0, { type: 'place', r: 7, c: 7 });
  assert.equal(G.result(s).winner, 0); assert.match(G.result(s).reason, /가로로 5개/);

  // 4·3: 가로 열린 4 + 세로 열린 3
  s = setup({ 0: [[7, 4], [7, 5], [7, 6], [5, 7], [6, 7]], 1: [[0, 0], [0, 2], [0, 4], [0, 6], [14, 14]] });
  assert.equal(openThreeCount(s.board, 7, 7, 0), 1);
  ok(s, 0, { type: 'place', r: 7, c: 7 });
  assert.equal(s.over, false);

  // 4·4: 가로 4 + 세로 4
  s = setup({ 0: [[7, 4], [7, 5], [7, 6], [4, 7], [5, 7], [6, 7]], 1: [[7, 3], [3, 7], [0, 0], [0, 2], [0, 4], [14, 14]] });
  assert.equal(openThreeCount(s.board, 7, 7, 0), 0);
  ok(s, 0, { type: 'place', r: 7, c: 7 });

  // 4·3·3(4가 하나 있어도 열린 3이 둘이면 금지)
  s = setup({ 0: [[7, 4], [7, 5], [7, 6], [5, 7], [6, 7], [5, 5], [6, 6]], 1: [[7, 3], [0, 0], [0, 2], [0, 4], [0, 6], [14, 14], [14, 12]] });
  assert.equal(openThreeCount(s.board, 7, 7, 0), 2);
  no(s, 0, { type: 'place', r: 7, c: 7 }, '4·3·3');
});

test('오목: 금지 자리는 두 사람 view에 다 나오고, 판이 바뀌면 다시 계산', () => {
  const s = G.create(seeded(4), 0);
  const moves = [[0, 7, 5], [1, 0, 0], [0, 7, 6], [1, 0, 2], [0, 5, 7], [1, 0, 4], [0, 6, 7]];
  for (const [seat, r, c] of moves) ok(s, seat, { type: 'place', r, c });
  // 백 차례에도 흑의 금지 자리를 보여 줌
  assert.deepEqual(G.view(s, 1).ban, [[7, 7]]);
  assert.deepEqual(G.view(s, 0).ban, [[7, 7]]);
  assert.deepEqual(forbiddenCells(s.board, 0), [[7, 7]]);
  // 백 차례 화면: 백은 그 자리에 둘 수 있고(고르기 가능), × 표시가 보임
  let html = render(G.view(s, 1), ctx(1));
  assert.match(html, /omok-ban/);
  assert.ok(locals(html).some(l => l.pick && l.pick.join() === '7,7'), '백은 금지 자리도 고를 수 있음');
  ok(s, 1, { type: 'place', r: 0, c: 6 });
  // 흑 차례 화면: 금지 자리는 못 누름
  const v0 = G.view(s, 0);
  assert.deepEqual(v0.ban, [[7, 7]]);
  html = render(v0, ctx(0));
  assert.ok(!locals(html).some(l => l.pick && l.pick.join() === '7,7'), '흑은 금지 자리를 못 고름');
  assert.equal(typeof render(v0, ctx(0, { pick: [7, 7], at: v0.placed })), 'string');
  assert.equal(sends(render(v0, ctx(0, { pick: [7, 7], at: v0.placed }))).length, 0, '금지 자리를 local로 골라 와도 무시');
  // 흑이 가로를 셋으로 늘리면 (7,7)은 가로 4 + 세로 3(4·3)이 되어 금지가 풀림
  ok(s, 0, { type: 'place', r: 7, c: 4 });
  ok(s, 1, { type: 'place', r: 7, c: 3 });   // 백이 가로 왼쪽을 막아도 (7,7)은 여전히 4·3
  assert.deepEqual(G.view(s, 0).ban, []);
});

test('오목: 판이 다 차면 무승부', () => {
  const s = G.create(seeded(5), 0);
  // 5개가 안 이어지는 무늬로 채우고 (14,14)만 비움
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) s.board[r][c] = (c + 2 * r) % 4 < 2 ? 0 : 1;
  s.board[14][14] = null; s.placed = SIZE * SIZE - 1;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (s.board[r][c] != null) assert.equal(fiveAt(s.board, r, c), null);
  const who = (14 + 2 * 14) % 4 < 2 ? 0 : 1;   // 무늬대로 두면 5가 안 됨
  s.turn = who;
  ok(s, who, { type: 'place', r: 14, c: 14 });
  assert.deepEqual(G.result(s), { winner: -1, reason: '판이 다 찼어요.' });
  assert.equal(G.view(s, 0).over, true); assert.equal(G.view(s, 0).line, null);
});

test('오목: 상태를 JSON으로 저장·복원해도 이어서 둘 수 있음', () => {
  let s = G.create(seeded(6), 1);
  for (const [seat, r, c] of [[1, 7, 5], [0, 0, 0], [1, 7, 6], [0, 0, 2], [1, 5, 7], [0, 0, 4], [1, 6, 7], [0, 1, 0]]) {
    ok(s, seat, { type: 'place', r, c });
    s = JSON.parse(JSON.stringify(s));
  }
  assert.deepEqual(s.ban, [[7, 7]]);
  no(s, 1, { type: 'place', r: 7, c: 7 }, '복원 뒤에도 3·3 금지');
  ok(s, 1, { type: 'place', r: 7, c: 8 });
  assert.equal(s.placed, 9);
});

/** 화면 데이터만 보고 둘 수 있는 무작위 칸(흑이면 금지 자리 빼고). 가끔은 돌 근처를 골라 줄이 생기게 */
function randomCell(v, rng) {
  const ban = new Set(v.ban.map(p => p.join(',')));
  const free = [], near = [];
  for (let r = 0; r < v.board.length; r++) for (let c = 0; c < v.board.length; c++) {
    if (v.board[r][c] !== 0 || (v.myColor === 'black' && ban.has(`${r},${c}`))) continue;
    free.push([r, c]);
    if ([-1, 0, 1].some(dr => [-1, 0, 1].some(dc => v.board[r + dr]?.[c + dc]))) near.push([r, c]);
  }
  return pick(rng, near.length && rng() < 0.85 ? near : free);
}

test('오목: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면으로 고르고 두기)', () => {
  const rng = seeded(77);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { win: 0, draw: 0 };
  let bans = 0;
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps <= SIZE * SIZE, '끝나지 않음');
      if (steps % 23 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      const seat = [0, 1].find(x => views[x].game.myTurn);
      assert.ok(seat != null, '둘 사람이 없음');
      const v = views[seat].game;
      assert.equal(views[1 - seat].game.myTurn, false);
      // 맨 위 줄의 맨 왼쪽 빈 칸은 흑에게 늘 열려 있다(흑이 둘 곳이 없는 일은 없음)
      const firstEmpty = v.board.flat().indexOf(0);
      assert.ok(!v.ban.some(([r, c]) => r * SIZE + c === firstEmpty));
      if (v.ban.length) bans++;
      // 첫 누름: 둘 수 있는 칸이면 고르기(local)
      let html = render(v, ctx(seat));
      const picks = locals(html).filter(l => l.pick);
      const empties = v.board.flat().filter(x => x === 0).length;
      assert.equal(picks.length, empties - (v.myColor === 'black' ? v.ban.length : 0), '고를 수 있는 칸 = 빈 칸(흑은 금지 자리 빼고)');
      assert.equal(sends(html).length, 0, '고르기 전엔 바로 보내는 칸 없음');
      // 둘째 누름: 고른 칸과 "여기 두기"가 같은 행동을 보냄
      const [r, c] = randomCell(v, rng);
      html = render(v, ctx(seat, { pick: [r, c], at: v.placed }));
      const ss = sends(html);
      assert.equal(ss.length, 2);
      for (const a of ss) assert.deepEqual(a, { type: 'place', r, c });
      const res = room.act(seat, ss[0]);
      assert.ok(res.ok, `행동 실패: ${JSON.stringify(ss[0])} → ${res.error}`);
      assert.equal(typeof render(views[1 - seat].game, ctx(1 - seat)), 'string');
    }
    assert.equal(room.phase, 'over');
    const res = room.result;
    assert.ok([0, 1, -1].includes(res.winner));
    assert.equal(typeof res.reason, 'string');
    ends[res.winner === -1 ? 'draw' : 'win']++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      const html = render(v, ctx(seat, { pick: [0, 0], at: v.placed }));
      assert.match(html, /omok-board/);
      assert.equal(sends(html).length + locals(html).length, 0, '끝나면 누를 칸 없음');
      if (res.winner !== -1) {
        assert.ok(v.line.length >= 5);
        assert.equal((html.match(/omok-win/g) || []).length, v.line.length, '이긴 줄 강조');
      }
    }
  }
  assert.ok(ends.win > 0);
  assert.ok(bans > 0, '무작위로 두어도 가끔은 흑 금지 자리가 생겨야');
});

test('오목 화면: 두 번 눌러 두기, 지난 고르기는 무시, 마지막 수·이름 esc', () => {
  const s = G.create(seeded(8), 0);
  let v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.equal((html.match(/class="omok-cell/g) || []).length, 225);
  assert.equal(locals(html).filter(l => l.pick).length, 225);
  assert.match(html, /omok-myturn/); assert.match(html, /내 차례예요\(흑\)/); assert.match(html, /아직 둔 수가 없어요/);
  // 고르면 반투명 돌 + 여기 두기 버튼
  html = render(v, ctx(0, { pick: [7, 7], at: 0 }));
  assert.match(html, /omok-ghost/); assert.match(html, /여기 두기 \(h8\)/);
  assert.equal(locals(html).filter(l => l.pick).length, 224, '고른 칸 말고 다른 칸 224');
  assert.equal(locals(html).filter(l => l.pick === null).length, 1, '다시 고르기');
  assert.deepEqual(sends(html), [{ type: 'place', r: 7, c: 7 }, { type: 'place', r: 7, c: 7 }], '고른 칸 + 여기 두기');
  // 상대 화면: 누를 칸 없음
  html = render(G.view(s, 1), ctx(1, { pick: [7, 7], at: 0 }));
  assert.equal(sends(html).length + locals(html).length, 0); assert.match(html, /상대가 생각 중/);

  ok(s, 0, { type: 'place', r: 7, c: 7 });
  v = G.view(s, 0);
  html = render(v, ctx(0, { pick: [7, 8], at: 0 }));
  assert.equal(sends(html).length, 0, '지난 차례에 고른 것은 무시');
  v = G.view(s, 1);
  html = render(v, ctx(1, { pick: [7, 7], at: v.placed }));
  assert.equal(sends(html).length, 0, '이미 찬 칸을 고른 local은 무시');
  assert.equal((html.match(/omok-cell[^"]*omok-last/g) || []).length, 1);
  assert.match(html, /상대 마지막 수 h8/);
  for (const bad of [{ pick: 'x' }, { pick: [99, 99], at: 1 }, { pick: [1.5, 2], at: 1 }, { pick: null }]) assert.equal(typeof render(v, ctx(1, bad)), 'string');
  assert.equal(typeof render(v, { me: 1, meName: '<b>', oppName: '"', local: undefined }), 'string');
  assert.match(render(v, { me: 1, meName: '<b>', oppName: 'x', local: {} }), /&lt;b&gt;/, '이름은 esc');
});
