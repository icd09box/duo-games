// 만칼라: 뿌리기(상대 창고 건너뛰기·한 바퀴 돌기), 한 번 더, 잡기(되는 때·안 되는 때), 끝날 때 남은 씨앗 처리,
// 불법 수, 내 기준으로 돌린 view, 무작위로 끝까지 30판(화면 버튼으로도 둠), 화면 미리보기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { sow, MAX_MOVES } from '../js/games/mancala.js';
import render from '../js/ui/board/mancala.js';

if (!Object.hasOwn(GAMES, G.id)) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const unesc = t => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attrs = (html, name) => [...html.matchAll(new RegExp(`${name}='([^']*)'`, 'g'))].map(m => JSON.parse(unesc(m[1])));
const sum = a => a.reduce((x, y) => x + y, 0);
/** 판을 직접 정한 상태(길이 14: 자리0 구멍 0~5 · 창고 6 · 자리1 구멍 7~12 · 창고 13) */
function setup(board, turn = 0) {
  const s = G.create(seeded(1), turn);
  s.board = board.slice();
  return s;
}
/** app.js처럼 data-send-local의 "$키"를 local 값으로 채운다 */
function fill(a, local) {
  const out = { ...a };
  for (const [k, v] of Object.entries(out)) if (typeof v === 'string' && v.startsWith('$')) out[k] = local[v.slice(1)];
  return out;
}

test('만칼라: 시작은 구멍마다 4개·창고 0, 먼저 하는 사람만 구멍을 고름', () => {
  const s = G.create(seeded(1), 1);
  assert.deepEqual(s.board, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(sum(s.board), 48);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v1.myTurn, true); assert.equal(v0.myTurn, false);
  assert.deepEqual(v1.can, [0, 1, 2, 3, 4, 5]); assert.deepEqual(v0.can, []);
  assert.equal(v0.myStore, 0); assert.equal(v0.oppStore, 0); assert.equal(v0.over, false);
  assert.equal(v0.last, null); assert.deepEqual(v0.log, []); assert.equal(v0.sweep, null);
  assert.equal(v0.moves, 0); assert.equal(v0.maxMoves, MAX_MOVES);
  assert.equal(G.result(s), null);
  assert.equal(G.create(seeded(2), 0).turn, 0);
});

test('만칼라: 한 칸에 하나씩 뿌리고 차례가 넘어감, view는 내 기준으로 돌려서 줌', () => {
  const s = G.create(seeded(1), 0);
  ok(s, 0, { type: 'sow', pit: 0 });
  assert.deepEqual(s.board, [0, 5, 5, 5, 5, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(s.turn, 1);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.deepEqual(v0.last, { mine: true, from: 0, path: [1, 2, 3, 4], again: false, capture: null });
  assert.deepEqual(v1.last, { mine: false, from: 7, path: [8, 9, 10, 11], again: false, capture: null });
  assert.deepEqual(v1.board, [4, 4, 4, 4, 4, 4, 0, 0, 5, 5, 5, 5, 4, 0], '자리1 기준: 내 구멍이 앞');
  assert.deepEqual(v1.can, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(v0.log, [{ n: 1, mine: true, pit: 0, seeds: 4, again: false, captured: 0 }]);
  // 자리1이 뿌리면 절대 칸 7부터
  ok(s, 1, { type: 'sow', pit: 3 });   // 절대 10(4개) → 11, 12, 13(내 창고), 0
  assert.deepEqual(s.board, [1, 5, 5, 5, 5, 4, 0, 4, 4, 4, 0, 5, 5, 1]);
  assert.deepEqual(G.view(s, 1).last.path, [4, 5, 6, 7]);
  assert.deepEqual(G.view(s, 0).last.path, [11, 12, 13, 0]);
  assert.equal(G.view(s, 1).myStore, 1); assert.equal(G.view(s, 0).oppStore, 1);
});

test('만칼라: 마지막 씨앗이 내 창고에 들어가면 한 번 더(상대는 못 둠)', () => {
  const s = G.create(seeded(1), 0);
  ok(s, 0, { type: 'sow', pit: 2 });   // 4개 → 3, 4, 5, 창고
  assert.deepEqual(s.board, [4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(s.turn, 0);
  const v0 = G.view(s, 0);
  assert.equal(v0.myTurn, true); assert.equal(v0.last.again, true); assert.deepEqual(v0.can, [0, 1, 3, 4, 5]);
  assert.equal(G.view(s, 1).myTurn, false);
  no(s, 1, { type: 'sow', pit: 0 }, '한 번 더 하는 동안 상대는 못 둠');
  no(s, 0, { type: 'sow', pit: 2 }, '빈 구멍');
  assert.match(render(v0, ctx(0)), /한 번 더!/);
  assert.match(render(G.view(s, 1), ctx(1)), /상대가 한 번 더 하는 중/);
  ok(s, 0, { type: 'sow', pit: 5 });   // 5개 → 창고, 7, 8, 9, 10
  assert.equal(s.turn, 1); assert.equal(s.board[6], 2);
  assert.deepEqual(s.log.map(e => e.again), [true, false]);

  // 자리1도 같음: 절대 9(4개) → 10, 11, 12, 13(자리1 창고)
  const t = G.create(seeded(2), 1);
  ok(t, 1, { type: 'sow', pit: 2 });
  assert.equal(t.turn, 1); assert.equal(t.board[13], 1);
});

test('만칼라: 상대 창고는 건너뛰고, 씨앗이 많으면 한 바퀴 돌아 처음 구멍에도 넣음', () => {
  const s = setup([0, 0, 0, 0, 0, 20, 0, 1, 1, 1, 1, 1, 1, 7], 0);
  ok(s, 0, { type: 'sow', pit: 5 });
  assert.equal(s.board[13], 7, '상대 창고는 그대로');
  assert.equal(s.board[6], 2, '내 창고는 두 번 지나감');
  assert.equal(s.board[5], 1, '처음 구멍에도 한 개');
  assert.equal(s.last.path.length, 20); assert.ok(!s.last.path.includes(13));
  assert.deepEqual(s.board, [1, 1, 1, 1, 1, 1, 2, 3, 3, 3, 3, 3, 3, 7]);
  assert.equal(sum(s.board), 33);

  const t = setup([1, 1, 1, 1, 1, 1, 5, 0, 0, 1, 0, 0, 10, 0], 1);
  ok(t, 1, { type: 'sow', pit: 5 });   // 절대 12(10개) → 13, 0~5, (6 건너뜀), 7, 8, 9
  assert.equal(t.board[6], 5, '자리0 창고는 그대로');
  assert.deepEqual(t.last.path, [13, 0, 1, 2, 3, 4, 5, 7, 8, 9]);
  assert.deepEqual(t.board, [2, 2, 2, 2, 2, 2, 5, 1, 1, 2, 0, 0, 0, 1]);
  assert.equal(t.last.capture, null, '원래 씨앗이 있던 구멍에 끝나면 안 잡음');
  assert.equal(t.turn, 0);
});

test('만칼라: 내 쪽 빈 구멍에 끝나고 맞은편에 씨앗이 있으면 둘 다 내 창고로', () => {
  const s = setup([1, 2, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 1, 0], 0);
  ok(s, 0, { type: 'sow', pit: 1 });   // 2개 → 2, 3(빈 구멍) · 맞은편 9에 5개
  assert.deepEqual(s.board, [1, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 1, 0]);
  assert.equal(s.turn, 1, '잡아도 한 번 더는 아님');
  assert.deepEqual(G.view(s, 0).last.capture, { at: 3, opp: 9, n: 5 });
  assert.deepEqual(G.view(s, 1).last.capture, { at: 10, opp: 2, n: 5 }, '상대 화면은 돌려서');
  assert.equal(G.view(s, 0).log[0].captured, 5);
  const html = render(G.view(s, 1), ctx(1));
  assert.match(html, /맞은편 5개를 잡았어요/); assert.equal((html.match(/mancala-cap/g) || []).length, 2);

  // 자리1이 잡기: 절대 7(1개) → 8(빈 구멍) · 맞은편 4에 3개
  const t = setup([1, 1, 1, 1, 3, 1, 0, 1, 0, 1, 1, 1, 1, 0], 1);
  ok(t, 1, { type: 'sow', pit: 0 });
  assert.equal(t.board[13], 4); assert.equal(t.board[4], 0); assert.equal(t.board[8], 0); assert.equal(t.board[7], 0);
  assert.equal(t.turn, 0);
});

test('만칼라: 잡기가 안 되는 때 — 맞은편이 비었을 때, 상대 쪽 빈 구멍일 때, 내 구멍에 원래 씨앗이 있을 때', () => {
  // 맞은편(10)이 비어 있으면 씨앗은 그 자리에 남음
  const a = setup([0, 1, 0, 0, 0, 0, 0, 1, 1, 1, 0, 1, 1, 0], 0);
  ok(a, 0, { type: 'sow', pit: 1 });
  assert.deepEqual(a.board, [0, 0, 1, 0, 0, 0, 0, 1, 1, 1, 0, 1, 1, 0]);
  assert.equal(a.last.capture, null);
  // 상대 쪽 빈 구멍(7)에 끝나면 그냥 끝
  const b = setup([1, 0, 0, 0, 0, 2, 0, 0, 3, 0, 0, 0, 0, 0], 0);
  ok(b, 0, { type: 'sow', pit: 5 });
  assert.deepEqual(b.board, [1, 0, 0, 0, 0, 0, 1, 1, 3, 0, 0, 0, 0, 0]);
  assert.equal(b.last.capture, null); assert.equal(b.turn, 1);
  // 원래 씨앗이 있던 내 구멍(3)에 끝나면 안 잡음
  const c = setup([0, 2, 0, 2, 0, 0, 0, 4, 4, 4, 4, 4, 4, 0], 0);
  ok(c, 0, { type: 'sow', pit: 1 });
  assert.deepEqual(c.board, [0, 0, 1, 3, 0, 0, 0, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(c.last.capture, null);
});

test('만칼라: 13개면 한 바퀴 돌아 비워 둔 처음 구멍에 끝나서 잡기', () => {
  const s = setup([13, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0], 0);
  ok(s, 0, { type: 'sow', pit: 0 });
  // 1~5에 1, 창고 1, 7~11에 1, 12는 3이 됐다가 처음 구멍 0(빈 구멍)에 끝 → 12의 3개 + 1개를 창고로
  assert.deepEqual(s.board, [0, 1, 1, 1, 1, 1, 5, 1, 1, 1, 1, 1, 0, 0]);
  assert.deepEqual(s.last.capture, { at: 0, opp: 12, n: 3 });
  assert.equal(s.over, false);
});

test('만칼라: 한쪽 구멍이 다 비면 끝 — 남은 씨앗은 그 구멍 주인 창고로, 창고 많은 쪽 승, 같으면 무승부', () => {
  // 내가 마지막 씨앗을 창고에 넣어 내 쪽이 빔(한 번 더여도 끝) → 상대 쪽 12개는 상대 창고로
  const a = setup([0, 0, 0, 0, 0, 1, 20, 2, 2, 2, 2, 2, 2, 15], 0);
  ok(a, 0, { type: 'sow', pit: 5 });
  assert.deepEqual(a.board, [0, 0, 0, 0, 0, 0, 21, 0, 0, 0, 0, 0, 0, 27]);
  assert.deepEqual(G.result(a), { winner: 1, score: [21, 27], unit: '개', reason: '한쪽 구멍이 다 비었어요. 남은 씨앗 12개는 주인 창고로 갔어요.' });
  assert.deepEqual(G.view(a, 0).sweep, { mine: 0, opp: 12 }); assert.deepEqual(G.view(a, 1).sweep, { mine: 12, opp: 0 });
  assert.equal(G.view(a, 0).myTurn, false, '한 번 더였어도 끝나면 차례 없음'); assert.deepEqual(G.view(a, 0).can, []);
  assert.equal(G.view(a, 0).last.again, false); assert.equal(a.log[0].again, false);
  no(a, 0, { type: 'sow', pit: 0 }, '끝난 게임');
  assert.match(render(G.view(a, 1), ctx(1)), /내 쪽 12개 → 내 창고/);
  assert.doesNotMatch(render(G.view(a, 0), ctx(0)), /한 번 더/, '끝났으면 한 번 더 안내 없음');

  // 잡기로 상대 쪽을 다 비움 → 내 쪽 남은 3개는 내 창고로
  const b = setup([1, 0, 3, 0, 0, 0, 20, 0, 0, 0, 0, 5, 0, 19], 0);
  ok(b, 0, { type: 'sow', pit: 0 });
  assert.deepEqual(b.board, [0, 0, 0, 0, 0, 0, 29, 0, 0, 0, 0, 0, 0, 19]);
  assert.deepEqual(G.result(b), { winner: 0, score: [29, 19], unit: '개', reason: '한쪽 구멍이 다 비었어요. 남은 씨앗 3개는 주인 창고로 갔어요.' });
  assert.deepEqual(G.view(b, 0).sweep, { mine: 3, opp: 0 });

  // 24 : 24 무승부
  const c = setup([0, 0, 0, 0, 0, 1, 23, 0, 0, 0, 0, 0, 1, 23], 0);
  ok(c, 0, { type: 'sow', pit: 5 });
  assert.deepEqual(G.result(c), { winner: -1, score: [24, 24], unit: '개', reason: '한쪽 구멍이 다 비었어요. 남은 씨앗 1개는 주인 창고로 갔어요.' });

  // 남은 씨앗이 없으면 이유도 짧게
  const d = setup([0, 0, 0, 0, 0, 1, 23, 0, 0, 0, 0, 0, 0, 24], 0);
  ok(d, 0, { type: 'sow', pit: 5 });
  assert.deepEqual(G.result(d), { winner: -1, score: [24, 24], unit: '개', reason: '한쪽 구멍이 다 비었어요.' });

  // 상대 차례에 상대 쪽이 비어도 끝
  const e = setup([4, 4, 4, 0, 0, 0, 10, 0, 0, 0, 0, 0, 1, 25], 1);
  ok(e, 1, { type: 'sow', pit: 5 });
  assert.deepEqual(G.result(e), { winner: 1, score: [22, 26], unit: '개', reason: '한쪽 구멍이 다 비었어요. 남은 씨앗 12개는 주인 창고로 갔어요.' });
});

test(`만칼라: 둘이 합쳐 ${MAX_MOVES}번 뿌리면 무승부`, () => {
  const s = G.create(seeded(3), 0);
  s.moves = MAX_MOVES - 1;
  ok(s, 0, { type: 'sow', pit: 0 });
  assert.deepEqual(G.result(s), { winner: -1, score: [0, 0], unit: '개', reason: `${MAX_MOVES}번 뿌려도 끝나지 않았어요.` });
  assert.equal(G.view(s, 1).myTurn, false);
});

test('만칼라: 차례·구멍 번호·빈 구멍 확인, 이상한 요청은 err', () => {
  const s = G.create(seeded(4), 0);
  no(s, 1, { type: 'sow', pit: 0 }, '차례 아님');
  for (const bad of [null, 'x', 3, {}, { type: 'zzz', pit: 0 }, { type: 1, pit: 0 }]) no(s, 0, bad);
  for (const pit of [-1, 6, 7, 13, 2.5, '1', null, undefined, [1], true]) no(s, 0, { type: 'sow', pit });
  s.board[3] = 0;
  no(s, 0, { type: 'sow', pit: 3 }, '빈 구멍');
  assert.deepEqual(G.view(s, 0).can, [0, 1, 2, 4, 5]);
  assert.deepEqual(s.log, []); assert.equal(s.moves, 0);
});

test('만칼라: sow는 원래 판을 안 바꾸고, 돌린 판으로 계산한 미리보기 = 실제 결과', () => {
  const b = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
  const r = sow(b, 0, 2);
  assert.deepEqual(b, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(r.again, true); assert.equal(r.last, 6);
  const rng = seeded(5);
  let checked = 0;
  for (let g = 0; g < 40; g++) {
    const s = G.create(rng, g % 2);
    while (!s.over) {
      const seat = s.turn, v = G.view(s, seat);
      for (const pit of v.can) {
        const pre = sow(v.board, 0, pit);
        const t = JSON.parse(JSON.stringify(s));
        const res = sow(t.board, seat, pit);
        const rot = Array.from({ length: 14 }, (_, i) => res.board[(i + seat * 7) % 14]);
        assert.deepEqual(pre.board, rot); assert.equal(pre.again, res.again); assert.equal(!!pre.capture, !!res.capture);
        checked++;
      }
      ok(s, seat, { type: 'sow', pit: pick(rng, v.can) });
    }
  }
  assert.ok(checked > 500);
});

test('만칼라: 상태를 JSON으로 저장·복원해도 이어서 둘 수 있음', () => {
  let s = G.create(seeded(6), 1);
  ok(s, 1, { type: 'sow', pit: 2 });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'sow', pit: 0 });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'sow', pit: 4 });
  assert.equal(s.moves, 3); assert.equal(sum(s.board), 48);
});

/** 화면 데이터만 보고 둘 수 있는 무작위 행동 */
function randomAction(v, rng) {
  return v.myTurn ? { type: 'sow', pit: pick(rng, v.can) } : null;
}
/** 화면 버튼으로 두기: 구멍 누르기(data-local) → 미리보기의 [뿌리기](data-send-local) */
function clickAction(v, seat, rng) {
  const picks = attrs(render(v, ctx(seat)), 'data-local').filter(o => Number.isInteger(o.sel));
  if (!picks.length) return null;
  const local = { ...pick(rng, picks) };
  const html = render(v, ctx(seat, local));
  assert.match(html, /mancala-preview/);
  const go = attrs(html, 'data-send-local');
  assert.equal(go.length, 2, '고른 구멍 + [뿌리기] 버튼');
  return fill(pick(rng, go), local);
}
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.3 && v.can.length) return { sel: pick(rng, v.can), selAt: v.moves };
  if (x < 0.4) return { sel: 0, selAt: v.moves - 1 };
  if (x < 0.5) return { sel: 'x', selAt: null };
  if (x < 0.6) return { sel: 9, selAt: v.moves };
  return {};
}

test('만칼라: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 절반은 화면 버튼으로 둠)', () => {
  const rng = seeded(83);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const seen = { again: 0, capture: 0, draw: 0, win: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 400, '끝나지 않음');
      if (steps % 19 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        assert.equal(sum(v.board), 48, '씨앗 수는 늘 48');
        assert.equal(typeof render(v, ctx(seat, randomLocal(v, rng))), 'string');
        const a = rng() < 0.5 ? clickAction(v, seat, rng) : randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const res = room.result, st = room.state;
    assert.ok([0, 1, -1].includes(res.winner));
    assert.equal(res.score[0] + res.score[1], 48, '끝나면 씨앗이 전부 창고에');
    assert.equal(res.winner, res.score[0] === res.score[1] ? -1 : res.score[0] > res.score[1] ? 0 : 1);
    seen.again += st.log.filter(e => e.again).length;
    seen.capture += st.log.filter(e => e.captured).length;
    seen[res.winner === -1 ? 'draw' : 'win']++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      const html = render(v, ctx(seat, { sel: 0, selAt: v.moves }));
      assert.match(html, /mancala-board/);
      assert.equal(attrs(html, 'data-local').length + attrs(html, 'data-send-local').length, 0, '끝나면 누를 곳 없음');
    }
  }
  assert.ok(seen.again > 0 && seen.capture > 0 && seen.win > 0);
});

test('만칼라 화면: 구멍 고르기 → 미리보기 → 같은 구멍이나 [뿌리기]로 보냄, 지난 선택은 무시', () => {
  const s = G.create(seeded(7), 0);
  let v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.equal((html.match(/class="mancala-pit /g) || []).length, 12);
  assert.equal((html.match(/class="mancala-store /g) || []).length, 2);
  assert.deepEqual(attrs(html, 'data-local'), [0, 1, 2, 3, 4, 5].map(i => ({ sel: i, selAt: 0 })));
  assert.equal(attrs(html, 'data-send-local').length, 0); assert.doesNotMatch(html, /mancala-preview/);
  assert.match(html, /mancala-myturn/);
  const other = render(G.view(s, 1), ctx(1));
  assert.equal(attrs(other, 'data-local').length, 0); assert.match(other, /상대가 생각 중/);

  // 2번 구멍(4개) 고르면 창고에 끝나는 길 미리보기
  html = render(v, ctx(0, { sel: 2, selAt: 0 }));
  assert.match(html, /mancala-sel/); assert.match(html, /한 번 더!/); assert.match(html, /내 창고 \+1/);
  assert.equal((html.match(/mancala-pre-end/g) || []).length, 1);
  assert.equal((html.match(/class="mancala-plus"/g) || []).length, 4);
  const go = attrs(html, 'data-send-local');
  assert.deepEqual(go, [{ type: 'sow', pit: '$sel' }, { type: 'sow', pit: '$sel' }]);
  assert.match(html, /씨앗 4개 뿌리기/); assert.match(html, /다시 고르기/);
  // 잡기 미리보기
  const c = setup([1, 2, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 1, 0], 0);
  const ch = render(G.view(c, 0), ctx(0, { sel: 1, selAt: 0 }));
  assert.match(ch, /맞은편 5개와 함께 6개를 가져와요/); assert.match(ch, /mancala-pre-cap/);
  // 지난 차례 선택·없는 구멍·빈 구멍은 무시
  for (const local of [{ sel: 2, selAt: 3 }, { sel: 9, selAt: 0 }, { sel: '2', selAt: 0 }, { sel: null }]) {
    assert.doesNotMatch(render(v, ctx(0, local)), /mancala-preview/, JSON.stringify(local));
  }
  // 보내면 한 번 더 → 새 차례엔 미리보기 없음(selAt이 달라짐)
  ok(s, 0, fill(go[0], { sel: 2 }));
  v = G.view(s, 0);
  assert.equal(v.myTurn, true);
  assert.doesNotMatch(render(v, ctx(0, { sel: 3, selAt: 0 })), /mancala-preview/);
  html = render(v, ctx(0));
  assert.match(html, /mancala-from/); assert.equal((html.match(/mancala-path/g) || []).length, 4);
  assert.match(html, /내가 씨앗 4개를 뿌렸어요 · 창고에 끝나 한 번 더/);
  assert.match(html, /<details class="history"/);
  assert.equal(typeof render(v, { me: 0, meName: '<i>', oppName: '"', local: undefined }), 'string');
});
