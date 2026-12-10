// 큰 틱택토: 보낼 판 규칙·끝난 판이면 자유·작은 판 차지·큰 줄 승리·무승부 + 무작위 30판 + 화면
import { test } from 'node:test';
import assert from 'node:assert/strict';
import G, { OPEN, FULL, lineOf, allowedBoards } from '../js/games/ttt9.js';
import render from '../js/ui/board/ttt9.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const place = (b, i) => ({ type: 'place', b, i });
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const count = (h, re) => (h.match(re) || []).length;

/** [판, 칸] 순서대로 번갈아 둔다(first부터). 하나라도 실패하면 테스트 실패 */
function play(moves, first = 0) {
  const s = G.create(seeded(1), first);
  let seat = first;
  for (const [b, i] of moves) {
    const r = G.act(s, seat, place(b, i));
    assert.ok(r.ok, `${b}판 ${i}칸: ${r.error}`);
    if (!s.over) seat = 1 - seat;
  }
  return s;
}

test('큰 틱택토: 시작 — 빈 판, 먼저 두는 자리가 ✕, 첫 수는 아무 데나', () => {
  for (const first of [0, 1]) {
    const s = G.create(seeded(2), first);
    assert.equal(s.turn, first);
    assert.ok(s.cells.every(row => row.length === 9 && row.every(x => x === -1)));
    assert.deepEqual(s.small, Array(9).fill(OPEN));
    const v = G.view(s, first), w = G.view(s, 1 - first);
    assert.equal(v.myTurn, true); assert.equal(w.myTurn, false);
    assert.equal(v.myMark, 'X'); assert.equal(w.myMark, 'O'); assert.equal(v.iFirst, true);
    assert.deepEqual(v.allowed, [0, 1, 2, 3, 4, 5, 6, 7, 8]); assert.equal(v.free, true);
    assert.equal(G.result(s), null);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  }
});

test('큰 틱택토: 내가 둔 칸 자리 = 상대가 둘 작은 판', () => {
  const s = play([[4, 2]]);
  assert.equal(s.cells[4][2], 0);
  const v1 = G.view(s, 1), v0 = G.view(s, 0);
  assert.deepEqual(v1.allowed, [2]); assert.equal(v1.free, false); assert.equal(v1.myTurn, true);
  assert.deepEqual(v0.allowed, [2], '기다리는 쪽도 상대가 둘 판을 봄');
  assert.deepEqual(v0.last, { b: 4, i: 2, mine: true }); assert.deepEqual(v1.last, { b: 4, i: 2, mine: false });
  const r = G.act(s, 1, place(4, 0));
  assert.equal(r.ok, false); assert.match(r.error, /밝게/);
  assert.ok(G.act(s, 1, place(2, 4)).ok);          // 가운데 칸 → 자리 0은 가운데 판
  assert.deepEqual(G.view(s, 0).allowed, [4]);
  assert.ok(G.act(s, 0, place(4, 4)).ok);          // 같은 판으로 보내기도 됨
  assert.deepEqual(G.view(s, 1).allowed, [4]);
});

test('큰 틱택토: 잘못된 행동은 던지지 않고 거절, 상태 그대로', () => {
  const s = play([[0, 0]]);
  const before = JSON.stringify(s);
  assert.equal(G.act(s, 0, place(0, 1)).ok, false, '차례 아님');
  for (const bad of [null, 3, {}, { type: 'move', b: 0, i: 1 }, { type: 'place' }, place(0), place(-1, 0), place(0, 9), place(9, 0),
    place(0.5, 1), place('0', 1), place(0, [1]), place(null, 1)]) {
    assert.equal(G.act(s, 1, bad).ok, false, JSON.stringify(bad));
  }
  assert.equal(G.act(s, 1, place(0, 0)).error, '이미 둔 칸이에요.');
  assert.equal(JSON.stringify(s), before);
});

test('큰 틱택토: 작은 판에서 셋을 이으면 차지, 끝난 판에는 못 두고 그리로 보내지면 아무 판에나', () => {
  const s = G.create(seeded(3), 0);
  s.cells[0] = [0, 0, -1, 1, 1, -1, -1, -1, -1];
  s.next = 0;
  assert.ok(G.act(s, 0, place(0, 2)).ok);
  assert.equal(s.small[0], 0);
  assert.deepEqual(lineOf(s.cells[0], 0), [0, 1, 2]);
  assert.equal(s.over, false);
  let v = G.view(s, 1);
  assert.deepEqual(v.allowed, [2]); assert.equal(v.boards[0], 'opp'); assert.equal(G.view(s, 0).boards[0], 'me');
  assert.deepEqual(v.counts, { me: 0, opp: 1 });
  assert.ok(G.act(s, 1, place(2, 0)).ok);          // 0번 판으로 보냄 → 이미 끝남 → 자유
  v = G.view(s, 0);
  assert.equal(v.free, true);
  assert.deepEqual(v.allowed, [1, 2, 3, 4, 5, 6, 7, 8]);
  const r = G.act(s, 0, place(0, 5));               // 빈 칸이 있어도 끝난 판엔 못 둠
  assert.equal(r.ok, false); assert.equal(r.error, '이미 끝난 작은 판이에요.');
  assert.ok(G.act(s, 0, place(7, 7)).ok);
});

test('큰 틱택토: 꽉 찼는데 아무도 못 이은 작은 판은 아무 것도 아님(보내지면 자유)', () => {
  const s = G.create(seeded(4), 0);
  s.cells[3] = [0, 1, 0, 0, 1, 1, 1, 0, -1];
  s.next = 3;
  assert.ok(G.act(s, 0, place(3, 8)).ok);
  assert.equal(s.small[3], FULL);
  assert.equal(G.view(s, 1).boards[3], 'full');
  assert.deepEqual(G.view(s, 1).allowed, [8]);
  assert.ok(G.act(s, 1, place(8, 3)).ok);          // 3번 판으로 보냄 → 꽉 참 → 자유
  assert.equal(G.view(s, 0).free, true);
  assert.ok(!G.view(s, 0).allowed.includes(3));
  assert.deepEqual(G.view(s, 0).counts, { me: 0, opp: 0 });
});

test('큰 틱택토: 차지한 판 셋을 한 줄로 이으면 승리', () => {
  const s = G.create(seeded(5), 1);                // 자리 1이 ✕로 먼저
  s.cells[0] = [1, 1, 1, -1, -1, -1, -1, -1, -1]; s.small[0] = 1;
  s.cells[4] = [1, -1, -1, -1, 1, -1, -1, -1, 1]; s.small[4] = 1;
  s.cells[8] = [-1, -1, -1, -1, -1, -1, 1, 1, -1];
  s.next = 8;
  assert.ok(G.act(s, 1, place(8, 8)).ok);
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: 1, reason: '차지한 판 셋을 한 줄로 이었어요.' });
  const v = G.view(s, 0);
  assert.deepEqual(v.line, [0, 4, 8]); assert.equal(v.over, true); assert.equal(v.myTurn, false); assert.deepEqual(v.allowed, []);
  assert.equal(G.act(s, 0, place(1, 0)).ok, false, '끝난 뒤엔 못 둠');
  // 실제 수순으로도: 자리 0이 가운데 세로 줄(1·4·7번 판)을 차지
  const t = play([[1, 3], [3, 1], [1, 4], [4, 1], [1, 5],    // 1번 판 가운데 가로 → 자리 0 차지
    [5, 4], [4, 3], [3, 4], [4, 4], [4, 6], [6, 0], [0, 4], [4, 5],   // 4번 판 → 자리 0 차지
    [5, 7], [7, 3], [3, 7],                                        // 자리 1이 3번 판(1·4·7 세로) 차지
    [7, 4],                                                        // 4번 판으로 보냄 → 끝난 판 → 자리 1 자유
    [2, 7], [7, 5]]);                                              // 7번 판 → 자리 0 차지 → 가운데 세로 줄 승리
  assert.equal(t.small[3], 1);
  assert.equal(t.over, true); assert.equal(G.result(t).winner, 0);
  assert.deepEqual(t.line, [1, 4, 7]);
});

test('큰 틱택토: 둘 곳이 없으면 무승부(차지한 판 수가 많아도)', () => {
  const s = G.create(seeded(6), 0);
  s.small = [0, 0, 1, 1, 1, 0, 0, OPEN, 0];          // 자리 0이 5판, 자리 1이 3판, 큰 줄 없음
  s.cells[7] = [0, 1, 0, 0, 1, 1, 1, 0, -1];
  s.next = 7;
  assert.ok(G.act(s, 0, place(7, 8)).ok);
  assert.equal(s.small[7], FULL);
  assert.deepEqual(G.result(s), { winner: -1, reason: '더 둘 곳이 없어 비겼어요.' });
  assert.deepEqual(G.view(s, 0).counts, { me: 5, opp: 3 });
  assert.deepEqual(allowedBoards(s), []);
});

test('큰 틱택토: view — 공개 정보만, 내/상대 기준, 상태 복사본', () => {
  const s = play([[4, 2], [2, 6]], 1);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.cells[4][2], 'opp'); assert.equal(v1.cells[4][2], 'me');
  assert.equal(v0.cells[2][6], 'me'); assert.equal(v0.cells[0][0], null);
  assert.deepEqual(Object.keys(v0).sort(), ['allowed', 'boards', 'cells', 'counts', 'free', 'iFirst', 'last', 'line', 'myMark', 'myTurn', 'oppMark', 'over', 'ply', 'reason', 'winner'].sort());
  assert.equal(v0.ply, 2); assert.equal(v0.winner, null);
  v0.cells[0][0] = 'me'; v0.allowed.push(9);
  assert.equal(s.cells[0][0], -1);
  assert.deepEqual(G.view(s, 0).allowed, [6]);
});

test('큰 틱택토: 무작위로 끝까지 30판(화면 데이터만 보고 두기, 새로고침 복원)', () => {
  const rng = seeded(31);
  const ends = { 0: 0, 1: 0, '-1': 0 };
  for (let game = 0; game < 30; game++) {
    let s = G.create(rng, game % 2);
    let steps = 0;
    while (!G.result(s)) {
      assert.ok(++steps <= 81, '끝나지 않음');
      s = JSON.parse(JSON.stringify(s));
      let moved = false;
      for (const seat of [0, 1]) {
        const v = G.view(s, seat);
        if (!v.myTurn) continue;
        const b = pick(rng, v.allowed);
        const empty = v.cells[b].flatMap((x, i) => (x ? [] : [i]));
        assert.ok(empty.length > 0, '둘 수 있다는 판에 빈 칸이 없음');
        const r = G.act(s, seat, place(b, pick(rng, empty)));
        assert.ok(r.ok, r.error);
        moved = true; break;
      }
      assert.ok(moved, '아무도 둘 수 없음');
      if (steps % 10 === 0) for (const seat of [0, 1]) assert.equal(typeof render(G.view(s, seat), ctx(seat)), 'string');
    }
    const res = G.result(s);
    ends[res.winner]++;
    if (res.winner !== -1) assert.deepEqual(lineOf(s.small, res.winner), s.line);
    else assert.ok(s.small.every(x => x !== OPEN));
    for (const seat of [0, 1]) {
      const v = G.view(s, seat);
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      assert.doesNotMatch(render(v, ctx(seat)), /data-send/);
    }
  }
  assert.equal(ends[0] + ends[1] + ends[-1], 30);
  assert.ok(ends[0] > 0 && ends[1] > 0, `양쪽 다 이겨 봐야 함 ${JSON.stringify(ends)}`);
});

test('큰 틱택토 화면: 둘 수 있는 판만 밝게·칸에 점, 마지막 수, 차지한 판 큰 표시, 판은 최상위 요소 하나', () => {
  let s = G.create(seeded(7), 0);
  let h = render(G.view(s, 0), ctx(0));
  assert.equal(count(h, /class="ttt9-board/g), 1);
  assert.equal(count(h, /class="ttt9-small /g), 9);
  assert.equal(count(h, /ttt9-cell can/g), 81);
  assert.equal(count(h, /ttt9-small open on/g), 9);
  assert.match(h, /아직 안 끝난 작은 판 어디든/);
  s = play([[4, 2]]);
  h = render(G.view(s, 1), ctx(1));
  assert.equal(count(h, /ttt9-small open on/g), 1); assert.equal(count(h, /ttt9-small open off/g), 8);
  assert.equal(count(h, /ttt9-cell can/g), 9);
  assert.match(h, /data-send='\{&quot;type&quot;:&quot;place&quot;,&quot;b&quot;:2,&quot;i&quot;:0\}'/);
  assert.equal(count(h, /ttt9-cell last/g), 1);
  assert.match(h, /밝은 판\(오른쪽 위\)에 두세요/);
  assert.match(h, /상대가 가운데 판의 오른쪽 위 칸에 뒀어요/);
  h = render(G.view(s, 0), ctx(0));                 // 기다리는 쪽: 누를 칸 없음, 그래도 상대가 둘 판은 밝게
  assert.doesNotMatch(h, /data-send|ttt9-cell can/);
  assert.equal(count(h, /ttt9-small open on/g), 1);
  // 차지한 판·끝난 판
  const t = G.create(seeded(8), 0);
  t.cells[0] = [1, 1, 1, -1, -1, -1, -1, -1, -1]; t.small[0] = 1;
  t.cells[4] = [1, -1, -1, -1, 1, -1, -1, -1, 1]; t.small[4] = 1;
  t.cells[8] = [-1, -1, -1, -1, -1, -1, 1, 1, -1]; t.turn = 1; t.next = 8;
  assert.ok(G.act(t, 1, place(8, 8)).ok);
  h = render(G.view(t, 0), ctx(0));
  assert.equal(count(h, /ttt9-cover/g), 3);
  assert.equal(count(h, /ttt9-mark o opp big/g), 3, '먼저 둔 자리 0이 ✕, 상대는 ○');
  assert.equal(count(h, / win"/g), 3);
  assert.doesNotMatch(h, /data-send| on"| off"/);
  assert.match(h, /차지한 판 셋을 한 줄로/);
  // 이상한 화면 상태
  for (const local of [null, { b: 99 }, { sel: 'x' }]) assert.equal(typeof render(G.view(s, 1), { ...ctx(1), local }), 'string');
});
