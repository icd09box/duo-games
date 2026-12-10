// 호랑이와 염소 규칙·화면 검증: 판 선, 역할, 놓기·옮기기·뛰어 잡기, 승패·비김, 무작위 30판(Room 흐름)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import tiger, { ADJ, JUMPS, CORNERS } from '../js/games/tiger.js';
import render from '../js/ui/board/tiger.js';

// index.js에 아직 연결 전이어도 Room으로 돌릴 수 있게 테스트 안에서만 끼워 넣는다
if (!Object.hasOwn(GAMES, 'tiger')) GAMES.tiger = tiger;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const C = (me, local = {}) => ({ me, meName: '나나', oppName: '너너', local });
const dec = h => h.replaceAll('&quot;', '"');            // data-* 속성 안 JSON을 읽기 쉽게
const countOf = (h, sub) => dec(h).split(sub).length - 1;
const sorted = a => a.slice().sort((x, y) => x - y);
/** 판을 직접 만든다(goat = 염소 자리 0). tigers·goats = 점 목록 */
function setup({ tigers, goats, hand = 0, captured = 0, turn = 'tiger', quiet = 0 }) {
  const s = tiger.create(Math.random, 0);
  s.board.fill(null);
  for (const p of tigers) s.board[p] = 't';
  for (const p of goats) s.board[p] = 'g';
  Object.assign(s, { hand, captured, quiet, turn: turn === 'goat' ? 0 : 1 });
  return s;
}

test('호랑이 판: 가로·세로는 전부, 대각선은 (행+열) 짝수 점만 — 선분 56개', () => {
  assert.equal(ADJ.length, 25);
  ADJ.forEach((qs, p) => qs.forEach(q => assert.ok(ADJ[q].includes(p), `${p}-${q} 한쪽만`)));
  assert.equal(ADJ.reduce((n, qs) => n + qs.length, 0) / 2, 40 + 16);
  assert.deepEqual(sorted(ADJ[0]), [1, 5, 6]);
  assert.deepEqual(sorted(ADJ[1]), [0, 2, 6], '홀수 점은 대각선 없음');
  assert.equal(ADJ[12].length, 8, '가운데는 8방향');
  assert.deepEqual(sorted(ADJ[7]), [2, 6, 8, 12]);
  assert.deepEqual(sorted(JUMPS[0].map(j => j[1])), [2, 10, 12]);
  assert.ok(!JUMPS[1].some(([, l]) => l === 13), '홀수 점에서 대각선으로 못 뜀');
});

test('호랑이: first가 염소, 염소 먼저 · 손에 남으면 놓기만 · 역할이 view에', () => {
  const s = tiger.create(Math.random, 1);
  assert.deepEqual(CORNERS.map(p => s.board[p]), ['t', 't', 't', 't']);
  const vg = tiger.view(s, 1), vt = tiger.view(s, 0);
  assert.equal(vg.role, 'goat'); assert.equal(vt.role, 'tiger');
  assert.equal(vg.myTurn, true); assert.equal(vt.myTurn, false);
  assert.equal(vg.places.length, 21); assert.deepEqual(vg.moves, []); assert.deepEqual(vt.moves, []);
  assert.equal(vg.hand, 20); assert.equal(vg.captured, 0);
  assert.equal(tiger.act(s, 0, { type: 'move', from: 0, to: 1 }).ok, false, '호랑이는 염소 다음');
  assert.equal(tiger.act(s, 1, { type: 'move', from: 0, to: 1 }).ok, false, '염소는 다 놓기 전엔 못 옮김');
  assert.equal(tiger.act(s, 1, { type: 'place', p: 0 }).ok, false, '찬 점');
  assert.ok(tiger.act(s, 1, { type: 'place', p: 12 }).ok);
  assert.equal(s.hand, 19); assert.equal(s.turn, 0);
  assert.ok(tiger.view(s, 0).moves.length === 4);
  assert.equal(tiger.act(s, 0, { type: 'place', p: 7 }).ok, false, '호랑이는 못 놓음');
  assert.ok(tiger.act(s, 0, { type: 'move', from: 0, to: 6 }).ok, '대각선 한 칸');
  const r2 = tiger.create(Math.random, 0);
  assert.equal(tiger.view(r2, 0).role, 'goat'); assert.equal(r2.turn, 0);
});

test('호랑이: 바로 옆 염소를 같은 선으로 뛰어넘어 잡기, 막힌 뛰기는 안 됨, 잡힌 수·위협이 view에', () => {
  const s = tiger.create(Math.random, 0);           // 자리 0 = 염소, 1 = 호랑이
  assert.ok(tiger.act(s, 0, { type: 'place', p: 1 }).ok);
  const vt = tiger.view(s, 1), vg = tiger.view(s, 0);
  assert.deepEqual(vt.threats, [{ from: 0, over: 1, to: 2 }]);
  assert.deepEqual(vg.threats, vt.threats, '위협은 염소도 봄');
  assert.deepEqual(vt.moves.find(m => m.from === 0).jump, [2]);
  assert.ok(tiger.act(s, 1, { type: 'move', from: 0, to: 2 }).ok);
  assert.deepEqual([s.board[0], s.board[1], s.board[2]], [null, null, 't']);
  assert.equal(s.captured, 1); assert.equal(tiger.view(s, 0).captured, 1);
  assert.deepEqual(tiger.view(s, 0).last, { who: 't', type: 'jump', from: 0, to: 2, over: 1 });

  const b = setup({ tigers: [1, 6, 20, 24], goats: [5, 7, 8, 12], hand: 16 });
  assert.equal(tiger.act(b, 1, { type: 'move', from: 1, to: 13 }).ok, false, '홀수 점에서 대각선 뛰기 불가');
  assert.equal(tiger.act(b, 1, { type: 'move', from: 1, to: 11 }).ok, false, '호랑이(6)는 못 넘음');
  assert.equal(tiger.act(b, 1, { type: 'move', from: 6, to: 8 }).ok, false, '내릴 곳(8)에 염소');
  assert.equal(tiger.act(b, 1, { type: 'move', from: 6, to: 16 }).ok, false, '넘을 곳(11)이 빈 점');
  assert.equal(tiger.act(b, 1, { type: 'move', from: 6, to: 3 }).ok, false, '선 위가 아님');
  assert.ok(tiger.act(b, 1, { type: 'move', from: 6, to: 18 }).ok, '짝수 점 대각선 뛰기(12 잡기)');
  assert.equal(b.board[12], null); assert.equal(b.captured, 1);
});

test('호랑이: 5마리 잡으면 호랑이 승 · 다 가두면 염소 승 · 염소가 못 움직이면 호랑이 승 · 50수면 비김', () => {
  const w = setup({ tigers: [0, 4, 20, 24], goats: [1, 9], captured: 4, hand: 0 });
  assert.ok(tiger.act(w, 1, { type: 'move', from: 0, to: 2 }).ok);
  assert.deepEqual(tiger.result(w), { winner: 1, reason: '호랑이가 염소 5마리를 잡았어요.' });
  assert.equal(tiger.act(w, 0, { type: 'move', from: 9, to: 14 }).ok, false, '끝난 뒤');

  const block = [1, 5, 6, 2, 10, 3, 9, 8, 14, 21, 15, 16, 22, 23, 19, 18];   // 12만 비움
  const g = setup({ tigers: CORNERS, goats: block, hand: 4, turn: 'goat' });
  assert.equal(tiger.view(g, 1).moves.length, 0, '호랑이 차례가 아니면 수 목록 없음');
  assert.ok(tiger.act(g, 0, { type: 'place', p: 12 }).ok);
  assert.deepEqual(tiger.result(g), { winner: 0, reason: '호랑이가 갇혀서 움직일 곳이 없어요.' });

  const goats = Array.from({ length: 25 }, (_, p) => p).filter(p => ![0, 1, 2, 5, 6, 24].includes(p));
  const st = setup({ tigers: [1, 5, 6, 24], goats, captured: 1, hand: 0 });
  assert.ok(tiger.act(st, 1, { type: 'move', from: 1, to: 2 }).ok);
  assert.deepEqual(tiger.result(st), { winner: 1, reason: '염소가 움직일 곳이 없어요.' });

  const d = setup({ tigers: CORNERS, goats: [1, 2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 22], captured: 4, quiet: 49 });
  assert.ok(tiger.act(d, 1, { type: 'move', from: 0, to: 5 }).ok);
  assert.equal(tiger.result(d).winner, -1);

  // 놓는 동안은 수를 안 센다
  const p = tiger.create(Math.random, 0);
  assert.ok(tiger.act(p, 0, { type: 'place', p: 12 }).ok); assert.ok(tiger.act(p, 1, { type: 'move', from: 0, to: 1 }).ok);
  assert.equal(p.quiet, 0);
});

test('호랑이: 다 놓은 뒤 염소는 이웃 빈 점으로만 · 이상한 요청은 err(던지지 않음) · view는 상태를 못 건드림', () => {
  const s = setup({ tigers: CORNERS, goats: [7, 12], hand: 0, captured: 2, turn: 'goat' });
  assert.equal(tiger.act(s, 0, { type: 'place', p: 13 }).ok, false, '다 놓은 뒤엔 놓기 불가');
  assert.equal(tiger.act(s, 0, { type: 'move', from: 7, to: 13 }).ok, false, '홀수 점 대각선');
  assert.equal(tiger.act(s, 0, { type: 'move', from: 7, to: 17 }).ok, false, '두 칸');
  assert.equal(tiger.act(s, 0, { type: 'move', from: 0, to: 1 }).ok, false, '호랑이를 옮김');
  assert.ok(tiger.act(s, 0, { type: 'move', from: 12, to: 18 }).ok, '짝수 점 대각선');
  assert.equal(s.quiet, 1);
  const t = tiger.create(Math.random, 0);
  for (const bad of [null, 'x', 5, {}, { type: 1 }, { type: 'place' }, { type: 'place', p: '3' }, { type: 'place', p: 25 }, { type: 'place', p: -1 }, { type: 'place', p: 2.5 }, { type: 'place', p: [1, 2] }, { type: 'move' }, { type: 'zz' }]) {
    const r = tiger.act(t, 0, bad);
    assert.equal(r.ok, false, JSON.stringify(bad)); assert.equal(typeof r.error, 'string');
  }
  assert.equal(tiger.act(t, 1, { type: 'place', p: 3 }).ok, false, '차례 아님');
  t.turn = 1;
  for (const bad of [{ type: 'move', from: 0 }, { type: 'move', from: 0, to: '1' }, { type: 'move', from: 0, to: 25 }, { type: 'move', from: 3, to: 2 }, { type: 'move', from: 0, to: 0 }]) assert.equal(tiger.act(t, 1, bad).ok, false, JSON.stringify(bad));
  const v = tiger.view(t, 1);
  v.board[0] = 'g'; v.moves.length = 0; v.last = 'x';
  assert.equal(t.board[0], 't', 'view를 고쳐도 상태는 그대로');
  assert.deepEqual(JSON.parse(JSON.stringify(t)), t, '상태는 JSON 그대로');
});

/** 화면 데이터만 보고 둘 수 있는 행동 하나(무작위) */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.places.length) return { type: 'place', p: pick(rng, v.places) };
  const m = pick(rng, v.moves);
  return m && { type: 'move', from: m.from, to: pick(rng, m.to) };
}

test('호랑이: 무작위로 끝까지 30판(Room 흐름, 역할 번갈아, 예외·멈춤 없음, 화면도 매 수 그림)', () => {
  const rng = seeded(777);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, 'tiger').ok);
  const goatSeats = [0, 0], reasons = {};
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    goatSeats[room.state.goat]++;
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 3000, '끝나지 않음');
      assert.deepEqual(JSON.parse(JSON.stringify(room.state)), room.state, '상태는 JSON만');
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        assert.equal(typeof render(v, C(seat, { sel: Math.floor(rng() * 27) - 1 })), 'string');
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
  assert.deepEqual(goatSeats, [15, 15], '판마다 염소 역할이 바뀜');
});

test('호랑이 화면: 놓기·대기·고른 호랑이(잡기 칸)·위협 표시·끝난 판·어긋난 선택에서 문자열을 낸다', () => {
  const s = tiger.create(Math.random, 0);
  let h = render(tiger.view(s, 0), C(0));
  assert.equal(countOf(h, '"type":"place"'), 21); assert.ok(h.includes('염소</b>예요'));
  h = render(tiger.view(s, 1), C(1));
  assert.ok(!h.includes('data-send') && !h.includes('data-local'), '차례 아닌 쪽은 누를 곳 없음');
  assert.ok(h.includes('호랑이</b>예요') && h.includes('염소가 생각 중'));

  tiger.act(s, 0, { type: 'place', p: 1 });
  h = render(tiger.view(s, 1), C(1));
  assert.ok(h.includes('tiger-pt land'), '뛰어 잡을 수 있는 곳 표시'); assert.ok(h.includes('danger'));
  h = render(tiger.view(s, 1), C(1, { sel: 0 }));
  assert.ok(h.includes('can jump')); assert.equal(countOf(h, '"$sel"'), 3, '0에서 5·6·2(잡기)');
  assert.ok(h.includes('빨간 칸으로 가면'));
  h = render(tiger.view(s, 1), C(1, { sel: 1 }));
  assert.equal(countOf(h, '"$sel"'), 0, '염소를 고른 선택은 무시');
  assert.ok(render(tiger.view(s, 0), C(0)).includes('빨간 테두리 염소'));

  s.over = true; s.winner = 0;
  h = render(tiger.view(s, 0), C(0, { sel: 0 }));
  assert.ok(!h.includes('data-send') && !h.includes('data-local'), '끝나면 누를 곳 없음');
  assert.ok(h.includes('<svg') && (h.match(/<line /g) || []).length === 56);
});
