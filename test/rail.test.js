// 레일 잇기 규칙·화면 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import rail, { startChoices, nextChoices, cleanPick, pickOutcome, STATION, MIN_LOOP } from '../js/games/rail.js';
import render from '../js/ui/board/rail.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ext = (end, cells) => ({ type: 'extend', end, cells });
const count = (grid, x) => grid.flat().filter(y => y === x).length;

/** 바위 없는 판 */
function blank(first = 0) {
  const s = rail.create(seeded(1), first);
  s.grid = s.grid.map(row => row.map(x => (x === 1 ? 0 : x)));
  return s;
}
/** 전부 바위로 채우고 open 칸만 비운 판(역은 그대로) */
function walled(open, first = 0) {
  const s = rail.create(seeded(1), first);
  s.grid = s.grid.map(row => row.map(x => (x === 2 ? 2 : 1)));
  for (const [r, c] of open) s.grid[r][c] = 0;
  return s;
}

/** 화면 데이터만 보고 둘 수 있는 행동 하나(무작위) — 화면과 같은 도우미 사용 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  const starts = startChoices(v);
  if (!starts.length) return null;
  const s = pick(rng, starts), cells = [s.cell], k = 1 + Math.floor(rng() * v.maxStep);
  while (cells.length < k) {
    const next = nextChoices(v, s.end, cells);
    if (!next.length) break;
    cells.push(pick(rng, next));
  }
  return ext(s.end, cells);
}

test('레일 잇기: 시작 판 — 역 3칸, 바위 4개(역·역 이웃 제외), 같은 rng면 같은 판, JSON 저장 가능', () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = rail.create(seeded(seed), seed % 2);
    assert.equal(count(s.grid, 1), 4);
    assert.equal(count(s.grid, 2), 3);
    assert.deepEqual(s.path, STATION);
    assert.equal(s.turn, seed % 2);
    for (const [r, c] of STATION) for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) assert.notEqual(s.grid[r + dr][c + dc], 1);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    assert.deepEqual(rail.create(seeded(seed), 0).grid, rail.create(seeded(seed), 0).grid);
  }
});

test('레일 잇기: 잘못된 행동은 막힌다(차례·형식·범위·이어짐·빈 칸·3칸 상한)', () => {
  const s = blank(0);
  const before = JSON.stringify(s);
  assert.equal(rail.act(s, 1, ext(0, [[3, 1]])).ok, false, '차례 아님');
  for (const bad of [
    null, {}, { type: 'draw' }, ext(2, [[3, 1]]), ext('0', [[3, 1]]), ext(0, []), ext(0, 'abc'), ext(0, [[3, 1], [3, 0], [2, 0], [1, 0]]),
    ext(0, [null]), ext(0, [[3]]), ext(0, [[3, 1.5]]), ext(0, [[3, -1]]), ext(0, [[7, 0]]), ext(0, [['3', '1']]),
    ext(0, [[2, 1]]),            // 끝에 안 붙음(대각선)
    ext(0, [[3, 3]]),            // 레일 칸
    ext(0, [[3, 1], [3, 1]]),    // 같은 칸 두 번
    ext(0, [[3, 1], [1, 1]]),    // 끊김
    ext(1, [[3, 1]]),            // 다른 끝에 붙은 칸
  ]) assert.equal(rail.act(s, 0, bad).ok, false, JSON.stringify(bad));
  assert.equal(JSON.stringify(s), before, '실패한 행동은 상태를 안 바꿈');
  const r = walled([[3, 1], [2, 1], [2, 0]]);
  r.grid[2][1] = 1;
  assert.equal(rail.act(r, 0, ext(0, [[3, 1], [2, 1]])).ok, false, '바위');
  assert.ok(rail.act(blank(0), 0, ext(0, [[3, 1], [2, 1], [2, 0]])).ok, '꺾어도 됨');
});

test(`레일 잇기: 첫 수에 바로 닫기는 막힘(${MIN_LOOP}칸 미만), 닫는 칸은 마지막이어야, 닫으면 즉시 승리`, () => {
  const s0 = blank(0);
  const r0 = rail.act(s0, 0, ext(0, [[2, 2], [2, 3], [2, 4]]));
  assert.equal(r0.ok, false); assert.match(r0.error, new RegExp(`${MIN_LOOP}칸`));

  const s = blank(0);
  assert.ok(rail.act(s, 0, ext(1, [[4, 4], [5, 4]])).ok);
  assert.deepEqual(s.path.at(-1), [5, 4]);
  assert.ok(rail.act(s, 1, ext(0, [[4, 2], [5, 2]])).ok);
  assert.deepEqual(s.path[0], [5, 2]); assert.equal(s.path.length, 7);
  assert.equal(rail.result(s), null);
  // (5,3)은 두 끝에 다 붙은 칸: 그 뒤에 칸을 더 놓으면 거절
  assert.equal(rail.act(s, 0, ext(0, [[5, 3], [6, 3]])).ok, false);
  assert.ok(rail.act(s, 0, ext(0, [[5, 3]])).ok);
  assert.equal(s.over, true);
  const res = rail.result(s);
  assert.equal(res.winner, 0); assert.match(res.reason, /한 바퀴/);
  assert.equal(rail.view(s, 1).closed, true);
  assert.equal(rail.view(s, 1).iWon, false);
  assert.equal(rail.act(s, 1, ext(0, [[6, 3]])).ok, false, '끝난 게임');
});

test('레일 잇기: 더 닫을 수 없게 만든 사람이 진다', () => {
  // 왼쪽 위로 돌아가는 통로 + (0,1) 막다른 칸
  const open = [[3, 1], [2, 1], [1, 1], [0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [2, 5], [3, 5]];
  const s = walled(open, 0);
  assert.ok(rail.act(s, 0, ext(0, [[3, 1], [2, 1], [1, 1]])).ok);
  assert.equal(s.over, false);
  const v1 = rail.view(s, 1);
  assert.equal(pickOutcome(v1, { end: 0, cells: [[0, 1]] }), 'blocked', '화면도 막힘을 미리 앎');
  assert.equal(pickOutcome(v1, { end: 0, cells: [[1, 2]] }), null);
  assert.ok(rail.act(s, 1, ext(0, [[0, 1]])).ok);
  assert.equal(s.over, true);
  const res = rail.result(s);
  assert.equal(res.winner, 0); assert.match(res.reason, /닫을 수 없게/);
});

test('레일 잇기: 다음 사람이 둘 곳이 없으면 그 사람이 진다', () => {
  // 끝이 (2,2)·(2,4)가 되면 남은 빈 칸 (2,3)은 두 끝에 다 붙지만 레일이 짧아 닫을 수 없다
  const s = walled([[2, 2], [2, 3]], 1);
  s.path.push([2, 4]); s.grid[2][4] = 2;
  assert.ok(rail.act(s, 1, ext(0, [[2, 2]])).ok);
  assert.equal(s.over, true);
  assert.equal(rail.result(s).winner, 1);
});

test('레일 잇기: view는 판·레일·끝을 다 담고, 차례는 번갈아', () => {
  const s = blank(1);
  const v0 = rail.view(s, 0), v1 = rail.view(s, 1);
  assert.equal(v0.myTurn, false); assert.equal(v1.myTurn, true); assert.equal(v0.over, false);
  assert.deepEqual(v1.ends, [[3, 2], [3, 4]]);
  assert.equal(v1.grid.length, 7); assert.equal(v1.path.length, 3);
  assert.equal(startChoices(v1).length, 6);
  assert.ok(rail.act(s, 1, ext(1, [[3, 5], [3, 6]])).ok);
  const w0 = rail.view(s, 0);
  assert.equal(w0.myTurn, true); assert.deepEqual(w0.ends[1], [3, 6]);
  assert.deepEqual(w0.last, { mine: false, cells: [[3, 5], [3, 6]] });
  assert.equal(rail.view(s, 1).last.mine, true);
  // view를 고쳐도 상태는 안 바뀜
  w0.grid[0][0] = 9; w0.path.push([0, 0]);
  assert.equal(s.grid[0][0], 0); assert.equal(s.path.length, 5);
});

test('레일 잇기: 무작위로 끝까지 30판(화면 데이터만 보고 두기, 예외·멈춤 없음)', () => {
  const rng = seeded(2024);
  const how = {};
  for (let game = 0; game < 30; game++) {
    const s = rail.create(rng, game % 2);
    let steps = 0;
    while (!rail.result(s)) {
      assert.ok(++steps < 200, '끝나지 않음');
      let moved = false;
      for (const seat of [0, 1]) {
        const v = JSON.parse(JSON.stringify(rail.view(s, seat)));
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = rail.act(s, seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없음: ${JSON.stringify(s)}`);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    }
    const res = rail.result(s);
    assert.ok([0, 1].includes(res.winner)); assert.equal(typeof res.reason, 'string');
    how[s.how] = (how[s.how] || 0) + 1;
    for (const seat of [0, 1]) assert.equal(typeof render(rail.view(s, seat), { me: seat, meName: '나', oppName: '상대', local: {} }), 'string');
  }
  assert.ok(how.loop > 0 && how.blocked > 0, `끝난 방식이 고루 나옴: ${JSON.stringify(how)}`);
});

test('레일 잇기 화면: 후보 칸·고른 칸·놓기 버튼, 낡거나 이상한 화면 상태는 무시', () => {
  const s = blank(0);
  const c = local => ({ me: 0, meName: '나', oppName: '상대', local });
  const v = rail.view(s, 0);
  let h = render(v, c({}));
  assert.equal((h.match(/rail-can/g) || []).length, 6);
  assert.match(h, /disabled>놓기</);
  h = render(v, c({ rp: { end: 0, cells: [[3, 1], [2, 1]] } }));
  assert.match(h, /rail-pick/); assert.match(h, /놓기\(2칸\)/);
  assert.match(h, /data-send='\{&quot;type&quot;:&quot;extend&quot;,&quot;end&quot;:0,&quot;cells&quot;:\[\[3,1\],\[2,1\]\]\}'/);
  assert.deepEqual(cleanPick(v, { end: 0, cells: [[3, 1], [2, 1]] }), { end: 0, cells: [[3, 1], [2, 1]] });
  for (const junk of [null, 'x', 5, { end: 3, cells: [] }, { end: 0, cells: [[3, 3]] }, { end: 0, cells: [[0, 0]] }, { end: 1, cells: [[3, 1]] }, { end: 0, cells: [[3, 1], [2, 1], [1, 1], [0, 1]] }, { end: 0, cells: 'ab' }, { end: 0, cells: [[3, 1], null] }]) {
    assert.equal(cleanPick(v, junk), null, JSON.stringify(junk));
    const out = render(v, c({ rp: junk }));
    assert.equal(typeof out, 'string'); assert.doesNotMatch(out, /rail-pick/);
  }
  // 상대 차례 화면, 끝난 화면
  assert.doesNotMatch(render(rail.view(s, 1), { me: 1, local: { rp: { end: 0, cells: [[3, 1]] } } }), /rail-can|rail-pick|놓기/);
  rail.act(s, 0, ext(0, [[3, 1]]));
  assert.match(render(rail.view(s, 1), { me: 1, local: { rp: { end: 0, cells: [[3, 1]] } } }), /rail-recent/, '내가 고르던 칸이 상대에게 먹히면 무시');
  assert.doesNotMatch(render(rail.view(s, 1), { me: 1, local: { rp: { end: 0, cells: [[3, 1]] } } }), /rail-pick/);
});
