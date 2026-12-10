// 기억 오목: 규칙(합법·불법 수, 5목 판정, 엿보기, 무승부), 숨김 정보, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G from '../js/games/blindomok.js';
import render from '../js/ui/board/blindomok.js';
import { stonesOf, fiveAt } from '../js/games/omok-util.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const emptiesOf = v => v.board.flatMap((row, r) => row.map((x, c) => (x === 0 ? [r, c] : null))).filter(Boolean);
/** 번갈아 두기: moves = [[r,c], ...], first부터 */
function play(s, first, moves) {
  let seat = first;
  for (const m of moves) { const r = G.act(s, seat, { type: 'place', to: m }); assert.ok(r.ok, `${JSON.stringify(m)}: ${r.error}`); seat = 1 - seat; }
}

test('기억 오목: 차례·빈 칸만, 이상한 입력은 던지지 않고 거절', () => {
  const s = G.create(seeded(1), 0);
  assert.equal(G.act(s, 1, { type: 'place', to: [4, 4] }).ok, false, '차례 아님');
  for (const bad of [null, 'x', {}, { type: 'place' }, { type: 'place', to: [9, 0] }, { type: 'place', to: [-1, 2] }, { type: 'place', to: [1.5, 2] },
    { type: 'place', to: [1, 2, 3] }, { type: 'place', to: '4,4' }, { type: 'place', to: { 0: 1, 1: 1, length: 2 } }, { type: 'zzz' }]) {
    const r = G.act(s, 0, bad);
    assert.equal(r.ok, false, JSON.stringify(bad)); assert.equal(typeof r.error, 'string');
  }
  assert.ok(G.act(s, 0, { type: 'place', to: [4, 4] }).ok);
  assert.equal(G.act(s, 1, { type: 'place', to: [4, 4] }).ok, false, '이미 찬 칸');
  assert.ok(G.act(s, 1, { type: 'place', to: [4, 5] }).ok);
  assert.equal(G.result(s), null);
});

test('기억 오목: 누구 돌인지는 안 보이고, 방금 놓은 자리만 표시', () => {
  const s = G.create(seeded(2), 0);
  play(s, 0, [[0, 0], [8, 8], [1, 1], [7, 7]]);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.deepEqual(v0.board, v1.board, '두 사람에게 같은 판');
  assert.equal(v0.board[0][0], 1); assert.equal(v0.board[8][8], 1); assert.equal(v0.board[4][4], 0);
  for (const v of [v0, v1]) { assert.equal(v.mine, null); assert.equal(v.opp, null); assert.equal(v.line, null); }
  assert.deepEqual(v0.myLast, [1, 1]); assert.deepEqual(v0.oppLast, [7, 7]);
  assert.deepEqual(v1.myLast, [7, 7]); assert.deepEqual(v1.oppLast, [1, 1]);
  // 판에는 찼다(1)·비었다(0)만
  for (const v of [v0, v1]) assert.ok(v.board.flat().every(x => x === 0 || x === 1));
});

test('기억 오목: 엿보기 3번, 내 차례에만, 다음 돌을 놓을 때까지 내 돌만 보임', () => {
  const s = G.create(seeded(3), 0);
  play(s, 0, [[0, 0], [8, 8], [1, 1], [7, 7]]);
  assert.equal(G.act(s, 1, { type: 'peek' }).ok, false, '내 차례 아님');
  assert.ok(G.act(s, 0, { type: 'peek' }).ok);
  assert.equal(G.act(s, 0, { type: 'peek' }).ok, false, '이미 엿보는 중');
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.peeking, true); assert.deepEqual(v0.mine, [[0, 0], [1, 1]]); assert.equal(v0.opp, null);
  assert.equal(v0.peeksLeft, 2); assert.equal(v1.oppPeeksLeft, 2);
  assert.equal(v1.mine, null); assert.equal(v1.peeking, false); assert.equal(v1.opp, null);
  assert.ok(G.act(s, 0, { type: 'place', to: [2, 2] }).ok);
  assert.equal(G.view(s, 0).mine, null, '놓으면 다시 가려짐'); assert.equal(G.view(s, 0).peeking, false);
  // 남은 2번도 쓰고 나면 더는 못 씀
  assert.ok(G.act(s, 1, { type: 'place', to: [6, 6] }).ok);
  assert.ok(G.act(s, 0, { type: 'peek' }).ok); assert.ok(G.act(s, 0, { type: 'place', to: [3, 7] }).ok);
  assert.ok(G.act(s, 1, { type: 'place', to: [5, 0] }).ok);
  assert.ok(G.act(s, 0, { type: 'peek' }).ok); assert.ok(G.act(s, 0, { type: 'place', to: [3, 8] }).ok);
  assert.ok(G.act(s, 1, { type: 'place', to: [5, 1] }).ok);
  assert.equal(G.view(s, 0).peeksLeft, 0);
  assert.equal(G.act(s, 0, { type: 'peek' }).ok, false, '다 씀');
});

test('기억 오목: 내 돌 5개 이어지면 바로 승리(상대 돌은 안 셈), 6개도 승리, 끝나면 공개', () => {
  const s = G.create(seeded(4), 0);
  // 0: (0,0)~(0,3), 1: (1,0)~(1,3) → 0이 (0,4)
  play(s, 0, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3], [1, 3]]);
  assert.equal(G.result(s), null);
  assert.ok(G.act(s, 0, { type: 'place', to: [0, 4] }).ok);
  const res = G.result(s);
  assert.equal(res.winner, 0); assert.match(res.reason, /가로로 5개/);
  assert.equal(G.act(s, 1, { type: 'place', to: [1, 4] }).ok, false, '끝난 게임');
  const v1 = G.view(s, 1);
  assert.equal(v1.over, true); assert.equal(v1.myTurn, false);
  assert.equal(v1.opp.length, 5); assert.equal(v1.mine.length, 4);
  assert.deepEqual(v1.line, [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]);

  // 섞인 줄은 안 됨: 0 0 0 1 0 0 → 승리 아님
  const t = G.create(seeded(5), 1);
  play(t, 1, [[5, 3], [5, 0], [8, 0], [5, 1], [8, 1], [5, 2], [8, 8], [5, 4], [7, 8], [5, 5]]);
  assert.equal(G.result(t), null, '상대 돌이 끼면 5목 아님');
  // 6목: 사이를 채우면 6개 줄
  const u = G.create(seeded(6), 0);
  play(u, 0, [[3, 0], [8, 0], [3, 1], [8, 1], [3, 2], [8, 3], [3, 4], [8, 4], [3, 5], [7, 7]]);
  assert.equal(G.result(u), null);
  assert.ok(G.act(u, 0, { type: 'place', to: [3, 3] }).ok);
  assert.equal(G.result(u).winner, 0); assert.equal(u.line.length, 6);
  // 대각선
  const d = G.create(seeded(7), 1);
  play(d, 1, [[0, 8], [0, 0], [1, 7], [0, 1], [2, 6], [0, 2], [3, 5], [8, 8], [4, 4]]);
  assert.equal(G.result(d).winner, 1); assert.match(G.result(d).reason, /대각선으로/);
});

test('기억 오목: 판이 다 차면 무승부', () => {
  const s = G.create(seeded(8), 0);
  // 어느 방향으로도 5개가 안 이어지는 무늬로 80칸을 채우고 (8,8)만 비움
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) s.board[r][c] = (c + 2 * r) % 4 < 2 ? 0 : 1;
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) assert.equal(fiveAt(s.board, r, c), null);
  const who = s.board[8][8]; s.board[8][8] = null; s.moves = 80; s.turn = who;
  assert.ok(G.act(s, who, { type: 'place', to: [8, 8] }).ok);
  assert.deepEqual(G.result(s), { winner: -1, reason: '판이 다 찼어요.' });
  assert.equal(G.view(s, 0).mine.length + G.view(s, 0).opp.length, 81);
});

test('기억 오목: 상태를 JSON으로 저장·복원해도 이어서 둘 수 있음', () => {
  let s = G.create(seeded(9), 0);
  play(s, 0, [[4, 4], [4, 5]]);
  assert.ok(G.act(s, 0, { type: 'peek' }).ok);
  s = JSON.parse(JSON.stringify(s));
  assert.deepEqual(G.view(s, 0).mine, [[4, 4]]);
  assert.ok(G.act(s, 0, { type: 'place', to: [3, 3] }).ok);
  assert.deepEqual(stonesOf(s.board, 0), [[3, 3], [4, 4]]);
});

/** 화면 데이터만 보고 둘 수 있는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (!v.peeking && v.peeksLeft > 0 && rng() < 0.08) return { type: 'peek' };
  return { type: 'place', to: pick(rng, emptiesOf(v)) };
}

test('기억 오목: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(31);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const wins = [0, 0, 0];
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 400, '끝나지 않음');
      if (steps % 17 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        const html = render(v, ctx(seat, rng() < 0.5 ? { sel: pick(rng, [[0, 0], [4, 4], [8, 8], 'x', null]) } : {}));
        assert.equal(typeof html, 'string');
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, '아무도 둘 수 없는 상태');
    }
    assert.equal(room.phase, 'over');
    const w = room.result.winner;
    assert.ok([0, 1, -1].includes(w));
    wins[w === -1 ? 2 : w]++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.mine.length + v.opp.length, v.moves, '끝나면 모든 돌 공개');
      assert.match(render(v, ctx(seat)), /blindomok-board/);
    }
  }
  assert.ok(wins[0] + wins[1] > 0, '무작위로도 가끔은 5목이 나와야');
});

test('기억 오목 화면: 여러 상태에서 문자열, 고른 칸·엿보기·끝 표시', () => {
  const s = G.create(seeded(10), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="blindomok-cell/g) || []).length, 81);
  assert.match(html, /blindomok-can/); assert.match(html, /엿보기/);
  assert.doesNotMatch(render(G.view(s, 1), ctx(1)), /blindomok-can/, '내 차례 아니면 누를 칸 없음');
  // 고른 칸 → 한 번 더 누르면 바로 보내기 + 두기 버튼
  html = render(G.view(s, 0), ctx(0, { sel: [2, 3] }));
  assert.match(html, /blindomok-ghost/); assert.match(html, /여기 두기/);
  assert.ok(html.includes(`data-send='{&quot;type&quot;:&quot;place&quot;,&quot;to&quot;:[2,3]}'`));
  // 이미 찬 칸을 고른 local은 무시
  play(s, 0, [[2, 3], [5, 5]]);
  html = render(G.view(s, 0), ctx(0, { sel: [2, 3] }));
  assert.doesNotMatch(html, /blindomok-ghost/); assert.doesNotMatch(html, /여기 두기/);
  assert.match(html, /blindomok-lastme/); assert.match(html, /blindomok-lastopp/);
  assert.doesNotMatch(html, /blindomok-mine"/, '엿보기 전엔 내 돌도 회색');
  G.act(s, 0, { type: 'peek' });
  html = render(G.view(s, 0), ctx(0, { sel: 'zz' }));
  assert.match(html, /blindomok-stone blindomok-mine/); assert.doesNotMatch(html, /blindomok-stone blindomok-opp/);
  // 끝
  play(s, 0, [[0, 0], [8, 0], [0, 1], [8, 1], [0, 2], [8, 2], [0, 3], [7, 7], [0, 4]]);
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /blindomok-win/); assert.match(html, /blindomok-stone blindomok-opp/); assert.match(html, /이긴 줄/);
});
