// 열두 칸 장기: 움직임·잡기·후·내려놓기·승리 판정 + 무작위로 끝까지 30판 + 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G from '../js/games/janggi12.js';
import render from '../js/ui/board/janggi12.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const P = (o, p) => ({ o, p });
const empty = () => Array.from({ length: 4 }, () => [null, null, null]);
/** 빈 판에 말을 놓은 상태 */
function setup(pieces, turn = 0, hands = [[], []]) {
  const s = G.create(Math.random, turn);
  s.board = empty();
  for (const [r, c, o, p] of pieces) s.board[r][c] = P(o, p);
  s.hands = hands;
  return s;
}

test('처음 배치: 자리 0은 아래 [상 왕 장] + 자, 자리 1은 점대칭', () => {
  const s = G.create(Math.random, 1);
  assert.deepEqual(s.board[3].map(p => p.p), ['sang', 'wang', 'jang']);
  assert.ok(s.board[3].every(p => p.o === 0));
  assert.deepEqual(s.board[2][1], P(0, 'ja'));
  assert.deepEqual(s.board[0].map(p => p.p), ['jang', 'wang', 'sang']);
  assert.deepEqual(s.board[1][1], P(1, 'ja'));
  assert.equal(s.turn, 1);
});

test('잘못된 행동은 던지지 않고 거절', () => {
  const s = G.create(Math.random, 0);
  assert.equal(G.act(s, 1, { type: 'move', from: [1, 1], to: [2, 1] }).ok, false, '차례 아님');
  for (const bad of [{ type: 'move' }, { type: 'move', from: [2, 1], to: [1] }, { type: 'move', from: [2.5, 1], to: [1, 1] },
    { type: 'move', from: [9, 9], to: [1, 1] }, { type: 'move', from: '2,1', to: [1, 1] }, { type: 'drop', piece: 'ja', to: [1, 0] },
    { type: 'drop', piece: 'wang', to: [1, 0] }, { type: 'drop', piece: {}, to: [1, 0] }, { type: 'jump' }, null]) {
    assert.equal(G.act(s, 0, bad).ok, false, JSON.stringify(bad));
  }
  assert.equal(G.act(s, 0, { type: 'move', from: [2, 1], to: [2, 0] }).ok, false, '자는 옆으로 못 감');
  assert.equal(G.act(s, 0, { type: 'move', from: [3, 0], to: [3, 1] }).ok, false, '상은 옆으로 못 감 + 내 말');
  assert.equal(G.act(s, 0, { type: 'move', from: [3, 1], to: [2, 1] }).ok, false, '내 말 위로 못 감');
  assert.equal(G.act(s, 0, { type: 'move', from: [1, 1], to: [2, 1] }).ok, false, '상대 말은 못 움직임');
  assert.equal(s.ply, 0);
});

test('잡으면 손으로, 손에 든 말 내려놓기(상대 끝줄 금지)', () => {
  const s = G.create(Math.random, 0);
  assert.ok(G.act(s, 0, { type: 'move', from: [2, 1], to: [1, 1] }).ok);   // 자가 상대 자를 잡음
  assert.deepEqual(s.hands[0], ['ja']);
  assert.deepEqual(s.board[1][1], P(0, 'ja'));
  assert.equal(s.turn, 1);
  assert.ok(G.act(s, 1, { type: 'move', from: [0, 0], to: [1, 0] }).ok);   // 상대 장 전진
  assert.equal(G.act(s, 0, { type: 'drop', piece: 'ja', to: [0, 0] }).ok, false, '상대 끝줄');
  assert.equal(G.act(s, 0, { type: 'drop', piece: 'ja', to: [1, 0] }).ok, false, '빈 칸 아님');
  assert.equal(G.act(s, 0, { type: 'drop', piece: 'sang', to: [2, 0] }).ok, false, '손에 없음');
  assert.ok(G.act(s, 0, { type: 'drop', piece: 'ja', to: [2, 0] }).ok);
  assert.deepEqual(s.hands[0], []);
  assert.deepEqual(s.board[2][0], P(0, 'ja'));
  assert.equal(s.last.type, 'drop');
});

test('자가 끝줄에 닿으면 후, 후를 잡으면 자로 돌아옴, 후는 뒤쪽 대각선만 못 감', () => {
  const s = setup([[3, 1, 0, 'wang'], [0, 1, 1, 'wang'], [1, 0, 0, 'ja'], [3, 2, 1, 'jang']]);
  assert.ok(G.act(s, 0, { type: 'move', from: [1, 0], to: [0, 0] }).ok);
  assert.equal(s.board[0][0].p, 'hu');
  assert.equal(s.last.promo, true);
  // 자리 1 장을 아무 데나 → 자리 0 후 움직임 검사
  assert.ok(G.act(s, 1, { type: 'move', from: [3, 2], to: [2, 2] }).ok);
  const v = G.view(s, 0), hu = v.moves.find(m => m.from[0] === 0 && m.from[1] === 0);
  // (0,0) 후: 앞·앞쪽 대각선은 판 밖, 뒤(1,0), 옆(0,1)=상대 왕(잡기)
  assert.deepEqual(hu.to.map(String).sort(), ['0,1', '1,0']);
});

test('후 움직임 방향과 잡은 후는 자로 손에', () => {
  // 자리 0 후가 가운데(1,1): 갈 수 있는 곳 = 상하좌우 + 앞쪽 대각선 (0,0),(0,2)(상대 왕 잡기). 뒤쪽 대각선 (2,0),(2,2) 불가
  const s = setup([[3, 1, 0, 'wang'], [0, 2, 1, 'wang'], [1, 1, 0, 'hu']]);
  const mv = G.view(s, 0).moves.find(m => m.from[0] === 1 && m.from[1] === 1);
  assert.deepEqual(mv.to.map(String).sort(), ['0,0', '0,1', '0,2', '1,0', '1,2', '2,1']);
  // 자리 1 후가 (2,1): 앞 = 아래. 앞쪽 대각선 (3,0),(3,2), 뒤쪽 대각선 (1,0),(1,2) 불가
  const t = setup([[0, 0, 0, 'wang'], [0, 2, 1, 'wang'], [2, 1, 1, 'hu'], [3, 0, 0, 'jang']], 1);
  const mv1 = G.view(t, 1).moves.find(m => m.from[0] === 2 && m.from[1] === 1);
  assert.deepEqual(mv1.to.map(String).sort(), ['1,1', '2,0', '2,2', '3,0', '3,1', '3,2'].sort());
  assert.ok(G.act(t, 1, { type: 'move', from: [2, 1], to: [3, 0] }).ok);   // 장 잡기
  assert.deepEqual(t.hands[1], ['jang']);
  // 자리 0이 후를 잡으면 자로
  const u = setup([[3, 1, 0, 'wang'], [0, 2, 1, 'wang'], [2, 1, 1, 'hu']]);
  assert.ok(G.act(u, 0, { type: 'move', from: [3, 1], to: [2, 1] }).ok);
  assert.deepEqual(u.hands[0], ['ja']);
});

test('왕을 잡으면 바로 승리', () => {
  const s = setup([[3, 1, 0, 'wang'], [2, 1, 1, 'wang'], [3, 2, 1, 'jang']]);
  assert.ok(G.act(s, 0, { type: 'move', from: [3, 1], to: [2, 1] }).ok);
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: 0, reason: s.reason });
  assert.equal(G.act(s, 1, { type: 'move', from: [3, 2], to: [3, 1] }).ok, false, '끝난 뒤엔 못 둠');
});

test('왕이 상대 끝줄에 들어가 한 차례 버티면 승리, 그 차례에 잡히면 패배', () => {
  // 버티기: 자리 0 왕이 (0,0)으로 들어감 → 자리 1이 다른 수 → 자리 0 승
  const s = setup([[1, 0, 0, 'wang'], [2, 2, 1, 'wang'], [3, 0, 1, 'jang']]);
  assert.ok(G.act(s, 0, { type: 'move', from: [1, 0], to: [0, 0] }).ok);
  assert.equal(s.over, false);
  assert.equal(G.view(s, 1).oppKingIn, true);
  assert.equal(G.view(s, 0).myKingIn, true);
  assert.ok(G.act(s, 1, { type: 'move', from: [3, 0], to: [2, 0] }).ok);
  assert.equal(s.over, true); assert.equal(G.result(s).winner, 0);
  // 잡힘: 자리 1 장이 (0,1)에서 (0,0) 왕을 잡음
  const t = setup([[1, 0, 0, 'wang'], [2, 2, 1, 'wang'], [0, 1, 1, 'jang']]);
  assert.ok(G.act(t, 0, { type: 'move', from: [1, 0], to: [0, 0] }).ok);
  assert.ok(G.act(t, 1, { type: 'move', from: [0, 1], to: [0, 0] }).ok);
  assert.equal(t.over, true); assert.equal(G.result(t).winner, 1);
});

test('합 150수가 지나면 무승부', () => {
  const s = G.create(Math.random, 0);
  s.ply = 149;
  assert.ok(G.act(s, 0, { type: 'move', from: [3, 2], to: [2, 2] }).ok);
  assert.equal(s.over, true);
  assert.equal(G.result(s).winner, -1);
});

test('화면 데이터: 내 차례일 때만 둘 수 있는 수, 내 말 표시, 상태는 JSON으로 저장 가능', () => {
  const s = G.create(Math.random, 0);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false);
  assert.ok(v0.moves.length > 0); assert.deepEqual(v1.moves, []); assert.deepEqual(v1.drops, []);
  assert.equal(v0.board[3][1].mine, true); assert.equal(v1.board[3][1].mine, false);
  assert.equal(v0.flip, false); assert.equal(v1.flip, true);
  assert.equal(v0.result, undefined); assert.equal(G.result(s), null);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

/** 화면 데이터만 보고 고르는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.myHand.length && v.drops.length && (rng() < 0.25 || !v.moves.length)) return { type: 'drop', piece: pick(rng, v.myHand), to: pick(rng, v.drops) };
  const m = pick(rng, v.moves);
  return { type: 'move', from: m.from, to: pick(rng, m.to) };
}

test('무작위로 끝까지 30판(예외·멈춤 없음, 새로고침 복원 흉내)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 목록 연결 전에도 방으로 돌려 보기
  const rng = seeded(12);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const reasons = {};
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps <= 200, '끝나지 않음');
      room.state = JSON.parse(JSON.stringify(room.state));   // 방장 새로고침처럼 JSON으로 되살려도 이어서
      let moved = false;
      for (const seat of [0, 1]) {
        const a = randomAction(views[seat].game, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없음 ${JSON.stringify(views[0].game).slice(0, 300)}`);
      for (const seat of [0, 1]) assert.equal(typeof render(views[seat].game, { me: seat, meName: 'A', oppName: 'B', local: {} }), 'string');
    }
    assert.equal(room.phase, 'over');
    assert.ok([0, 1, -1].includes(room.result.winner));
    reasons[room.result.reason] = (reasons[room.result.reason] || 0) + 1;
  }
  assert.ok(Object.keys(reasons).length >= 2, `끝나는 방식이 다양해야 함 ${JSON.stringify(reasons)}`);
});

test('화면: 말 고르기·손에 든 말 고르기·끝난 판·엉뚱한 화면 상태에서도 문자열', () => {
  const s = G.create(Math.random, 0);
  const c = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
  const h0 = render(G.view(s, 0), c(0));
  assert.match(h0, /janggi12-board/);
  assert.equal((h0.match(/janggi12-cell/g) || []).length, 12);
  assert.match(h0, /class="janggi12-cell[^"]*pick/);
  const h0sel = render(G.view(s, 0), c(0, { from: [2, 1] }));
  assert.match(h0sel, /data-send-local=/);
  assert.match(h0sel, /&quot;\$from&quot;/);
  // 자리 1 화면은 뒤집혀서 첫 칸이 자리 1 쪽(3행 2열 = 자리 0의 장)
  const h1 = render(G.view(s, 1), c(1, { from: [9, 9], drop: 'wang' }));
  assert.match(h1, /^[\s\S]*?janggi12-cell[^>]*><span class="janggi12-pc op jang/);
  // 손에 든 말 고르기
  G.act(s, 0, { type: 'move', from: [2, 1], to: [1, 1] });
  G.act(s, 1, { type: 'move', from: [0, 0], to: [1, 0] });
  const hd = render(G.view(s, 0), c(0, { drop: 'ja' }));
  assert.match(hd, /&quot;\$drop&quot;/);
  // 끝난 판
  s.over = true; s.winner = 0; s.reason = '왕을 잡아서 끝났어요.'; s.turn = null;
  const ho = render(G.view(s, 1), c(1, { from: [2, 1] }));
  assert.ok(!/data-send/.test(ho));
  assert.match(ho, /왕을 잡아서/);
});
