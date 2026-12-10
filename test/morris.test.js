// 모리스 규칙·화면 검증: 판 상수, 놓기·한 줄·떼기, 옮기기·날기, 승패·비김, 무작위 30판(Room 흐름)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import morris, { POS, ADJ, MILLS, removable } from '../js/games/morris.js';
import render from '../js/ui/board/morris.js';

// index.js에 아직 연결 전이어도 Room으로 돌릴 수 있게 테스트 안에서만 끼워 넣는다
if (!Object.hasOwn(GAMES, 'morris')) GAMES.morris = morris;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const C = (me, local = {}) => ({ me, meName: '나나', oppName: '너너', local });
const E = -1;
const dec = h => h.replaceAll('&quot;', '"');            // data-* 속성 안 JSON을 읽기 쉽게
const countOf = (h, sub) => dec(h).split(sub).length - 1;
/** 옮기기 단계 판을 직접 만든다: mine/theirs = 자리 0/1의 점 목록 */
function movePhase(p0, p1, turn = 0) {
  const s = morris.create(Math.random, turn);
  s.hand = [0, 0];
  for (const p of p0) s.board[p] = 0;
  for (const p of p1) s.board[p] = 1;
  return s;
}

test('모리스 판: 점 24개, 이웃은 서로 이어지고, 한 줄 16개는 곧은 선 위 이웃 셋', () => {
  assert.equal(POS.length, 24); assert.equal(ADJ.length, 24); assert.equal(MILLS.length, 16);
  ADJ.forEach((qs, p) => qs.forEach(q => assert.ok(ADJ[q].includes(p), `${p}-${q} 한쪽만 이어짐`)));
  assert.equal(ADJ.reduce((n, qs) => n + qs.length, 0) / 2, 32, '선분 32개');
  for (let p = 0; p < 24; p++) assert.equal(MILLS.filter(m => m.includes(p)).length, 2, `${p}는 한 줄 두 개에 속함`);
  for (const [a, b, c] of MILLS) {
    assert.ok(ADJ[a].includes(b) && ADJ[b].includes(c), `${a},${b},${c} 이웃`);
    const [[x1, y1], [x2, y2], [x3, y3]] = [POS[a], POS[b], POS[c]];
    assert.equal((x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1), 0, '한 직선');
  }
  assert.equal(new Set(POS.map(String)).size, 24, '좌표 겹침 없음');
});

test('모리스: 놓기 → 한 줄이면 같은 차례에 떼기(상대는 못 둠), 한 줄에 든 말은 못 뗌', () => {
  const s = morris.create(Math.random, 0);
  for (const [seat, p] of [[0, 0], [1, 8], [0, 1], [1, 9]]) assert.ok(morris.act(s, seat, { type: 'place', p }).ok);
  assert.equal(morris.act(s, 0, { type: 'place', p: 8 }).ok, false, '찬 점');
  assert.ok(morris.act(s, 0, { type: 'place', p: 2 }).ok);
  assert.equal(s.removing, true); assert.equal(s.turn, 0);
  const v0 = morris.view(s, 0), v1 = morris.view(s, 1);
  assert.deepEqual(v0.removable.sort((a, b) => a - b), [8, 9]);
  assert.deepEqual(v0.places, []); assert.equal(v1.myTurn, false); assert.equal(v1.removing, true);
  assert.equal(morris.act(s, 1, { type: 'place', p: 10 }).ok, false, '떼는 동안 상대는 못 둠');
  assert.equal(morris.act(s, 0, { type: 'place', p: 10 }).ok, false, '떼기 먼저');
  assert.equal(morris.act(s, 0, { type: 'remove', p: 0 }).ok, false, '내 말은 못 뗌');
  assert.equal(morris.act(s, 0, { type: 'remove', p: 5 }).ok, false, '빈 점은 못 뗌');
  assert.ok(morris.act(s, 0, { type: 'remove', p: 9 }).ok);
  assert.equal(s.board[9], E); assert.equal(s.turn, 1); assert.equal(s.removing, false);
  assert.deepEqual(s.hand, [6, 7]);
  assert.equal(morris.view(s, 1).last.removed, 9);

  // 한 줄에 든 말 보호: 자리 1은 0·1·2 한 줄 + 10 하나
  const b = Array(24).fill(E); [0, 1, 2, 10].forEach(p => { b[p] = 1; });
  assert.deepEqual(removable(b, 1), [10]);
  b[10] = E;
  assert.deepEqual(removable(b, 1), [0, 1, 2], '전부 한 줄 안이면 아무거나');
});

test('모리스: 9개씩 다 놓으면 옮기기 단계, 옆 점으로만 · 3개면 날기', () => {
  const s = morris.create(Math.random, 1);
  // 한 줄이 안 생기게 번갈아 놓기(자리 1 먼저)
  const p1 = [0, 2, 9, 11, 16, 19, 21, 6, 13], p0 = [1, 3, 10, 12, 17, 20, 23, 7, 14];
  for (let i = 0; i < 9; i++) {
    assert.ok(morris.act(s, 1, { type: 'place', p: p1[i] }).ok, `1: ${p1[i]}`);
    assert.equal(s.removing, false);
    assert.ok(morris.act(s, 0, { type: 'place', p: p0[i] }).ok, `0: ${p0[i]}`);
    assert.equal(s.removing, false);
  }
  const v = morris.view(s, 1);
  assert.equal(v.phase, 'move'); assert.equal(v.myHand, 0); assert.equal(v.myOn, 9); assert.ok(v.movable.length > 0);
  assert.equal(morris.act(s, 1, { type: 'place', p: 4 }).ok, false, '다 놓은 뒤엔 놓기 불가');
  const m = v.movable[0];
  assert.equal(morris.act(s, 1, { type: 'move', from: m.from, to: 22 }).ok, m.to.includes(22));

  const f = movePhase([0, 9, 20], [3, 5, 12, 14]);
  assert.equal(morris.view(f, 0).fly, true);
  assert.equal(morris.view(f, 0).movable[0].to.length, 24 - 7, '3개면 아무 빈 점');
  assert.ok(morris.act(f, 0, { type: 'move', from: 0, to: 22 }).ok, '날기');
  assert.equal(morris.act(f, 1, { type: 'move', from: 3, to: 16 }).ok, false, '4개는 못 날기');
  assert.ok(morris.act(f, 1, { type: 'move', from: 3, to: 4 }).ok);
});

test('모리스: 옮겨서 한 줄 → 떼서 상대가 2개면 승 · 못 움직이면 패 · 40수면 비김', () => {
  const s = movePhase([0, 2, 9, 12], [20, 21, 23]);
  assert.ok(morris.act(s, 0, { type: 'move', from: 9, to: 1 }).ok);
  assert.equal(s.removing, true); assert.equal(morris.result(s), null);
  assert.ok(morris.act(s, 0, { type: 'remove', p: 20 }).ok);
  assert.deepEqual(morris.result(s), { winner: 0, reason: '진 쪽 말이 2개 이하로 줄었어요.' });
  assert.equal(morris.act(s, 1, { type: 'move', from: 21, to: 20 }).ok, false, '끝난 뒤');

  // 자리 1의 말 0·1·2·7이 전부 막힘 → 자리 0이 아무 수나 두면 자리 1 패
  const b = movePhase([9, 3, 6, 15, 20], [0, 1, 2, 7]);
  assert.ok(morris.act(b, 0, { type: 'move', from: 20, to: 19 }).ok);
  assert.equal(morris.result(b).winner, 0);

  const d = movePhase([0, 4, 8, 12], [16, 18, 20, 22]);
  d.quiet = 39;
  assert.ok(morris.act(d, 0, { type: 'move', from: 0, to: 1 }).ok);
  assert.equal(morris.result(d).winner, -1);
  assert.equal(morris.view(d, 0).over, true); assert.equal(morris.view(d, 0).myTurn, false);
});

test('모리스: 이상한 요청·차례 아닌 사람은 err(던지지 않음), view는 상태를 못 건드림', () => {
  const s = morris.create(Math.random, 0);
  for (const bad of [null, 'x', 3, {}, { type: 7 }, { type: 'place' }, { type: 'place', p: '3' }, { type: 'place', p: 24 }, { type: 'place', p: -1 }, { type: 'place', p: 1.5 }, { type: 'place', p: [1] }, { type: 'move', from: 0, to: 1 }, { type: 'remove', p: 0 }, { type: 'nope' }]) {
    const r = morris.act(s, 0, bad);
    assert.equal(r.ok, false, JSON.stringify(bad)); assert.equal(typeof r.error, 'string');
  }
  assert.equal(morris.act(s, 1, { type: 'place', p: 0 }).ok, false, '차례 아님');
  const m = movePhase([0, 4, 8, 12], [16, 18, 20, 22]);
  for (const bad of [{ type: 'move', from: 0, to: 2 }, { type: 'move', from: 16, to: 17 }, { type: 'move', from: 0, to: 0 }, { type: 'move', from: '0', to: 1 }, { type: 'move', from: 0, to: 99 }, { type: 'move', from: null, to: 1 }]) assert.equal(morris.act(m, 0, bad).ok, false, JSON.stringify(bad));
  const v = morris.view(m, 0);
  v.board[0] = 'opp'; v.movable.length = 0;
  assert.equal(m.board[0], 0, 'view를 고쳐도 상태는 그대로');
  assert.deepEqual(morris.view(m, 1).movable, [], '차례 아닌 쪽은 둘 수 있는 수 없음');
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m, '상태는 JSON 그대로');
});

/** 화면 데이터만 보고 둘 수 있는 행동 하나(무작위) */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.removable.length) return { type: 'remove', p: pick(rng, v.removable) };
  if (v.places.length) return { type: 'place', p: pick(rng, v.places) };
  const m = pick(rng, v.movable);
  return m && { type: 'move', from: m.from, to: pick(rng, m.to) };
}

test('모리스: 무작위로 끝까지 30판(Room 흐름, 예외·멈춤 없음, 화면도 매 수 그림)', () => {
  const rng = seeded(4242);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, 'morris').ok);
  const reasons = {};
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 3000, '끝나지 않음');
      assert.deepEqual(JSON.parse(JSON.stringify(room.state)), room.state, '상태는 JSON만');
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        const html = render(v, C(seat, { sel: Math.floor(rng() * 26) - 1 }));
        assert.equal(typeof html, 'string');
        const a = randomAction(v, rng);
        if (!a || moved) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true;
      }
      assert.ok(moved, `아무도 둘 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    assert.ok([0, 1, -1].includes(room.result.winner));
    reasons[room.result.reason] = (reasons[room.result.reason] || 0) + 1;
    for (const seat of [0, 1]) assert.equal(typeof render(views[seat].game, C(seat)), 'string');
  }
  assert.equal(Object.values(reasons).reduce((a, b) => a + b, 0), 30);
});

test('모리스 화면: 놓기·떼기·옮기기(고른 말)·끝난 판·어긋난 선택에서 문자열을 낸다', () => {
  const s = morris.create(Math.random, 0);
  let h = render(morris.view(s, 0), C(0));
  assert.equal(countOf(h, '"type":"place"'), 24, '빈 점 24개 모두 놓기 가능');
  assert.ok(h.includes('빈 점을 눌러'));
  assert.ok(!render(morris.view(s, 1), C(1)).includes('data-send'), '차례 아닌 쪽은 누를 곳 없음');

  for (const [seat, p] of [[0, 0], [1, 8], [0, 1], [1, 9], [0, 2]]) morris.act(s, seat, { type: 'place', p });
  h = render(morris.view(s, 0), C(0));
  assert.equal(countOf(h, '"type":"remove"'), 2); assert.ok(h.includes('떼어 낼'));
  assert.ok(render(morris.view(s, 1), C(1)).includes('떼어 내는 중'));

  const m = movePhase([0, 4, 8, 12], [16, 18, 20, 22]);
  h = render(morris.view(m, 0), C(0, { sel: 0 }));
  assert.ok(h.includes('morris-pt sel')); assert.equal(countOf(h, '"$sel"'), 2, '0에서 갈 곳 1·7');
  h = render(morris.view(m, 0), C(0, { sel: 16 }));
  assert.equal(countOf(h, '"$sel"'), 0, '상대 말을 고른 선택은 무시');
  morris.act(m, 0, { type: 'move', from: 0, to: 1 });
  assert.equal(typeof render(morris.view(m, 0), C(0, { sel: 0 })), 'string', '빈 점이 된 선택');
  m.over = true; m.winner = -1;
  h = render(morris.view(m, 1), C(1));
  assert.ok(!h.includes('data-send') && !h.includes('data-local'), '끝나면 누를 곳 없음');
  assert.ok(h.includes('<svg') && h.includes('<line'));
  assert.ok(!render(morris.view(m, 0), { ...C(0), meName: '<b>x' }).includes('<b>x'), '이름은 esc');
});
