// 선 긋기 규칙·화면 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import link, { nextCells, cleanPath, canDraw } from '../js/games/link.js';
import render from '../js/ui/board/link.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const draw = cells => ({ type: 'draw', cells });
const count = (grid, x) => grid.flat().filter(y => y === x).length;

/** 바위 없는 판 */
function blank(first = 0) {
  const s = link.create(seeded(1), first);
  s.grid = s.grid.map(row => row.map(() => 0));
  return s;
}
/** 전부 바위로 채우고 open 칸만 비운 판 */
function walled(open, first = 0) {
  const s = link.create(seeded(1), first);
  s.grid = s.grid.map(row => row.map(() => 1));
  for (const [r, c] of open) s.grid[r][c] = 0;
  return s;
}

/** 화면 데이터만 보고 둘 수 있는 행동 하나(무작위) — 화면과 같은 도우미 사용 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  const path = [], want = v.minLen + Math.floor(rng() * (v.maxLen - v.minLen + 1));
  while (path.length < want) {
    const next = nextCells(v, path);
    if (!next.length) break;
    path.push(pick(rng, next));
  }
  return path.length >= v.minLen ? draw(path) : null;
}

test('선 긋기: 시작 판 — 바위 5개, 같은 rng면 같은 판, JSON 저장 가능', () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = link.create(seeded(seed), seed % 2);
    assert.equal(count(s.grid, 1), 5); assert.equal(count(s.grid, 0), 44);
    assert.equal(s.turn, seed % 2);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    assert.deepEqual(link.create(seeded(seed), 0).grid, s.grid);
  }
});

test('선 긋기: 잘못된 선은 막힌다(차례·길이·이어짐·빈 칸·중복·형식)', () => {
  const s = blank(0);
  s.grid[0][3] = 1;
  const before = JSON.stringify(s);
  assert.equal(link.act(s, 1, draw([[1, 0], [1, 1], [1, 2], [1, 3]])).ok, false, '차례 아님');
  for (const bad of [
    null, {}, { type: 'extend' }, draw('abcd'), draw([[1, 0], [1, 1], [1, 2]]),                  // 3칸
    draw([[1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6]]),                                // 7칸
    draw([[0, 0], [0, 1], [0, 2], [0, 3]]),                                                         // 바위
    draw([[1, 0], [1, 1], [1, 2], [1, 4]]),                                                         // 끊김
    draw([[1, 0], [2, 1], [3, 2], [4, 3]]),                                                         // 대각선
    draw([[1, 0], [1, 1], [1, 0], [1, 1]]),                                                         // 같은 칸
    draw([[1, 0], [1, 1], [1, 2], [1, 7]]), draw([[1, 0], [1, 1], [1, 2], [1, -1]]),
    draw([[1, 0], [1, 1], [1, 2], null]), draw([[1, 0], [1, 1], [1, 2], [1]]), draw([[1, 0], [1, 1], [1, 2], [1, 2.5]]),
    draw([[1, 0], [1, 1], [1, 2], ['1', '3']]),
  ]) assert.equal(link.act(s, 0, bad).ok, false, JSON.stringify(bad));
  assert.equal(JSON.stringify(s), before, '실패한 행동은 상태를 안 바꿈');
  // 꺾인 6칸 선은 됨, 이미 그은 칸은 다시 못 씀
  assert.ok(link.act(s, 0, draw([[1, 0], [1, 1], [2, 1], [3, 1], [3, 2], [3, 3]])).ok);
  assert.equal(s.grid[2][1], 2); assert.equal(s.turn, 1);
  assert.equal(link.act(s, 1, draw([[2, 0], [2, 1], [2, 2], [2, 3]])).ok, false);
  assert.ok(link.act(s, 1, draw([[4, 0], [4, 1], [4, 2], [4, 3]])).ok);
  assert.equal(s.grid[4][0], 3);
});

test('선 긋기: 4칸짜리 선을 그을 곳 판정(십자·T자는 4칸 선이 안 됨)', () => {
  const g = open => walled(open).grid;
  assert.equal(canDraw(g([[2, 2], [1, 2], [3, 2], [2, 1], [2, 3]])), false, '십자 5칸');
  assert.equal(canDraw(g([[2, 2], [1, 2], [3, 2], [2, 1]])), false, 'T자 4칸');
  assert.equal(canDraw(g([[0, 0], [0, 1], [1, 1], [2, 1]])), true, 'ㄱ자 4칸');
  assert.equal(canDraw(g([[0, 0], [0, 1], [0, 2], [5, 5], [5, 6], [6, 6]])), false, '3칸 둘');
});

test('선 긋기: 다음 사람이 그을 곳이 없으면 방금 그은 사람이 이긴다', () => {
  const s = walled([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [2, 0], [2, 1], [2, 2], [2, 3]], 1);
  assert.ok(link.act(s, 1, draw([[2, 0], [2, 1], [2, 2], [2, 3]])).ok);
  assert.equal(link.result(s), null, '아직 0줄에 그을 곳이 있음');
  assert.ok(link.act(s, 0, draw([[0, 1], [0, 2], [0, 3], [0, 4]])).ok);
  assert.equal(s.over, true);
  const res = link.result(s);
  assert.equal(res.winner, 0); assert.equal(res.reason, '더 그을 곳이 없어요');
  assert.equal(link.view(s, 1).iWon, false); assert.equal(link.view(s, 0).iWon, true);
  assert.equal(link.act(s, 1, draw([[0, 0], [0, 1], [0, 2], [0, 3]])).ok, false, '끝난 게임');
});

test('선 긋기: view — 판·선·개수·마지막 상대 선', () => {
  const s = blank(0);
  assert.ok(link.act(s, 0, draw([[0, 0], [0, 1], [0, 2], [0, 3]])).ok);
  const v1 = link.view(s, 1), v0 = link.view(s, 0);
  assert.equal(v1.myTurn, true); assert.equal(v0.myTurn, false); assert.equal(v1.over, false);
  assert.deepEqual(v1.lastOpp, [[0, 0], [0, 1], [0, 2], [0, 3]]); assert.equal(v0.lastOpp, null);
  assert.equal(v1.myLines, 0); assert.equal(v1.oppLines, 1); assert.equal(v0.myLines, 1);
  assert.deepEqual(v1.lines, [{ seat: 0, cells: [[0, 0], [0, 1], [0, 2], [0, 3]] }]);
  assert.equal(v1.grid[0][2], 2);
  v1.grid[6][6] = 9; v1.lines[0].cells.push([1, 3]);
  assert.equal(s.grid[6][6], 0); assert.equal(s.lines[0].cells.length, 4);
});

test('선 긋기: 무작위로 끝까지 30판(화면 데이터만 보고 두기, 예외·멈춤 없음)', () => {
  const rng = seeded(99);
  const wins = [0, 0];
  for (let game = 0; game < 30; game++) {
    const s = link.create(rng, game % 2);
    let steps = 0;
    while (!link.result(s)) {
      assert.ok(++steps < 100, '끝나지 않음');
      let moved = false;
      for (const seat of [0, 1]) {
        const v = JSON.parse(JSON.stringify(link.view(s, seat)));
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = link.act(s, seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없음: ${JSON.stringify(s)}`);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    }
    wins[link.result(s).winner]++;
    for (const seat of [0, 1]) assert.equal(typeof render(link.view(s, seat), { me: seat, meName: '나', oppName: '상대', local: {} }), 'string');
  }
  assert.equal(wins[0] + wins[1], 30);
});

test('선 긋기 화면: 시작 칸·다음 칸·긋기 버튼, 낡거나 이상한 화면 상태는 무시', () => {
  const s = blank(0);
  s.grid[3][3] = 1;
  const c = (local, me = 0) => ({ me, meName: '나', oppName: '상대', local });
  const v = link.view(s, 0);
  let h = render(v, c({}));
  assert.equal((h.match(/link-start/g) || []).length, 48);
  assert.match(h, /disabled>긋기</);
  h = render(v, c({ lp: [[0, 0], [0, 1]] }));
  assert.equal((h.match(/link-can/g) || []).length, 2, '(0,2)·(1,1)');
  assert.match(h, /disabled>긋기\(2칸\)/);
  h = render(v, c({ lp: [[0, 0], [0, 1], [0, 2], [0, 3]] }));
  assert.match(h, /data-send='\{&quot;type&quot;:&quot;draw&quot;,&quot;cells&quot;:\[\[0,0\],\[0,1\],\[0,2\],\[0,3\]\]\}'>긋기\(4칸\)/);
  // 막다른 곳: 4칸을 못 채우는 칸은 후보에서 빠진다
  const t = walled([[0, 0], [0, 1], [0, 2], [1, 1], [2, 1], [3, 1]]);
  const tv = link.view(t, 0);
  assert.deepEqual(nextCells(tv, [[1, 1], [0, 1]]), [], '(0,0)·(0,2) 어느 쪽도 3칸에서 막힘');
  assert.deepEqual(nextCells(tv, [[0, 1], [1, 1]]), [[2, 1]]);
  for (const junk of [null, 'x', 5, {}, [[3, 3]], [[0, 0], [0, 2]], [[0, 0], [0, 0]], [[0, 0], null], new Array(7).fill([0, 0])]) {
    assert.deepEqual(cleanPath(v, junk), [], JSON.stringify(junk));
    const out = render(v, c({ lp: junk }));
    assert.equal(typeof out, 'string'); assert.doesNotMatch(out, /link-pick/);
  }
  // 상대 차례 화면: 누를 칸 없음 / 내가 고르던 칸을 상대가 먹으면 무시
  assert.doesNotMatch(render(link.view(s, 1), c({ lp: [[0, 0]] }, 1)), /link-can|link-start|link-pick|긋기/);
  link.act(s, 0, draw([[0, 0], [0, 1], [0, 2], [0, 3]]));
  const out = render(link.view(s, 1), c({ lp: [[0, 0], [0, 1]] }, 1));
  assert.doesNotMatch(out, /link-pick/); assert.match(out, /link-recent/); assert.match(out, /link-opp/);
});
