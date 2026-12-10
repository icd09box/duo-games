// 9줄 바둑: 시작, 잘못된 요청, 잡기(한 점·무리·여러 무리), 자충수 금지(잡으면 허용), 단순 패, 통과·계가 단계(죽은 돌 표시·확인·계속 두기),
// 넓이 계산 점수(덤 6.5), 400수 계가, JSON 복원, 무작위로 끝까지 30판(방을 거쳐, 계가는 두 사람 동시), 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { SIZE, KOMI, MAX_MOVES, areaScore, tryPlace, groupAt } from '../js/games/baduk.js';
import render from '../js/ui/board/baduk.js';

if (!Object.hasOwn(GAMES, G.id)) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); return r.error; };
const unesc = t => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sends = html => [...html.matchAll(/data-send='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const sortCells = list => list.map(p => p.join(',')).sort();
const place = (r, c) => ({ type: 'place', r, c });
/** 글자 그림으로 판 만들기: B = 흑(자리0) · W = 백(자리1) · . 빈 곳. 모자란 줄은 빈 줄 */
function fromRows(rows) {
  return Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => {
    const ch = (rows[r] || '')[c];
    return ch === 'B' ? 0 : ch === 'W' ? 1 : null;
  }));
}
/** 자리0이 흑인 판에 돌을 놓은 상태 */
function setup(rows, turn = 0) {
  const s = G.create(seeded(1), 0);
  s.board = fromRows(rows); s.turn = turn;
  return s;
}
const stonesOf = (s, who) => s.board.flat().filter(x => x === who).length;

test('9줄 바둑: 시작은 빈 9×9 판, 먼저 하는 사람이 흑, 81곳 다 둘 수 있음', () => {
  const s = G.create(seeded(1), 0);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myColor, 'black'); assert.equal(v1.myColor, 'white');
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false);
  assert.equal(v0.stage, 'play'); assert.equal(v0.over, false);
  assert.equal(v0.legal.length, 81); assert.deepEqual(v1.legal, [], '차례 아니면 둘 곳 목록 없음');
  assert.deepEqual(v0.ko, []); assert.equal(v0.myCaps, 0); assert.equal(v0.moves, 0); assert.equal(v0.maxMoves, 400);
  assert.equal(v0.komi, 6.5); assert.equal(v0.score, null); assert.equal(v0.area, null); assert.deepEqual(v0.dead, []);
  assert.equal(v0.agree, null); assert.equal(v0.final, false); assert.equal(v0.last, null);
  assert.equal(G.result(s), null);
  const t = G.create(seeded(2), 1);
  assert.equal(G.view(t, 1).myColor, 'black'); assert.equal(G.view(t, 1).myTurn, true); assert.equal(G.view(t, 0).myTurn, false);
});

test('9줄 바둑: 차례·빈 곳·범위·단계 확인, 이상한 요청은 err', () => {
  const s = G.create(seeded(3), 0);
  no(s, 1, place(4, 4), '차례 아님');
  no(s, 1, { type: 'pass' }, '차례 아니면 통과도 못 함');
  for (const bad of [null, 'x', 7, {}, { type: 'zzz' }, { type: 5 }]) no(s, 0, bad);
  for (const [r, c] of [[-1, 0], [9, 0], [0, 9], [4.5, 3], ['4', 4], [null, 4], [4, undefined], [[4], 4]]) no(s, 0, place(r, c));
  for (const type of ['dead', 'score', 'resume']) assert.match(no(s, 0, { type, r: 4, c: 4 }), /계가 단계가 아니에요/);
  ok(s, 0, place(4, 4));
  no(s, 1, place(4, 4), '돌이 있는 곳');
  no(s, 0, place(3, 3), '두 번 연속 못 둠');
  ok(s, 1, place(2, 2));
  const v = G.view(s, 0);
  assert.equal(v.board[4][4], 1); assert.equal(v.board[2][2], 2, '판은 자리 기준(1 내 돌 · 2 상대 돌)');
  assert.deepEqual(v.last, { mine: false, at: [2, 2], pass: false, captured: 0 });
  assert.equal(v.moves, 2); assert.equal(v.legal.length, 79);
});

test('9줄 바둑: 잡기 — 한 점(가운데·귀), 변의 무리, 두 무리를 한 번에', () => {
  // 가운데 한 점
  let s = setup(['', '', '', '....B', '...BW', '....B']);
  ok(s, 0, place(4, 5));
  assert.equal(s.board[4][4], null); assert.deepEqual(s.caps, [1, 0]);
  assert.deepEqual(G.view(s, 0).last, { mine: true, at: [4, 5], pass: false, captured: 1 });
  assert.equal(G.view(s, 1).oppCaps, 1); assert.equal(G.view(s, 1).myCaps, 0);
  // 귀 한 점(활로 2)
  s = setup(['WB']);
  ok(s, 0, place(1, 0));
  assert.equal(s.board[0][0], null); assert.equal(s.caps[0], 1);
  // 변의 세 점 무리
  s = setup(['..BWWWB', '...BB']);
  assert.equal(groupAt(s.board, 0, 4).libs, 1); assert.equal(groupAt(s.board, 0, 4).stones.length, 3);
  ok(s, 0, place(1, 5));
  assert.equal(stonesOf(s, 1), 0); assert.equal(s.caps[0], 3);
  // 따로 떨어진 두 무리를 한 수로
  s = setup(['W.WB', 'B.B']);
  ok(s, 0, place(0, 1));
  assert.equal(s.board[0][0], null); assert.equal(s.board[0][2], null); assert.equal(s.caps[0], 2);
  assert.equal(G.view(s, 1).last.captured, 2);
  // 백도 잡는다(귀의 흑 한 점)
  s = setup(['B'], 1);
  ok(s, 1, place(0, 1)); ok(s, 0, place(8, 8)); ok(s, 1, place(1, 0));
  assert.equal(s.board[0][0], null); assert.deepEqual(s.caps, [0, 1]);
});

test('9줄 바둑: 자충수 금지 — 단, 그 수로 상대를 잡으면 허용', () => {
  // 백 집 안 한 점 자충
  let s = setup(['.W', 'W']);
  assert.match(no(s, 0, place(0, 0)), /자충수/);
  assert.ok(!G.view(s, 0).legal.some(([r, c]) => r === 0 && c === 0), 'view의 둘 곳에서도 빠짐');
  assert.ok(G.view(s, 0).legal.length === 78);
  // 여러 점 자충: (0,0) 흑에 (0,1)을 이으면 무리 활로 0
  s = setup(['B.W', 'WW']);
  assert.match(no(s, 0, place(0, 1)), /자충수/);
  assert.equal(s.board[0][1], null); assert.equal(s.turn, 0, '못 둔 수는 차례를 안 넘김');
  // 활로가 없는 곳이지만 상대 무리를 잡으면 둘 수 있음
  s = setup(['.WB', 'WB']);
  assert.equal(tryPlace(s.board, 0, 0, 0).captured.length, 1);
  ok(s, 0, place(0, 0));
  assert.equal(s.board[0][1], null); assert.equal(s.board[0][0], 0); assert.equal(s.caps[0], 1);
  assert.equal(groupAt(s.board, 0, 0).libs, 1);
});

test('9줄 바둑: 단순 패 — 바로 전 판 모양으로 되돌리는 수는 못 둠, 한 수 쉬면 됨', () => {
  //   . B W .
  //   B W . W
  //   . B W .
  const s = setup(['.BW', 'BW.W', '.BW']);
  ok(s, 0, place(1, 2));                 // 흑이 (1,1) 백 한 점을 따냄
  assert.equal(s.board[1][1], null);
  let v1 = G.view(s, 1), v0 = G.view(s, 0);
  assert.deepEqual(v1.ko, [[1, 1]]); assert.deepEqual(v0.ko, [[1, 1]], '패 자리는 두 사람 다 봄');
  assert.ok(!v1.legal.some(([r, c]) => r === 1 && c === 1));
  assert.match(no(s, 1, place(1, 1)), /패/);
  assert.match(render(v1, ctx(1)), /baduk-komark/);
  ok(s, 1, place(8, 8));                 // 백이 다른 곳에 한 수(팻감)
  assert.deepEqual(G.view(s, 0).ko, [], '흑 차례엔 패 금지 없음');
  ok(s, 0, place(8, 0));
  ok(s, 1, place(1, 1));                 // 이제 되따낼 수 있음
  assert.equal(s.board[1][2], null); assert.deepEqual(s.caps, [1, 1]);
  assert.deepEqual(G.view(s, 0).ko, [[1, 2]]);
  assert.match(no(s, 0, place(1, 2)), /패/, '흑도 바로 되따내기 금지');
  // 흑이 패 대신 통과해도, 백이 패를 잇지 않고 다른 곳에 두면 흑이 되따낼 수 있음
  ok(s, 0, { type: 'pass' });
  ok(s, 1, place(7, 7));
  ok(s, 0, place(1, 2));
  assert.equal(s.board[1][1], null);
});

test('9줄 바둑: 둘이 연달아 통과하면 계가 단계, 사이에 돌을 두면 다시 셈', () => {
  const s = G.create(seeded(4), 0);
  ok(s, 0, place(4, 4));
  ok(s, 1, { type: 'pass' });
  let v0 = G.view(s, 0);
  assert.equal(v0.passes, 1); assert.deepEqual(v0.last, { mine: false, at: null, pass: true, captured: 0 });
  assert.match(render(v0, ctx(0)), /상대가 통과했어요/);
  ok(s, 0, place(3, 3));
  assert.equal(G.view(s, 0).passes, 0, '돌을 두면 통과 수가 0으로');
  ok(s, 1, { type: 'pass' }); ok(s, 0, { type: 'pass' });
  assert.equal(s.stage, 'count'); assert.equal(s.moves, 5);
  v0 = G.view(s, 0); const v1 = G.view(s, 1);
  assert.equal(v0.stage, 'count'); assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, true, '계가는 둘 다 할 일');
  assert.deepEqual(v0.legal, []); assert.deepEqual(v0.agree, { me: false, opp: false });
  assert.deepEqual(v0.score, { me: 81, opp: 6.5 }, '흑 돌 2 + 집 79, 백은 덤만');
  assert.match(no(s, 0, place(0, 0)), /계가 단계/);
  assert.match(no(s, 1, { type: 'pass' }), /계가 단계/);
  assert.equal(G.result(s), null);
});

test('9줄 바둑: 계가 — 죽은 돌 무리 표시(같이 보임)·확인·표시 바꾸면 다시 확인, 점수 = 산 돌 + 집 + 덤', () => {
  // 흑: 4열 벽, 백: 5열 벽. 흑 집 안에 백 두 점 무리 (1,1)(2,1)
  const rows = [];
  for (let r = 0; r < 9; r++) rows.push(`${r === 1 || r === 2 ? '.W' : '..'}..BW...`);
  const s = setup(rows);
  ok(s, 0, { type: 'pass' }); ok(s, 1, { type: 'pass' });
  // 표시 전: 흑 집은 백 돌에 닿아 집이 아님
  assert.deepEqual(G.view(s, 0).score, { me: 9, opp: 9 + 2 + 27 + KOMI });
  // 무리 한 점을 누르면 두 점이 같이 표시됨
  ok(s, 1, { type: 'dead', r: 2, c: 1 });
  for (const seat of [0, 1]) assert.deepEqual(sortCells(G.view(s, seat).dead), ['1,1', '2,1'], '두 사람 화면에 같은 표시');
  let v0 = G.view(s, 0);
  assert.deepEqual(v0.score, { me: 45, opp: 36 + KOMI });
  assert.equal(v0.area[1][1], 1, '죽은 돌 자리는 흑 집'); assert.equal(v0.area[0][0], 1); assert.equal(v0.area[0][8], 2);
  assert.equal(v0.area[0][4], 0, '돌 자리는 집 표시 없음');
  assert.equal(G.view(s, 1).area[1][1], 2, '백 화면에선 상대 집');
  // 확인 → 상대가 표시를 바꾸면 확인이 풀림
  ok(s, 0, { type: 'score' });
  assert.match(no(s, 0, { type: 'score' }), /이미 확인/);
  assert.deepEqual(G.view(s, 1).agree, { me: false, opp: true });
  assert.equal(G.view(s, 0).myTurn, false); assert.equal(G.view(s, 1).myTurn, true);
  ok(s, 1, { type: 'dead', r: 1, c: 1 });              // 해제
  assert.deepEqual(G.view(s, 0).dead, []); assert.deepEqual(G.view(s, 0).agree, { me: false, opp: false });
  for (const bad of [{ type: 'dead', r: 0, c: 0 }, { type: 'dead', r: 9, c: 0 }, { type: 'dead' }, { type: 'zzz' }]) no(s, 0, bad);
  ok(s, 0, { type: 'dead', r: 1, c: 1 });              // 다시 표시
  ok(s, 1, { type: 'score' });
  assert.equal(G.result(s), null);
  ok(s, 0, { type: 'score' });
  assert.deepEqual(G.result(s), { winner: 0, score: [45, 42.5], unit: '집', reason: '흑이 2.5집 차이로 이겼어요(백 덤 6.5 포함).' });
  const end = G.view(s, 1);
  assert.equal(end.over, true); assert.equal(end.stage, 'over'); assert.equal(end.myTurn, false);
  assert.deepEqual(end.score, { me: 42.5, opp: 45 }); assert.deepEqual(sortCells(end.dead), ['1,1', '2,1']);
  no(s, 1, { type: 'resume' }, '끝난 게임');
  const html = render(end, ctx(1));
  assert.equal(sends(html).length, 0, '끝나면 누를 것 없음'); assert.match(html, /baduk-dead/);
});

test('9줄 바둑: 점수는 [자리0, 자리1] 순서, 백(덤)이 이기는 경우·흑이 자리1인 경우', () => {
  // 흑이 자리1: 흑 4열 벽, 백 5열 벽 → 흑 9+36 = 45, 백 9+27+6.5 = 42.5
  const s = G.create(seeded(5), 1);
  for (let r = 0; r < 9; r++) { s.board[r][4] = 1; s.board[r][5] = 0; }   // 자리1(흑) 4열, 자리0(백) 5열
  ok(s, 1, { type: 'pass' }); ok(s, 0, { type: 'pass' });
  ok(s, 0, { type: 'score' }); ok(s, 1, { type: 'score' });
  assert.deepEqual(G.result(s), { winner: 1, score: [42.5, 45], unit: '집', reason: '흑이 2.5집 차이로 이겼어요(백 덤 6.5 포함).' });

  // 똑같이 나뉘면 덤으로 백 승: 흑 4열·백 4열이 아니라 흑 3열 벽(흑 9+27=36), 백 5열 벽(백 9+27+6.5), 4열은 중립
  const t = G.create(seeded(6), 0);
  for (let r = 0; r < 9; r++) { t.board[r][3] = 0; t.board[r][5] = 1; }
  ok(t, 0, { type: 'pass' }); ok(t, 1, { type: 'pass' });
  assert.deepEqual(G.view(t, 0).score, { me: 36, opp: 42.5 });
  assert.equal(G.view(t, 0).area[0][4], 0, '양쪽 돌에 닿은 빈 곳은 아무 집도 아님');
  ok(t, 1, { type: 'score' }); ok(t, 0, { type: 'score' });
  assert.deepEqual(G.result(t), { winner: 1, score: [36, 42.5], unit: '집', reason: '백이 6.5집 차이로 이겼어요(백 덤 6.5 포함).' });
});

test('9줄 바둑: 넓이 계산(areaScore)', () => {
  const empty = fromRows([]);
  assert.deepEqual(areaScore(empty).pts, [0, 0], '빈 판은 아무 집도 아님');
  const one = fromRows(['', '', '', '', '....B']);
  assert.deepEqual(areaScore(one).pts, [81, 0], '돌 하나면 나머지 빈 곳 전부가 그 집');
  const two = fromRows(['', '', '', '', '...BW']);
  assert.deepEqual(areaScore(two).pts, [1, 1]);
  const dead = fromRows([]).map(row => row.map(() => false));
  dead[4][4] = true;
  assert.deepEqual(areaScore(two, dead).pts, [81, 0], '죽은 돌은 빼고 빈 곳으로 셈');
  assert.equal(areaScore(two, dead).owner[4][4], 0);
});

test('9줄 바둑: 계속 두기 — 표시를 지우고 다음 차례부터 다시', () => {
  const s = G.create(seeded(7), 0);
  ok(s, 0, place(4, 4)); ok(s, 1, place(4, 5));
  ok(s, 0, { type: 'pass' }); ok(s, 1, { type: 'pass' });   // 흑이 먼저 통과 → 다음 차례는 흑
  ok(s, 1, { type: 'dead', r: 4, c: 4 }); ok(s, 0, { type: 'score' });
  ok(s, 1, { type: 'resume' });
  const v0 = G.view(s, 0);
  assert.equal(v0.stage, 'play'); assert.equal(v0.myTurn, true); assert.equal(G.view(s, 1).myTurn, false);
  assert.deepEqual(v0.dead, []); assert.equal(v0.agree, null); assert.equal(v0.score, null); assert.equal(v0.passes, 0);
  assert.equal(s.board[4][4], 0, '표시했던 돌은 그대로 판에');
  ok(s, 0, { type: 'pass' });
  assert.equal(s.stage, 'play', '한 번 통과로는 계가 안 함');
  ok(s, 1, { type: 'pass' });
  assert.equal(s.stage, 'count');
});

test(`9줄 바둑: ${MAX_MOVES}수(통과 포함)가 되면 바로 계가, 계속 두기는 없음`, () => {
  const s = G.create(seeded(8), 0);
  ok(s, 0, place(2, 2)); ok(s, 1, place(6, 6));
  s.moves = MAX_MOVES - 1;
  ok(s, 0, place(2, 6));
  assert.equal(s.stage, 'count'); assert.equal(s.final, true);
  const v = G.view(s, 1);
  assert.equal(v.final, true); assert.equal(v.myTurn, true);
  const html = render(v, ctx(1));
  assert.ok(!sends(html).some(a => a.type === 'resume'), '계속 두기 버튼 없음');
  assert.match(html, /400수가 되어 계가/);
  assert.match(no(s, 1, { type: 'resume' }), /더 둘 수 없어요/);
  ok(s, 1, { type: 'score' }); ok(s, 0, { type: 'score' });
  // 흑 2점 · 백 1점, 빈 곳은 양쪽에 닿아 집 없음 → 흑 2 : 백 1 + 6.5
  assert.deepEqual(G.result(s), { winner: 1, score: [2, 7.5], unit: '집', reason: '400수가 되어 계가했어요. 백이 5.5집 차이로 이겼어요(백 덤 6.5 포함).' });
});

test('9줄 바둑: 상태를 JSON으로 저장·복원해도 이어서(패·계가 포함)', () => {
  let s = setup(['.BW', 'BW.W', '.BW']);
  ok(s, 0, place(1, 2));
  s = JSON.parse(JSON.stringify(s));
  assert.match(no(s, 1, place(1, 1)), /패/, '복원 뒤에도 패 금지');
  ok(s, 1, { type: 'pass' });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'pass' });
  ok(s, 0, { type: 'dead', r: 0, c: 2 });
  s = JSON.parse(JSON.stringify(s));
  assert.deepEqual(G.view(s, 1).dead, [[0, 2]]);
  ok(s, 0, { type: 'score' });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'score' });
  // 흑: 돌 4 + 집 2((0,0)·따낸 (1,1)), 백: 산 돌 2 + 덤(죽은 (0,2)는 빈 곳이 되어 양쪽에 닿음)
  assert.deepEqual(G.result(s).score, [6, 8.5]);
});

/** 화면 데이터만 보고 할 수 있는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'play') {
    // 처음 60수는 거의 안 통과하고(잡기·패가 나오게), 그 뒤로 점점 자주 통과
    if (!v.legal.length || rng() < (v.moves < 60 ? 0.005 : 0.02 + (v.moves - 60) / 120)) return { type: 'pass' };
    const [r, c] = pick(rng, v.legal);
    return place(r, c);
  }
  const x = rng();
  const stones = [];
  v.board.forEach((row, r) => row.forEach((val, c) => { if (val) stones.push([r, c]); }));
  if (x < 0.25 && stones.length) { const [r, c] = pick(rng, stones); return { type: 'dead', r, c }; }
  if (x < 0.35 && !v.final) return { type: 'resume' };
  return { type: 'score' };
}

test('9줄 바둑: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 계가는 두 사람이 동시에)', () => {
  const rng = seeded(91);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const seen = { win: [0, 0], captures: 0, ko: 0, resume: 0, final: 0, deadEnd: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 3000, '끝나지 않음');
      if (steps % 37 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      const order = rng() < 0.5 ? [0, 1] : [1, 0];
      let moved = false;
      for (const seat of order) {
        const v = views[seat].game;
        const html = render(v, ctx(seat));
        assert.equal(typeof html, 'string');
        const ss = sends(html);
        if (v.stage === 'play') {
          // 화면이 보내는 수 = view의 둘 곳 + 통과(내 차례일 때만)
          assert.deepEqual(sortCells(ss.filter(a => a.type === 'place').map(a => [a.r, a.c])), sortCells(v.legal));
          assert.equal(ss.some(a => a.type === 'pass'), v.myTurn);
          if (v.ko.length) seen.ko++;
        } else {
          // 계가: 돌마다 표시 버튼, 확인 안 했으면 "이대로 계가"
          assert.equal(ss.filter(a => a.type === 'dead').length, v.board.flat().filter(x => x).length);
          assert.equal(ss.some(a => a.type === 'score'), !v.agree.me);
          assert.equal(ss.some(a => a.type === 'resume'), !v.final);
        }
        const a = randomAction(v, rng);
        if (!a) continue;
        assert.ok(ss.some(x => JSON.stringify(x) === JSON.stringify(a)), `화면에 없는 행동 ${JSON.stringify(a)}`);
        if (a.type === 'resume') seen.resume++;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 할 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const res = room.result, st = room.state;
    assert.ok(res.winner === 0 || res.winner === 1, '덤이 .5라 비김 없음');
    assert.equal(res.unit, '집');
    assert.equal(res.score[res.winner] > res.score[1 - res.winner], true);
    assert.equal((res.score[0] + res.score[1]) % 1, 0.5, '백 덤 6.5가 들어감');
    assert.ok(res.score[0] + res.score[1] <= 81 + KOMI);
    seen.win[res.winner]++;
    seen.captures += st.caps[0] + st.caps[1];
    if (st.final) seen.final++;
    if (st.dead.some(row => row.some(Boolean))) seen.deadEnd++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false); assert.equal(v.stage, 'over');
      assert.deepEqual(v.score, { me: res.score[seat], opp: res.score[1 - seat] });
      const html = render(v, ctx(seat));
      assert.match(html, /baduk-board/); assert.equal(sends(html).length, 0, '끝나면 누를 것 없음');
    }
  }
  assert.ok(seen.captures > 0, '무작위로 두면 잡기가 나와야');
  assert.ok(seen.ko > 0, '가끔은 패가 나와야');
  assert.ok(seen.resume > 0, '가끔은 계속 두기');
  assert.ok(seen.deadEnd > 0, '죽은 돌 표시로 끝난 판도');
});

test('9줄 바둑 화면: 둘 곳 점·통과 버튼, 계가 버튼·확인 표시, 이름 esc, 이상한 local', () => {
  const s = G.create(seeded(9), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="baduk-cell/g) || []).length, 81);
  assert.equal(sends(html).filter(a => a.type === 'place').length, 81);
  assert.ok(sends(html).some(a => a.type === 'pass'));
  assert.match(html, /baduk-myturn/); assert.match(html, /내 차례예요\(흑\)/); assert.match(html, /아직 둔 수가 없어요/);
  html = render(G.view(s, 1), ctx(1));
  assert.equal(sends(html).length, 0); assert.match(html, /상대가 생각 중/);

  ok(s, 0, place(4, 4));
  html = render(G.view(s, 1), ctx(1));
  assert.equal((html.match(/baduk-cell[^"]*baduk-last/g) || []).length, 1);
  assert.match(html, /상대 마지막 수 e5/);
  ok(s, 1, { type: 'pass' }); ok(s, 0, { type: 'pass' });
  html = render(G.view(s, 1), ctx(1));
  assert.deepEqual(sends(html).map(a => a.type).sort(), ['dead', 'resume', 'score']);
  assert.match(html, /이대로 계가/); assert.match(html, /scoreline/);
  ok(s, 1, { type: 'score' });
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /확인했어요/); assert.ok(!sends(html).some(a => a.type === 'score'), '확인한 뒤엔 확인 버튼이 안 보냄');
  assert.match(render(G.view(s, 0), ctx(0)), /상대 <b class="baduk-ok">확인 ✓<\/b>/);
  const v = G.view(s, 0);
  for (const bad of [{ pick: 'x' }, { sel: [99, 99] }, null, undefined]) assert.equal(typeof render(v, ctx(0, bad)), 'string');
  assert.match(render(v, { me: 0, meName: '<b>', oppName: 'x', local: {} }), /&lt;b&gt;/, '이름은 esc');
});
