// 장기: 차림 고르기(동시·숨김)·기물별 이동(궁성 대각선·포·마/상 막힘·졸)·장군 피하기·외통·200수 점수 + 무작위 30판 + 화면
import { test } from 'node:test';
import assert from 'node:assert/strict';
import G, { pseudoTargets, attacked, inCheck, legalMoves, points, setupPieces, SETUPS, SLOTS, MAX_PLY, ROWS, COLS } from '../js/games/janggi.js';
import render from '../js/ui/board/janggi.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const emptyBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));
/** 빈 판에 말을 놓고 바로 두는 단계로. pieces = [[행, 열, 자리, 말]], cho = 초 자리(아래) */
function setup(pieces, { turn = 0, cho = 0 } = {}) {
  const s = G.create(seeded(1), cho);
  s.stage = 'play'; s.picks = [0, 0]; s.board = emptyBoard(); s.turn = turn;
  for (const [r, c, o, p] of pieces) s.board[r][c] = { o, p };
  return s;
}
const key = list => list.map(String).sort();
/** 말 규칙만 따진 갈 곳 */
const T = (s, r, c) => key(pseudoTargets(s.board, s.cho, r, c));
/** 장군까지 따진 합법 갈 곳 */
const LT = (s, seat, r, c) => key(legalMoves(s, seat).find(m => m.from[0] === r && m.from[1] === c)?.to || []);
const mv = (from, to) => ({ type: 'move', from, to });
/** 둘 다 차림을 고른 처음 판 */
function started(cho = 0, picks = [0, 0]) {
  const s = G.create(seeded(2), cho);
  assert.ok(G.act(s, 0, { type: 'setup', pick: picks[0] }).ok);
  assert.ok(G.act(s, 1, { type: 'setup', pick: picks[1] }).ok);
  return s;
}

test('장기: 차림 고르기는 동시 행동, 상대 차림은 둘 다 고를 때까지 숨김', () => {
  const s = G.create(seeded(3), 1);                       // 자리 1이 초(아래·먼저)
  assert.equal(s.stage, 'setup');
  for (const seat of [0, 1]) { const v = G.view(s, seat); assert.equal(v.myTurn, true); assert.deepEqual(v.moves, []); assert.equal(v.myPick, null); }
  for (const bad of [null, {}, { type: 'setup' }, { type: 'setup', pick: -1 }, { type: 'setup', pick: 4 }, { type: 'setup', pick: 1.5 }, { type: 'setup', pick: '1' }, mv([6, 0], [5, 0])]) {
    assert.equal(G.act(s, 1, bad).ok, false, JSON.stringify(bad));
  }
  assert.ok(G.act(s, 1, { type: 'setup', pick: 2 }).ok);
  assert.equal(G.act(s, 1, { type: 'setup', pick: 0 }).ok, false, '두 번 못 고름');
  const v1 = G.view(s, 1), v0 = G.view(s, 0);
  assert.equal(v1.myTurn, false); assert.equal(v1.myPick, 2); assert.equal(v1.oppPicked, false);
  assert.equal(v0.myTurn, true); assert.equal(v0.oppPicked, true); assert.equal(v0.oppPick, null);
  // 상대가 고른 차림은 화면 데이터 어디에도 없다(판에 마·상이 아직 없음, 번호 2도 없음)
  const j0 = JSON.stringify(v0);
  assert.doesNotMatch(j0, /"ma"|"sang"/);
  assert.ok(!Object.values(v0).includes(2));
  assert.equal(s.turn, null);
  assert.ok(G.act(s, 0, { type: 'setup', pick: 1 }).ok);
  assert.equal(s.stage, 'play'); assert.equal(s.turn, 1, '초가 먼저');
  // 초(자리 1, 아래) 마상상마: 9행 1·2·6·7열 = 마 상 상 마
  assert.deepEqual([1, 2, 6, 7].map(c => s.board[9][c]), [{ o: 1, p: 'ma' }, { o: 1, p: 'sang' }, { o: 1, p: 'sang' }, { o: 1, p: 'ma' }]);
  // 한(자리 0, 위) 상마상마는 한 사람 왼쪽(7열)부터: 0행 7·6·2·1열 = 상 마 상 마
  assert.deepEqual([7, 6, 2, 1].map(c => s.board[0][c].p), ['sang', 'ma', 'sang', 'ma']);
  const w0 = G.view(s, 0), w1 = G.view(s, 1);
  assert.equal(w0.oppPick, 2); assert.equal(w1.oppPick, 1);
  assert.equal(w0.side, 'han'); assert.equal(w0.flip, true); assert.equal(w1.side, 'cho'); assert.equal(w1.flip, false);
  assert.equal(w1.myTurn, true); assert.equal(w0.myTurn, false);
  assert.equal(G.act(s, 0, { type: 'setup', pick: 0 }).ok, false, '두는 단계에선 차림 못 바꿈');
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test('장기: 차림 4가지와 처음 판(궁·사·차·포·졸 자리, 초 31수)', () => {
  for (let i = 0; i < SETUPS.length; i++) {
    for (const side of ['cho', 'han']) {
      const got = setupPieces(side, i).map(g => (g.p === 'ma' ? '마' : '상')).join('');
      assert.equal(got, SETUPS[i]);
      assert.deepEqual(setupPieces(side, i).map(g => [g.r, g.c]), SLOTS[side]);
    }
  }
  const s = started(0, [0, 0]);
  const row = r => s.board[r].map(p => (p ? p.p : '.')).join(' ');
  assert.equal(row(9), 'cha ma sang sa . sa ma sang cha');
  assert.equal(row(8), '. . . . gung . . . .');
  assert.equal(row(7), '. po . . . . . po .');
  assert.equal(row(6), 'jol . jol . jol . jol . jol');
  assert.equal(row(0), 'cha sang ma sa . sa sang ma cha');   // 한 마상마상(한 사람 왼쪽부터) = 위에서 보면 거꾸로
  assert.equal(row(3), 'jol . jol . jol . jol . jol');
  assert.equal(legalMoves(s, 0).reduce((n, m) => n + m.to.length, 0), 31);
  assert.deepEqual(G.view(s, 0).points, { me: 72, opp: 73.5 });
  assert.deepEqual(G.view(s, 1).points, { me: 73.5, opp: 72 });
});

test('장기: 잘못된 행동은 던지지 않고 거절, 상태 그대로', () => {
  const s = started();
  const before = JSON.stringify(s);
  assert.equal(G.act(s, 1, mv([3, 0], [4, 0])).ok, false, '차례 아님');
  for (const bad of [null, 7, {}, { type: 'jump' }, { type: 'move' }, mv([6, 0]), mv([6, 0], [5]), mv([6.5, 0], [5, 0]), mv([10, 0], [9, 0]),
    mv('6,0', [5, 0]), mv([6, 0], [5, '0']), mv([6, -1], [5, 0]), { type: 'setup', pick: 1 }]) {
    assert.equal(G.act(s, 0, bad).ok, false, JSON.stringify(bad));
  }
  assert.equal(G.act(s, 0, mv([5, 0], [4, 0])).ok, false, '빈 점');
  assert.equal(G.act(s, 0, mv([3, 0], [4, 0])).ok, false, '상대 말');
  assert.equal(G.act(s, 0, mv([6, 0], [7, 0])).ok, false, '졸은 뒤로 못 감');
  assert.equal(G.act(s, 0, mv([9, 0], [9, 1])).ok, false, '내 말 칸');
  assert.equal(G.act(s, 0, mv([8, 4], [6, 4])).ok, false, '궁은 한 칸만');
  assert.equal(JSON.stringify(s), before);
  assert.ok(G.act(s, 0, mv([6, 0], [5, 0])).ok);
  assert.equal(s.turn, 1); assert.equal(s.ply, 1);
  assert.deepEqual(G.view(s, 1).last, { from: [6, 0], to: [5, 0], p: 'jol', cap: null, check: false, mine: false });
});

test('장기: 궁·사는 궁성 안에서 선 따라 한 칸(궁성 대각선 포함)', () => {
  // 초 궁 가운데: 8방향
  let s = setup([[8, 4, 0, 'gung'], [1, 4, 1, 'gung']]);
  assert.deepEqual(T(s, 8, 4), key([[7, 3], [7, 4], [7, 5], [8, 3], [8, 5], [9, 3], [9, 4], [9, 5]]));
  // 한 궁 가운데도 8방향
  assert.deepEqual(T(s, 1, 4), key([[0, 3], [0, 4], [0, 5], [1, 3], [1, 5], [2, 3], [2, 4], [2, 5]]));
  // 모서리: 곧게 둘 + 가운데로 대각선 하나. 궁성 밖(9,2)·(8,2)은 못 감
  s = setup([[9, 3, 0, 'gung'], [1, 4, 1, 'gung']]);
  assert.deepEqual(T(s, 9, 3), key([[8, 3], [9, 4], [8, 4]]));
  // 변 가운데(8,3): 대각선 없음
  s = setup([[8, 3, 0, 'gung'], [1, 4, 1, 'gung']]);
  assert.deepEqual(T(s, 8, 3), key([[7, 3], [9, 3], [8, 4]]));
  // 사도 같은 규칙: (7,4)는 궁성 밖(6,4)로 못 나가고 대각선도 없음, 모서리 (7,5)는 가운데로 대각선
  s = setup([[9, 4, 0, 'gung'], [7, 4, 0, 'sa'], [7, 5, 0, 'sa'], [1, 4, 1, 'gung']]);
  assert.deepEqual(T(s, 7, 4), key([[7, 3], [8, 4]]));
  assert.deepEqual(T(s, 7, 5), key([[8, 5], [8, 4]]));
  // 한 사 (2,3) 모서리: 위(1,3)·오른쪽(2,4)·가운데(1,4)는 궁이라 못 감
  s = setup([[9, 4, 0, 'gung'], [1, 4, 1, 'gung'], [2, 3, 1, 'sa']]);
  assert.deepEqual(T(s, 2, 3), key([[1, 3], [2, 4]]));
});

test('장기: 차는 곧게 멀리 + 궁성 대각선, 처음 만난 상대 말까지', () => {
  // 초 궁성 모서리 (7,3)의 차: 위 7 + 아래 2 + 왼쪽 3 + 오른쪽 5 + 대각선 (8,4)(9,5)
  let s = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [7, 3, 0, 'cha']]);
  const t = T(s, 7, 3);
  assert.equal(t.length, 19);
  for (const p of [[8, 4], [9, 5], [0, 3], [9, 3], [7, 0], [7, 8]]) assert.ok(t.includes(String(p)), String(p));
  // 궁성 밖에서는 대각선 없음
  s = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [5, 3, 0, 'cha']]);
  assert.ok(!T(s, 5, 3).includes('4,4') && !T(s, 5, 3).includes('6,4'));
  // 궁성 가운데 차: 네 모서리 모두
  s = setup([[9, 4, 0, 'gung'], [0, 3, 1, 'gung'], [1, 4, 0, 'cha'], [1, 3, 0, 'jol'], [1, 5, 0, 'jol'], [0, 4, 0, 'jol'], [2, 4, 0, 'jol']]);
  assert.deepEqual(T(s, 1, 4), key([[0, 3], [0, 5], [2, 3], [2, 5]]));
  // 한 궁성 모서리 (0,5)에서 대각선: 가운데 상대 궁을 잡을 수 있고 그 너머는 못 감
  s = setup([[9, 4, 0, 'gung'], [1, 4, 1, 'gung'], [0, 5, 0, 'cha'], [0, 4, 1, 'sa'], [0, 6, 0, 'jol'], [1, 5, 0, 'jol']]);
  assert.deepEqual(T(s, 0, 5), key([[0, 4], [1, 4]]));
  // 내 말은 못 넘고 못 잡음, 상대 말은 처음 것만 잡음
  s = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [5, 0, 0, 'cha'], [3, 0, 1, 'jol'], [2, 0, 1, 'cha'], [6, 0, 0, 'jol'], [5, 1, 0, 'ma']]);
  assert.deepEqual(T(s, 5, 0), key([[4, 0], [3, 0]]));
});

test('장기: 포는 말 하나(포 아님)를 넘어서만 가고, 포는 넘지도 잡지도 못함', () => {
  const kings = [[9, 4, 0, 'gung'], [0, 4, 1, 'gung']];
  // 넘을 말이 없으면 못 움직임
  let s = setup([...kings, [5, 1, 0, 'po']]);
  assert.deepEqual(T(s, 5, 1), []);
  // 오른쪽 (5,3) 졸을 넘어 (5,4)~(5,8) 빈 점
  s = setup([...kings, [5, 1, 0, 'po'], [5, 3, 0, 'jol']]);
  assert.deepEqual(T(s, 5, 1), key([[5, 4], [5, 5], [5, 6], [5, 7], [5, 8]]));
  // 넘은 뒤 처음 만난 상대 말(포 아님)은 잡고 그 너머는 못 감. 상대 말도 넘을 수 있음
  s = setup([...kings, [5, 1, 0, 'po'], [5, 3, 1, 'jol'], [5, 6, 1, 'cha']]);
  assert.deepEqual(T(s, 5, 1), key([[5, 4], [5, 5], [5, 6]]));
  // 포는 넘을 수 없음(내 포든 상대 포든)
  s = setup([...kings, [5, 1, 0, 'po'], [5, 3, 1, 'po']]);
  assert.deepEqual(T(s, 5, 1), []);
  s = setup([...kings, [5, 1, 0, 'po'], [5, 3, 0, 'po']]);
  assert.deepEqual(T(s, 5, 1), []);
  // 포는 포를 못 잡음
  s = setup([...kings, [5, 1, 0, 'po'], [5, 3, 0, 'jol'], [5, 5, 1, 'po']]);
  assert.deepEqual(T(s, 5, 1), key([[5, 4]]));
  // 궁성 대각선: 모서리 (9,3)에서 가운데 (8,4)의 말을 넘어 (7,5)로. 가운데가 비거나 포면 못 감
  s = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [9, 3, 0, 'po'], [8, 4, 0, 'sa']]);
  assert.ok(T(s, 9, 3).includes('7,5'));
  s = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [9, 3, 0, 'po']]);
  assert.ok(!T(s, 9, 3).includes('7,5'));
  s = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [9, 3, 0, 'po'], [8, 4, 1, 'po']]);
  assert.ok(!T(s, 9, 3).includes('7,5'));
  // 상대 궁성에서 대각선으로 넘어 잡기: (0,3) 포 → (1,4) 사를 넘어 (2,5) 상대 차 잡기
  s = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [0, 3, 0, 'po'], [1, 4, 1, 'sa'], [2, 5, 1, 'cha']]);
  assert.ok(T(s, 0, 3).includes('2,5'));
  // 포 장군: 사이에 말 하나(포 아님)가 있을 때만
  s = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [5, 4, 0, 'po']]);
  assert.equal(inCheck(s.board, s.cho, 1), false);
  s.board[2][4] = { o: 1, p: 'jol' };
  assert.equal(inCheck(s.board, s.cho, 1), true);
  s.board[2][4] = { o: 1, p: 'po' };
  assert.equal(inCheck(s.board, s.cho, 1), false);
});

test('장기: 마는 곧게 한 칸 + 비스듬 한 칸, 곧은 칸이 막히면 못 감', () => {
  const kings = [[9, 4, 0, 'gung'], [0, 4, 1, 'gung']];
  let s = setup([...kings, [5, 4, 0, 'ma']]);
  assert.deepEqual(T(s, 5, 4), key([[3, 3], [3, 5], [7, 3], [7, 5], [4, 2], [6, 2], [4, 6], [6, 6]]));
  s.board[4][4] = { o: 1, p: 'jol' };                 // 위가 막힘 → (3,3)(3,5) 못 감
  assert.deepEqual(T(s, 5, 4), key([[7, 3], [7, 5], [4, 2], [6, 2], [4, 6], [6, 6]]));
  s.board[6][2] = { o: 0, p: 'jol' };                 // 내 말 칸은 못 감, 상대 말 칸은 잡기
  s.board[4][6] = { o: 1, p: 'cha' };
  assert.deepEqual(T(s, 5, 4), key([[7, 3], [7, 5], [4, 2], [4, 6], [6, 6]]));
  // 처음 자리 (9,1): 위 (7,0)(7,2) + 오른쪽 (8,3). (8,1)이 막히면 위 둘이 빠짐
  s = setup([...kings, [9, 1, 0, 'ma']]);
  assert.deepEqual(T(s, 9, 1), key([[7, 0], [7, 2], [8, 3]]));
  s.board[8][1] = { o: 0, p: 'po' };
  assert.deepEqual(T(s, 9, 1), key([[8, 3]]));
  s.board[9][2] = { o: 0, p: 'sang' };
  assert.deepEqual(T(s, 9, 1), []);
});

test('장기: 상은 곧게 한 칸 + 비스듬 두 칸, 지나는 두 점 중 하나라도 막히면 못 감', () => {
  const kings = [[9, 4, 0, 'gung'], [0, 4, 1, 'gung']];
  let s = setup([...kings, [5, 4, 0, 'sang']]);
  assert.deepEqual(T(s, 5, 4), key([[2, 2], [2, 6], [8, 2], [8, 6], [3, 1], [7, 1], [3, 7], [7, 7]]));
  s.board[4][4] = { o: 1, p: 'jol' };                 // 첫 칸 막힘 → (2,2)(2,6) 둘 다 못 감
  assert.deepEqual(T(s, 5, 4), key([[8, 2], [8, 6], [3, 1], [7, 1], [3, 7], [7, 7]]));
  s.board[4][4] = null; s.board[3][3] = { o: 0, p: 'jol' };   // 둘째 칸 막힘 → (2,2)만 못 감
  assert.deepEqual(T(s, 5, 4), key([[2, 6], [8, 2], [8, 6], [3, 1], [7, 1], [3, 7], [7, 7]]));
  s.board[2][6] = { o: 1, p: 'cha' }; s.board[8][2] = { o: 0, p: 'sa' };   // 상대 말은 잡고, 내 말 칸은 못 감
  assert.deepEqual(T(s, 5, 4), key([[2, 6], [8, 6], [3, 1], [7, 1], [3, 7], [7, 7]]));
  // 처음 자리 (9,2): (6,0)(6,4)(7,5). (7,5)로 가는 길은 (9,3)→(8,4)
  s = setup([[9, 5, 0, 'gung'], [0, 4, 1, 'gung'], [9, 2, 0, 'sang']]);
  assert.deepEqual(T(s, 9, 2), key([[6, 0], [6, 4], [7, 5]]));
  s.board[8][4] = { o: 1, p: 'jol' };                 // (9,3)→(8,4)→(7,5) 길의 둘째 점
  assert.deepEqual(T(s, 9, 2), key([[6, 0], [6, 4]]));
  // 마·상 장군도 막힘을 따진다
  s = setup([[9, 4, 0, 'gung'], [1, 4, 1, 'gung'], [4, 2, 0, 'sang']]);
  assert.equal(inCheck(s.board, s.cho, 1), true);     // (4,2)→(3,2)→(2,3)→(1,4)
  s.board[2][3] = { o: 1, p: 'sa' };
  assert.equal(inCheck(s.board, s.cho, 1), false);
  s = setup([[9, 4, 0, 'gung'], [1, 4, 1, 'gung'], [3, 3, 0, 'ma']]);
  assert.equal(inCheck(s.board, s.cho, 1), true);     // (3,3)→(2,3)→(1,4)
  s.board[2][3] = { o: 1, p: 'jol' };
  assert.equal(inCheck(s.board, s.cho, 1), false);
});

test('장기: 졸·병은 앞·옆 한 칸, 상대 궁성 안에선 궁성 대각선 따라 앞 대각선도', () => {
  const kings = [[9, 4, 0, 'gung'], [0, 0, 1, 'gung']];
  let s = setup([...kings, [5, 4, 0, 'jol']]);
  assert.deepEqual(T(s, 5, 4), key([[4, 4], [5, 3], [5, 5]]));        // 뒤(6,4)·대각선 없음
  s = setup([...kings, [2, 3, 0, 'jol']]);                            // 한 궁성 모서리 → 가운데로 대각선
  assert.deepEqual(T(s, 2, 3), key([[1, 3], [2, 2], [2, 4], [1, 4]]));
  s = setup([...kings, [2, 4, 0, 'jol']]);                            // 변 가운데 → 대각선 없음
  assert.deepEqual(T(s, 2, 4), key([[1, 4], [2, 3], [2, 5]]));
  s = setup([...kings, [1, 4, 0, 'jol']]);                            // 가운데 → 앞쪽 모서리 둘
  assert.deepEqual(T(s, 1, 4), key([[0, 4], [1, 3], [1, 5], [0, 3], [0, 5]]));
  s = setup([...kings, [0, 3, 0, 'jol']]);                            // 끝줄: 옆으로만
  assert.deepEqual(T(s, 0, 3), key([[0, 2], [0, 4]]));
  // 한 병은 아래가 앞: 초 궁성 모서리 (7,5)에서 (8,5)·옆·가운데 (8,4)
  s = setup([[9, 3, 0, 'gung'], [0, 4, 1, 'gung'], [7, 5, 1, 'jol']], { turn: 1 });
  assert.deepEqual(T(s, 7, 5), key([[8, 5], [7, 4], [7, 6], [8, 4]]));
  s = setup([[9, 3, 0, 'gung'], [0, 4, 1, 'gung'], [4, 4, 1, 'jol']], { turn: 1 });
  assert.deepEqual(T(s, 4, 4), key([[5, 4], [4, 3], [4, 5]]));
  // 병 장군: 대각선은 궁성 대각선 위에서만
  s = setup([[8, 4, 0, 'gung'], [0, 4, 1, 'gung'], [7, 3, 1, 'jol']]);
  assert.equal(inCheck(s.board, s.cho, 0), true);
  s = setup([[8, 3, 0, 'gung'], [0, 4, 1, 'gung'], [7, 4, 1, 'jol']]);
  assert.equal(inCheck(s.board, s.cho, 0), false);
});

test('장기: 내 궁이 장군이 되는 수는 못 둠(가린 말·궁의 위험한 칸)', () => {
  // 한 사가 차를 가리고 있음 → 사는 옆으로 비킬 수 없음
  let s = setup([[9, 3, 0, 'gung'], [6, 4, 0, 'cha'], [1, 4, 1, 'gung'], [2, 4, 1, 'sa']], { turn: 1 });
  assert.deepEqual(T(s, 2, 4), key([[2, 3], [2, 5]]));
  assert.deepEqual(LT(s, 1, 2, 4), []);
  const r = G.act(s, 1, mv([2, 4], [2, 3]));
  assert.equal(r.ok, false); assert.match(r.error, /장군/);
  // 궁은 차가 지키는 줄로 못 감: 3열 전체가 위험
  s = setup([[9, 5, 0, 'gung'], [6, 3, 0, 'cha'], [1, 4, 1, 'gung']], { turn: 1 });
  assert.deepEqual(LT(s, 1, 1, 4), key([[0, 4], [0, 5], [1, 5], [2, 4], [2, 5]]));
  // 궁끼리 마주 보는 것(빅장)은 막지 않음
  s = setup([[9, 4, 0, 'gung'], [1, 3, 1, 'gung']], { turn: 1 });
  assert.ok(LT(s, 1, 1, 3).includes('1,4'));
});

test('장기: 장군이면 피하거나 막거나 잡는 수만 둘 수 있고, 화면에 장군 표시', () => {
  const s = setup([[9, 3, 0, 'gung'], [5, 4, 0, 'cha'], [0, 4, 1, 'gung'], [2, 0, 1, 'cha'], [7, 8, 1, 'cha']], { turn: 1 });
  assert.equal(inCheck(s.board, s.cho, 1), true);
  const v1 = G.view(s, 1), v0 = G.view(s, 0);
  assert.equal(v1.myCheck, true); assert.equal(v0.oppCheck, true); assert.equal(v0.myCheck, false);
  // 궁 옆으로 피하기 (0,3)(0,5), 차로 (2,4) 막기만. (7,8) 차는 아무 수도 못 둠
  assert.deepEqual(v1.moves.map(m => `${m.from}>${key(m.to).join('|')}`).sort(), ['0,4>0,3|0,5', '2,0>2,4'].sort());
  assert.equal(G.act(s, 1, mv([7, 8], [6, 8])).ok, false);
  assert.match(render(v1, ctx(1)), /장군! 궁을 피하거나 막아야 해요/);
  assert.match(render(v0, ctx(0)), /janggi-check">장군!/);
  assert.match(render(v1, ctx(1)), /janggi-cell check/);
  // 막으면 장군이 풀림
  assert.ok(G.act(s, 1, mv([2, 0], [2, 4])).ok);
  assert.equal(G.view(s, 0).oppCheck, false);
  // 장군을 부른 수는 last.check
  const t = setup([[9, 3, 0, 'gung'], [5, 0, 0, 'cha'], [0, 4, 1, 'gung'], [3, 8, 1, 'jol']]);
  assert.ok(G.act(t, 0, mv([5, 0], [5, 4])).ok);
  assert.equal(t.last.check, true);
  assert.match(render(G.view(t, 1), ctx(1)), /장군!/);
});

test('장기: 외통이면 끝나고 장군을 부른 쪽이 이김, 둘 곳이 없어도 짐', () => {
  // 한 궁 (0,3). 초 차 (1,8)이 1행을 막고, (5,0) 차가 (0,0)으로 가며 장군 → 피할 곳 없음
  const s = setup([[8, 4, 0, 'gung'], [1, 8, 0, 'cha'], [5, 0, 0, 'cha'], [0, 3, 1, 'gung']]);
  assert.equal(G.result(s), null);
  assert.ok(G.act(s, 0, mv([5, 0], [0, 0])).ok);
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: 0, reason: '외통이에요. 궁이 피할 곳이 없어요.' });
  assert.equal(G.act(s, 1, mv([0, 3], [0, 4])).ok, false, '끝난 뒤엔 못 둠');
  const v = G.view(s, 1);
  assert.equal(v.over, true); assert.equal(v.myTurn, false); assert.deepEqual(v.moves, []); assert.equal(v.myCheck, true);
  assert.doesNotMatch(render(v, ctx(1)), /data-send|data-local/);
  // 같은 판에서 한 차가 (0,2)로 막을 수 있으면 외통 아님 — 그 수 하나만 둘 수 있음
  const t = setup([[8, 4, 0, 'gung'], [1, 8, 0, 'cha'], [5, 0, 0, 'cha'], [0, 3, 1, 'gung'], [2, 2, 1, 'cha']]);
  assert.ok(G.act(t, 0, mv([5, 0], [0, 0])).ok);
  assert.equal(t.over, false);
  assert.deepEqual(G.view(t, 1).moves, [{ from: [2, 2], to: [[0, 2]] }]);
  // 장군은 아니지만 둘 수 있는 수가 없으면 그쪽이 짐
  const u = setup([[9, 3, 0, 'gung'], [1, 8, 0, 'cha'], [5, 8, 0, 'cha'], [0, 3, 1, 'gung']]);
  assert.ok(G.act(u, 0, mv([5, 8], [5, 4])).ok);
  assert.equal(inCheck(u.board, u.cho, 1), false);
  assert.deepEqual(G.result(u), { winner: 0, reason: '둘 수 있는 수가 없어서 끝났어요.' });
});

test('장기: 200수가 지나면 남은 말 점수로(한 덤 1.5)', () => {
  // 그대로면 초 72 : 한 73.5 → 한 승
  let s = started(0);
  s.ply = MAX_PLY - 1;
  assert.ok(G.act(s, 0, mv([6, 0], [5, 0])).ok);
  assert.deepEqual(G.result(s), { winner: 1, score: [72, 73.5], unit: '점', reason: s.reason });
  assert.match(s.reason, /점수/);
  // 한이 차 하나를 잃었으면 초 72 : 한 60.5 → 초 승(자리 1이 초)
  s = started(1);
  s.board[0][0] = null;
  s.ply = MAX_PLY - 1;
  assert.equal(points(s, 0), 60.5); assert.equal(points(s, 1), 72);
  assert.ok(G.act(s, 1, mv([6, 0], [5, 0])).ok);
  assert.deepEqual(G.result(s), { winner: 1, score: [60.5, 72], unit: '점', reason: s.reason });
  // 잡은 말 목록
  const t = setup([[9, 4, 0, 'gung'], [0, 4, 1, 'gung'], [5, 0, 0, 'cha'], [2, 0, 1, 'po'], [4, 8, 1, 'jol']]);
  assert.ok(G.act(t, 0, mv([5, 0], [2, 0])).ok);
  assert.deepEqual(t.caps, [['po'], []]);
  assert.deepEqual(G.view(t, 0).myCaps, ['po']); assert.deepEqual(G.view(t, 1).oppCaps, ['po']);
  assert.equal(t.last.cap, 'po');
});

/** 화면 데이터만 보고 고르는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'setup') return { type: 'setup', pick: Math.floor(rng() * SETUPS.length) };
  const m = pick(rng, v.moves);
  return mv(m.from, pick(rng, m.to));
}
/** 공격 판정이 '상대 모든 말의 갈 곳'과 같은지(빈 점과 상대 말 점 전부) */
function attackMatchesBrute(s) {
  for (const by of [0, 1]) {
    const hit = new Set();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (s.board[r][c]?.o === by) for (const t of pseudoTargets(s.board, s.cho, r, c)) hit.add(String(t));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (s.board[r][c]?.o === by) continue;
      assert.equal(attacked(s.board, s.cho, r, c, by), hit.has(`${r},${c}`), `공격 판정 다름: ${by} → ${r},${c}`);
    }
  }
}

test('장기: 무작위로 끝까지 30판(화면 데이터만 보고 두기, 동시 차림 고르기, 새로고침 복원, 공격 판정 대조)', () => {
  const rng = seeded(77);
  const reasons = {};
  for (let game = 0; game < 30; game++) {
    let s = G.create(rng, game % 2);
    let steps = 0;
    while (!G.result(s)) {
      assert.ok(++steps <= MAX_PLY + 2, '끝나지 않음');
      s = JSON.parse(JSON.stringify(s));                           // 방장 새로고침처럼 JSON으로 되살려도 이어서
      const views = [G.view(s, 0), G.view(s, 1)];
      const order = s.stage === 'setup' && rng() < 0.5 ? [1, 0] : [0, 1];   // 차림 고르기는 누가 먼저 내도 됨
      let moved = false;
      for (const seat of order) {
        const a = randomAction(views[seat], rng);
        if (!a) continue;
        const r = G.act(s, seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, '아무도 둘 수 없음');
      if (s.stage === 'play') {
        if (s.last) assert.equal(inCheck(s.board, s.cho, s.last.seat), false, '방금 둔 쪽 궁은 장군이 아니어야 함');
        if (steps % 25 === 0) attackMatchesBrute(s);
      }
      if (steps % 20 === 0 || steps < 3) for (const seat of [0, 1]) assert.equal(typeof render(G.view(s, seat), ctx(seat)), 'string');
    }
    const res = G.result(s);
    assert.ok([0, 1, -1].includes(res.winner));
    reasons[res.reason] = (reasons[res.reason] || 0) + 1;
    for (const seat of [0, 1]) {
      const v = G.view(s, seat);
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      assert.equal(typeof render(v, ctx(seat)), 'string');
    }
  }
  assert.equal(Object.values(reasons).reduce((a, b) => a + b, 0), 30);
});

test('장기 화면: 차림 고르기·말 고르기·뒤집기·엉뚱한 화면 상태, 판은 최상위 요소 하나', () => {
  const s = G.create(seeded(5), 0);
  // 차림 고르기: 고르기 전엔 "이 차림으로"가 꺼져 있고, 고르면 내 쪽에 옅은 마·상 + $setup 보내기
  let h = render(G.view(s, 0), ctx(0));
  assert.equal((h.match(/class="janggi-cell/g) || []).length, 90);
  assert.equal((h.match(/class="janggi-board/g) || []).length, 1);
  assert.equal((h.match(/class="janggi-opt[ "]/g) || []).length, 4);
  assert.match(h, /<button class="primary" disabled>이 차림으로/);
  assert.doesNotMatch(h, /ghost/);
  h = render(G.view(s, 0), ctx(0, { setup: 3 }));
  assert.equal((h.match(/ghost/g) || []).length, 4);
  assert.match(h, /data-send-local='\{&quot;type&quot;:&quot;setup&quot;,&quot;pick&quot;:&quot;\$setup&quot;\}'/);
  assert.match(h, /janggi-opt sel/);
  for (const local of [{ setup: 9 }, { setup: '1' }, { setup: null }, null]) assert.match(render(G.view(s, 0), { ...ctx(0), local }), /disabled>이 차림으로/);
  // 고른 뒤 기다리는 화면
  G.act(s, 0, { type: 'setup', pick: 1 });
  h = render(G.view(s, 0), ctx(0));
  assert.match(h, /상대가 차림을 고르는 중/);
  assert.match(h, /상마상마/);
  assert.equal((h.match(/ghost/g) || []).length, 4);
  assert.doesNotMatch(h, /data-send/);
  G.act(s, 1, { type: 'setup', pick: 0 });
  // 초(자리 0) 화면: 첫 칸 = (0,0) 한 차, 말 고르기 전엔 움직일 말 고리만
  h = render(G.view(s, 0), ctx(0));
  assert.match(h, /^[\s\S]*?class="janggi-cell[^"]*"[^>]*><span class="janggi-pc han md"><b>차<\/b>/);
  assert.equal((h.match(/janggi-cell[^"]*pick/g) || []).length, 13);
  assert.doesNotMatch(h, /\$from/);
  // 말을 고르면 갈 곳 점 + $from 보내기
  h = render(G.view(s, 0), ctx(0, { from: [9, 0] }));               // 차: (8,0)(7,0)
  assert.equal((h.match(/janggi-cell[^"]* can/g) || []).length, 2);
  assert.match(h, /&quot;\$from&quot;/);
  assert.match(h, /janggi-cell pick sel/);
  // 한(자리 1) 화면은 뒤집혀서 첫 칸 = (9,8) 초 차, 궁은 '한', 졸은 '병'
  h = render(G.view(s, 1), ctx(1, { from: [9, 9], setup: 2 }));
  assert.match(h, /^[\s\S]*?class="janggi-cell[^"]*"[^>]*><span class="janggi-pc cho md"><b>차<\/b>/);
  assert.match(h, /janggi-pc han lg"><b>한/); assert.match(h, /janggi-pc han sm"><b>병/); assert.match(h, /janggi-pc cho lg"><b>초/);
  assert.doesNotMatch(h, /data-send|janggi-cell pick/);
  // 한 수 둔 뒤: 마지막 수 표시와 문장
  assert.ok(G.act(s, 0, mv([9, 2], [7, 3])).ok);                   // 상마상마라 (9,2)가 마
  h = render(G.view(s, 1), ctx(1));
  assert.match(h, /janggi-cell[^"]* from/); assert.match(h, /janggi-cell[^"]* to/);
  assert.match(h, /상대가 마를 움직였어요\./);
  assert.match(h, /1 \/ 200수/);
  // 화면 상태가 이상해도 문자열
  for (const local of [null, { from: 'x' }, { from: [1] }, { from: [3, 0] }]) assert.equal(typeof render(G.view(s, 1), { ...ctx(1), local }), 'string');
});
