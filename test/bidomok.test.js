// 입찰 오목: 제안·입찰·놓기 규칙, 입찰 금액 숨김, 승리·무승부, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G from '../js/games/bidomok.js';
import render from '../js/ui/board/bidomok.js';
import { fiveAt, emptyTriples } from '../js/games/omok-util.js';
import { shuffle } from '../js/games/util.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
/** HTML에서 data-send 행동들을 꺼낸다 */
const sends = html => [...html.matchAll(/data-send='([^']*)'/g)].map(m => JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')));

test('입찰 오목: 제안은 제안자만, 한 줄로 이어진 빈 칸 3개(순서 무관)', () => {
  const s = G.create(seeded(1), 0);
  no(s, 1, { type: 'propose', cells: [[0, 0], [0, 1], [0, 2]] }, '제안자 아님');
  no(s, 0, { type: 'bid', n: 3 }, '아직 입찰 단계 아님');
  no(s, 0, { type: 'pick', to: [0, 0] }, '아직 놓기 단계 아님');
  for (const cells of [undefined, 'x', [[0, 0], [0, 1]], [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [0, 0], [0, 1]], [[0, 0], [0, 1], [0, 3]],
    [[0, 0], [0, 1], [1, 1]], [[0, 0], [1, 2], [2, 4]], [[0, 7], [0, 8], [0, 9]], [[0, 0], [0, 1], [0, 1.5]], [[0, 0], [0, 1], null], [[0, 0], [0, 1], [0, 2, 3]]]) {
    no(s, 0, { type: 'propose', cells });
  }
  for (const bad of [null, 'x', {}, { type: 'zzz' }]) no(s, 0, bad);
  ok(s, 0, { type: 'propose', cells: [[2, 4], [0, 2], [1, 3]] });
  assert.deepEqual(s.cells, [[0, 2], [1, 3], [2, 4]], '방향 순서로 정렬');
  assert.equal(G.view(s, 0).stage, 'bid'); assert.deepEqual(G.view(s, 1).cells, [[0, 2], [1, 3], [2, 4]]);
  no(s, 0, { type: 'propose', cells: [[5, 5], [5, 6], [5, 7]] }, '이미 제안함');

  const t = G.create(seeded(2), 1);
  ok(t, 1, { type: 'propose', cells: [[2, 6], [0, 8], [1, 7]] });   // ↙ 대각선
  assert.deepEqual(t.cells, [[0, 8], [1, 7], [2, 6]]);
  const u = G.create(seeded(3), 0);
  u.board[3][4] = 1;
  no(u, 0, { type: 'propose', cells: [[3, 3], [3, 4], [3, 5]] }, '찬 칸 포함');
  ok(u, 0, { type: 'propose', cells: [[4, 4], [5, 4], [6, 4]] });   // 세로
});

test('입찰 오목: 입찰 금액은 공개 전까지 안 보이고, 많이 건 쪽이 내고 먼저 놓음', () => {
  const s = G.create(seeded(4), 0);
  ok(s, 0, { type: 'propose', cells: [[4, 2], [4, 3], [4, 4]] });
  let v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, true, '입찰은 둘 다 할 일');
  for (const n of [31, -1, 2.5, '3', null]) no(s, 0, { type: 'bid', n });
  ok(s, 0, { type: 'bid', n: 7 });
  no(s, 0, { type: 'bid', n: 1 }, '이미 걸었음');
  v0 = G.view(s, 0); v1 = G.view(s, 1);
  assert.equal(v0.myBid, 7); assert.equal(v0.oppBidDone, false); assert.equal(v0.myTurn, false);
  assert.equal(v1.myBid, null); assert.equal(v1.oppBidDone, true); assert.equal(v1.oppLeft, 30, '공개 전엔 점수도 안 빠짐');
  assert.deepEqual(v1.history, []);
  assert.ok(!Object.values(v1).includes(7), '상대 화면 어디에도 7이 없음');
  ok(s, 1, { type: 'bid', n: 3 });
  assert.deepEqual(s.pts, [23, 30]);
  v1 = G.view(s, 1);
  assert.equal(v1.stage, 'place'); assert.equal(v1.myTurn, false); assert.equal(v1.placeStep, 0);
  assert.deepEqual(v1.history[0], { round: 1, iProposed: false, mine: 3, opp: 7, first: 'opp', tie: false });
  no(s, 1, { type: 'pick', to: [4, 2] }, '먼저 놓는 건 많이 건 쪽');
  no(s, 0, { type: 'pick', to: [4, 5] }, '세 칸 밖');
  no(s, 0, { type: 'pick', to: [4] });
  ok(s, 0, { type: 'pick', to: [4, 3] });
  no(s, 0, { type: 'pick', to: [4, 2] }, '두 번 못 놓음');
  no(s, 1, { type: 'pick', to: [4, 3] }, '이미 찬 칸');
  assert.equal(G.view(s, 1).placeStep, 1);
  ok(s, 1, { type: 'pick', to: [4, 4] });
  // 다음 라운드: 제안자가 바뀌고 한 칸은 빈 채로
  assert.equal(s.board[4][2], null); assert.equal(s.board[4][3], 0); assert.equal(s.board[4][4], 1);
  const v = G.view(s, 1);
  assert.equal(v.stage, 'propose'); assert.equal(v.round, 2); assert.equal(v.iPropose, true); assert.equal(v.myTurn, true);
  assert.ok(v.triples.length > 0); assert.equal(G.view(s, 0).triples, null, '제안자 아니면 후보 목록 없음');
  assert.equal(v.board[4][3], 2); assert.equal(v.board[4][4], 1);
  assert.deepEqual(v.recent, [[4, 3], [4, 4]]);
  assert.equal(G.result(s), null);
});

test('입찰 오목: 같은 금액이면 아무도 안 내고 제안자가 아닌 쪽이 먼저', () => {
  const s = G.create(seeded(5), 1);
  ok(s, 1, { type: 'propose', cells: [[0, 0], [1, 0], [2, 0]] });
  ok(s, 1, { type: 'bid', n: 5 }); ok(s, 0, { type: 'bid', n: 5 });
  assert.deepEqual(s.pts, [30, 30]);
  assert.equal(G.view(s, 0).myTurn, true); assert.equal(G.view(s, 0).history[0].tie, true);
  ok(s, 0, { type: 'pick', to: [1, 0] });
  ok(s, 1, { type: 'pick', to: [0, 0] });
  // 점수를 다 쓰면 0만 걸 수 있음
  s.pts = [0, 30];
  ok(s, 0, { type: 'propose', cells: [[8, 0], [8, 1], [8, 2]] });
  no(s, 0, { type: 'bid', n: 1 }); ok(s, 0, { type: 'bid', n: 0 }); ok(s, 1, { type: 'bid', n: 0 });
  assert.equal(s.placer, 1, '같으면(0:0) 제안자가 아닌 쪽');
});

test('입찰 오목: 놓아서 내 돌 5개면 바로 승리, 끝나면 더 못 둠', () => {
  const s = G.create(seeded(6), 0);
  for (let c = 0; c < 4; c++) s.board[4][c] = 0;
  s.board[3][0] = 1; s.board[5][0] = 1;
  ok(s, 0, { type: 'propose', cells: [[4, 4], [4, 5], [4, 6]] });
  ok(s, 0, { type: 'bid', n: 10 }); ok(s, 1, { type: 'bid', n: 0 });
  ok(s, 0, { type: 'pick', to: [4, 4] });
  const r = G.result(s);
  assert.equal(r.winner, 0); assert.match(r.reason, /가로로 5개/);
  no(s, 1, { type: 'pick', to: [4, 5] }, '끝난 게임');
  const v = G.view(s, 1);
  assert.equal(v.over, true); assert.equal(v.stage, 'over'); assert.equal(v.myTurn, false);
  assert.deepEqual(v.line, [[4, 0], [4, 1], [4, 2], [4, 3], [4, 4]]);
  assert.equal(G.view(s, 0).myTurn, false);

  // 공짜로 놓는 두 번째 돌로도 이길 수 있음
  const t = G.create(seeded(7), 0);
  for (let r = 0; r < 4; r++) t.board[r][8] = 1;
  ok(t, 0, { type: 'propose', cells: [[4, 8], [4, 7], [4, 6]] });
  ok(t, 0, { type: 'bid', n: 3 }); ok(t, 1, { type: 'bid', n: 1 });
  ok(t, 0, { type: 'pick', to: [4, 6] }); ok(t, 1, { type: 'pick', to: [4, 8] });
  assert.equal(G.result(t).winner, 1); assert.match(G.result(t).reason, /세로로 5개/);
});

test('입찰 오목: 빈 칸 세 줄이 없어지면 무승부, 60라운드가 지나도 무승부', () => {
  const s = G.create(seeded(8), 0);
  // 5개가 안 이어지는 무늬로 채우고 (0,0)~(0,2)만 비움
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) s.board[r][c] = (c + 2 * r) % 4 < 2 ? 0 : 1;
  for (const c of [0, 1, 2]) s.board[0][c] = null;
  assert.equal(emptyTriples(s.board).length, 1);
  ok(s, 0, { type: 'propose', cells: [[0, 0], [0, 1], [0, 2]] });
  ok(s, 0, { type: 'bid', n: 2 }); ok(s, 1, { type: 'bid', n: 1 });
  ok(s, 0, { type: 'pick', to: [0, 0] }); ok(s, 1, { type: 'pick', to: [0, 1] });
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) assert.equal(fiveAt(s.board, r, c), null);
  assert.deepEqual(G.result(s), { winner: -1, reason: '빈 칸 세 개가 이어진 줄이 더 없어요.' });

  const t = G.create(seeded(9), 1);
  t.round = 60;
  ok(t, 1, { type: 'propose', cells: [[0, 0], [0, 1], [0, 2]] });
  ok(t, 1, { type: 'bid', n: 0 }); ok(t, 0, { type: 'bid', n: 0 });
  assert.equal(G.result(t), null);
  ok(t, 0, { type: 'pick', to: [0, 0] }); ok(t, 1, { type: 'pick', to: [0, 2] });
  assert.deepEqual(G.result(t), { winner: -1, reason: '60라운드가 지났어요.' });
  assert.equal(G.view(t, 0).round, 60);
});

test('입찰 오목: 상태를 JSON으로 저장·복원해도 이어서 둘 수 있음', () => {
  let s = G.create(seeded(10), 0);
  ok(s, 0, { type: 'propose', cells: [[1, 1], [2, 2], [3, 3]] });
  ok(s, 1, { type: 'bid', n: 4 });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'bid', n: 6 });
  ok(s, 0, { type: 'pick', to: [2, 2] });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'pick', to: [3, 3] });
  assert.deepEqual(s.pts, [24, 30]); assert.equal(s.round, 2);
});

/** 화면 데이터만 보고 둘 수 있는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'propose') return { type: 'propose', cells: shuffle(pick(rng, v.triples), rng) };
  if (v.stage === 'bid') return { type: 'bid', n: rng() < 0.3 ? 0 : Math.floor(rng() * (Math.min(v.myLeft, 8) + 1)) };
  if (v.stage === 'place') return { type: 'pick', to: pick(rng, v.cells.filter(([r, c]) => v.board[r][c] === 0)) };
  return null;
}
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.3 && v.triples) { const t = pick(rng, v.triples); return { a: rng() < 0.5 ? t[0] : t[2], ar: v.round }; }
  if (x < 0.4) return { a: [0, 0], ar: v.round - 1 };
  if (x < 0.5) return { a: 'x', bid: 'y' };
  if (x < 0.7) return { bid: Math.floor(rng() * 50) - 10 };
  return {};
}

test('입찰 오목: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(47);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { win: 0, draw: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 1000, '끝나지 않음');
      if (steps % 23 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        assert.equal(typeof render(v, ctx(seat, randomLocal(v, rng))), 'string');
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const w = room.result.winner;
    assert.ok([0, 1, -1].includes(w)); assert.equal(typeof room.result.reason, 'string');
    ends[w === -1 ? 'draw' : 'win']++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.ok(v.myLeft >= 0 && v.oppLeft >= 0);
      assert.match(render(v, ctx(seat)), /bidomok-board/);
    }
  }
  assert.ok(ends.win > 0, '무작위로도 가끔은 5목이 나와야');
});

test('입찰 오목 화면: 제안(끝 칸 → 반대쪽 끝 누르면 전송), 입찰, 놓기, 끝', () => {
  const s = G.create(seeded(11), 0);
  let v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.equal((html.match(/class="bidomok-cell/g) || []).length, 81);
  assert.match(html, /bidomok-can/); assert.equal(sends(html).length, 0, '첫 칸 고르기 전엔 바로 보내는 칸 없음');
  assert.doesNotMatch(render(G.view(s, 1), ctx(1)), /bidomok-can/, '제안자 아니면 누를 칸 없음');
  // 끝 칸 (0,0) 고름 → 반대쪽 끝 후보 3개((0,2)·(2,0)·(2,2))
  html = render(v, ctx(0, { a: [0, 0], ar: 1 }));
  const props = sends(html);
  assert.equal(props.length, 3); assert.match(html, /bidomok-sel/); assert.match(html, /다시 고르기/);
  for (const a of props) assert.equal(a.type, 'propose');
  assert.deepEqual(props.map(a => a.cells[2]).sort(), [[0, 2], [2, 0], [2, 2]].sort());
  assert.equal(sends(render(v, ctx(0, { a: [0, 0], ar: 0 }))).length, 0, '지난 라운드에 고른 칸은 무시');
  assert.equal(sends(render(v, ctx(0, { a: 'zz', ar: 1 }))).length, 0);
  // 화면이 보내는 제안을 그대로 받아 줌
  ok(s, 0, props.find(a => a.cells[2][0] === 2 && a.cells[2][1] === 2));
  // 입찰
  v = G.view(s, 0);
  html = render(v, ctx(0, { bid: 99 }));
  assert.match(html, /bidomok-prop/); assert.match(html, /30점 걸기/, '남은 점수로 잘림'); assert.match(html, /−10/);
  assert.deepEqual(sends(html), [{ type: 'bid', n: 30 }]);
  ok(s, 0, { type: 'bid', n: 2 });
  html = render(G.view(s, 0), ctx(0));
  assert.match(html, /2점 걸었어요/); assert.doesNotMatch(html, /걸기<\/button>/);
  assert.match(render(G.view(s, 1), ctx(1)), /상대는 걸었어요/);
  ok(s, 1, { type: 'bid', n: 5 });
  // 놓기: 상대(1)가 먼저
  html = render(G.view(s, 1), ctx(1));
  assert.deepEqual(sends(html).map(a => a.to), [[0, 0], [1, 1], [2, 2]]);
  assert.match(html, /1라운드 입찰: 나 5 · 상대 2/);
  assert.equal(sends(render(G.view(s, 0), ctx(0))).length, 0);
  ok(s, 1, { type: 'pick', to: [1, 1] });
  assert.deepEqual(sends(render(G.view(s, 0), ctx(0))).map(a => a.to), [[0, 0], [2, 2]]);
  ok(s, 0, { type: 'pick', to: [0, 0] });
  // 끝난 화면
  for (let c = 4; c < 8; c++) s.board[8][c] = 1;
  ok(s, 1, { type: 'propose', cells: [[8, 8], [7, 8], [6, 8]] });
  ok(s, 0, { type: 'bid', n: 0 }); ok(s, 1, { type: 'bid', n: 1 });
  ok(s, 1, { type: 'pick', to: [8, 8] });
  html = render(G.view(s, 0), ctx(0, { a: [3, 3], ar: 2, bid: 5 }));
  assert.match(html, /bidomok-win/); assert.equal(sends(html).length, 0); assert.match(html, /이긴 줄/);
});
