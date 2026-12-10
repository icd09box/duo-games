// 사목 규칙·화면 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import four, { landRow, openCols, winCells, COLS, ROWS } from '../js/games/four.js';
import render from '../js/ui/board/four.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const drop = col => ({ type: 'drop', col });
const ctx = (me = 0) => ({ me, meName: '나', oppName: '상대', local: {} });

/** 열 순서대로 번갈아 둔다(first부터). 하나라도 실패하면 테스트 실패 */
function play(cols, first = 0) {
  const s = four.create(seeded(1), first);
  let seat = first;
  for (const col of cols) {
    const r = four.act(s, seat, drop(col));
    assert.ok(r.ok, `열 ${col}: ${r.error}`);
    if (!s.over) seat = 1 - seat;
  }
  return s;
}
// 넷이 하나도 없이 42칸을 다 채우는 순서(자리0부터)
const DRAW = [0, 2, 0, 0, 0, 0, 1, 0, 3, 1, 1, 1, 1, 1, 3, 2, 2, 3, 2, 2, 6, 5, 5, 2, 5, 5, 5, 4, 5, 4, 4, 6, 4, 6, 6, 3, 6, 3, 3, 4, 6, 4];

test('사목: 시작 판 — 빈 7×6, 먼저 두는 자리, JSON 저장 가능', () => {
  for (const first of [0, 1]) {
    const s = four.create(seeded(3), first);
    assert.equal(s.grid.length, ROWS); assert.equal(s.grid[0].length, COLS);
    assert.ok(s.grid.flat().every(x => x === -1));
    assert.equal(s.turn, first);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    const v = four.view(s, first);
    assert.equal(v.myTurn, true); assert.equal(v.iFirst, true); assert.deepEqual(v.open, [0, 1, 2, 3, 4, 5, 6]);
    assert.equal(four.view(s, 1 - first).myTurn, false);
  }
});

test('사목: 잘못된 수는 막힌다(차례·형식·범위·꽉 찬 열), 실패하면 상태 그대로', () => {
  const s = play([3, 3, 3, 3, 3, 3]);            // 3열 꽉 참, 자리0 차례
  assert.equal(s.turn, 0);
  const before = JSON.stringify(s);
  assert.equal(four.act(s, 1, drop(0)).ok, false, '차례 아님');
  for (const bad of [null, {}, { type: 'place', col: 0 }, drop(-1), drop(7), drop(1.5), drop('2'), drop(null), drop([2]), { type: 'drop' }, drop(3)]) {
    assert.equal(four.act(s, 0, bad).ok, false, JSON.stringify(bad));
  }
  assert.equal(JSON.stringify(s), before);
  assert.equal(four.act(s, 0, drop(3)).error, '꽉 찬 열이에요. 다른 열을 골라 주세요.');
  assert.ok(!four.view(s, 0).open.includes(3));
});

test('사목: 돌은 그 열의 가장 아래 빈 칸으로 떨어진다', () => {
  const s = play([2, 2, 5]);
  assert.equal(s.grid[5][2], 0); assert.equal(s.grid[4][2], 1); assert.equal(s.grid[5][5], 0);
  assert.equal(landRow(s.grid, 2), 3); assert.equal(landRow(s.grid, 0), 5);
  assert.deepEqual(four.view(s, 1).last, { r: 5, c: 5, mine: false });
  assert.deepEqual(four.view(s, 0).last, { r: 5, c: 5, mine: true });
});

test('사목: 가로·세로·대각선 넷이면 이긴다', () => {
  // 가로: 자리0이 0·1·2·3열 바닥
  let s = play([0, 0, 1, 1, 2, 2, 3]);
  assert.equal(s.over, true);
  assert.deepEqual(four.result(s), { winner: 0, reason: '넷을 이었어요' });
  assert.deepEqual(s.win, [[5, 0], [5, 1], [5, 2], [5, 3]]);
  assert.equal(four.act(s, 1, drop(4)).ok, false, '끝난 게임');
  // 세로: 자리1이 먼저, 6열에 넷
  s = play([6, 0, 6, 0, 6, 0, 6], 1);
  assert.equal(four.result(s).winner, 1);
  assert.deepEqual(s.win, [[2, 6], [3, 6], [4, 6], [5, 6]]);
  // 대각선 ↗: 자리0 (5,0)(4,1)(3,2)(2,3)
  s = play([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
  assert.equal(four.result(s).winner, 0);
  assert.deepEqual(s.win, [[2, 3], [3, 2], [4, 1], [5, 0]]);
  // 대각선 ↘: 자리0 (2,0)(3,1)(4,2)(5,3)
  s = play([3, 2, 2, 1, 1, 0, 1, 0, 0, 6, 0]);
  assert.equal(four.result(s).winner, 0);
  assert.deepEqual(s.win, [[2, 0], [3, 1], [4, 2], [5, 3]]);
  // 다섯 줄은 다섯 칸 모두 강조
  s = play([0, 0, 1, 1, 3, 3, 4, 4, 2]);
  assert.equal(s.win.length, 5);
  // 같은 돌로 두 줄이 한꺼번에 생기면 둘 다: (5,3)에 떨어져 가로 넷 + 대각선 ↗ 넷
  const t = four.create(seeded(1), 0);
  for (const [r, c] of [[5, 0], [5, 1], [5, 2], [4, 4], [3, 5], [2, 6]]) t.grid[r][c] = 0;
  for (const [r, c] of [[5, 4], [5, 5], [4, 5], [5, 6], [4, 6], [3, 6]]) t.grid[r][c] = 1;
  assert.ok(four.act(t, 0, drop(3)).ok);
  assert.equal(four.result(t).winner, 0);
  assert.deepEqual(t.win, [[2, 6], [3, 5], [4, 4], [5, 0], [5, 1], [5, 2], [5, 3]]);
  assert.deepEqual(winCells(t.grid, 5, 3), t.win);
  assert.deepEqual(winCells(t.grid, 0, 0), [], '빈 칸');
});

test('사목: 넷 없이 42칸이 다 차면 무승부', () => {
  const s = play(DRAW);
  assert.equal(s.over, true);
  assert.deepEqual(openCols(s.grid), []);
  assert.deepEqual(four.result(s), { winner: -1, reason: '판이 다 찼어요' });
  assert.equal(s.win, null);
  const v = four.view(s, 1);
  assert.equal(v.over, true); assert.equal(v.iWon, false); assert.equal(v.win, null); assert.deepEqual(v.open, []);
  assert.equal(v.myStones, 21); assert.equal(v.oppStones, 21);
  assert.match(render(v, ctx(1)), /판이 다 찼어요/);
  // 한 수 전까지는 안 끝남
  const t = play(DRAW.slice(0, -1));
  assert.equal(four.result(t), null);
});

test('사목: view — 공개 정보만, 상태 복사본, 두 자리 판이 같다', () => {
  const s = play([3, 4, 3]);
  const v0 = four.view(s, 0), v1 = four.view(s, 1);
  assert.deepEqual(v0.grid, v1.grid);
  assert.equal(v1.myTurn, true); assert.equal(v0.myTurn, false);
  assert.equal(v0.myStones, 2); assert.equal(v1.myStones, 1);
  assert.equal(v0.iFirst, true); assert.equal(v1.iFirst, false);
  assert.deepEqual(Object.keys(v0).sort(), ['cols', 'grid', 'iFirst', 'iWon', 'last', 'myStones', 'myTurn', 'need', 'open', 'oppStones', 'over', 'rows', 'win'].sort());
  v0.grid[0][0] = 9;
  assert.equal(s.grid[0][0], -1);
});

test('사목: 무작위로 끝까지 30판(화면 데이터만 보고 두기, 예외·멈춤 없음)', () => {
  const rng = seeded(42);
  const ends = { 0: 0, 1: 0, '-1': 0 };
  for (let game = 0; game < 30; game++) {
    const s = four.create(rng, game % 2);
    let steps = 0;
    while (!four.result(s)) {
      assert.ok(++steps <= COLS * ROWS, '끝나지 않음');
      let moved = false;
      for (const seat of [0, 1]) {
        const v = JSON.parse(JSON.stringify(four.view(s, seat)));
        if (!v.myTurn) continue;
        const a = drop(pick(rng, v.open));
        const r = four.act(s, seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없음: ${JSON.stringify(s)}`);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
      if (steps % 9 === 0) for (const seat of [0, 1]) assert.equal(typeof render(four.view(s, seat), ctx(seat)), 'string');
    }
    const res = four.result(s);
    ends[res.winner]++;
    if (res.winner !== -1) assert.ok(s.win.length >= 4);
    for (const seat of [0, 1]) {
      const v = four.view(s, seat);
      assert.equal(v.myTurn, false); assert.equal(v.over, true);
      assert.equal(typeof render(v, ctx(seat)), 'string');
    }
  }
  assert.equal(ends[0] + ends[1] + ends[-1], 30);
});

test('사목 화면: 넣을 열 버튼·멈출 칸·마지막 돌·이긴 넷, 판은 최상위 요소 하나', () => {
  const s = play([3, 3, 3, 3, 3, 3, 2]);          // 3열 꽉 참, 자리1 차례
  let h = render(four.view(s, 1), ctx(1));
  assert.equal((h.match(/four-col can/g) || []).length, 6, '꽉 찬 3열은 빠짐');
  assert.equal((h.match(/▼/g) || []).length, 6 + 1, '열 6개 + 안내 문구');
  assert.match(h, /data-send='\{&quot;type&quot;:&quot;drop&quot;,&quot;col&quot;:0\}'/);
  assert.doesNotMatch(h, /&quot;col&quot;:3\}/);
  assert.equal((h.match(/four-cell land/g) || []).length, 6);
  assert.equal((h.match(/four-stone [a-z]+ last/g) || []).length, 1);
  assert.match(h, /상대가 3번째 열에 넣었어요/);
  assert.equal((h.match(/class="four-board"/g) || []).length, 1);
  // 상대 차례 화면: 누를 열 없음
  h = render(four.view(s, 0), ctx(0));
  assert.doesNotMatch(h, /four-col can|data-send|four-cell land/);
  // 이긴 판: 넷 강조, 나머지 돌 흐리게
  const w = play([0, 0, 1, 1, 2, 2, 3]);
  h = render(four.view(w, 0), ctx(0));
  assert.equal((h.match(/ win"/g) || []).length, 4);
  assert.equal((h.match(/ dim"/g) || []).length, 3);
  assert.match(h, /내 돌 4개를 이었어요/);
  assert.match(render(four.view(w, 1), ctx(1)), /상대가 돌 4개를 이었어요/);
  assert.doesNotMatch(h, /data-send/);
  // 이상한 화면 상태가 와도 문제없음
  for (const local of [null, { sel: 'x' }, { col: 99 }]) assert.equal(typeof render(four.view(s, 1), { ...ctx(1), local }), 'string');
});
