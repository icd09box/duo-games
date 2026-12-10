// 거울 레이저: 빛 경로(거울 네 방향·방패·뒷면·레이저·무한 반사) + 행동 검증·승패 + 무작위로 끝까지 30판 + 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { N, START, MAX_PLY, trace, fire, bounce, actionsOf, applyAction, play, startBoard } from '../js/games/laser.js';
import render from '../js/ui/board/laser.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const empty = () => Array.from({ length: N }, () => Array(N).fill(null));
/** 판 만들기: [행, 열, 주인, 종류, 방향] */
function boardOf(pieces) {
  const b = empty();
  for (const [r, c, o, k, d = 0] of pieces) b[r][c] = { o, k, d };
  return b;
}
/** 그 판으로 게임 상태 만들기 */
function setup(pieces, turn = 0) {
  const s = G.create(Math.random, turn);
  s.board = boardOf(pieces);
  return s;
}
const allActions = (board, seat) => actionsOf(board, seat).flatMap(x => [
  ...x.to.map(t => ({ type: 'move', from: x.at, to: t })),
  ...x.rot.map(d => ({ type: 'rotate', at: x.at, dir: d })),
]);
const pos = shot => shot.cells.map(([r, c]) => `${r},${c}`);
// 두 레이저만 둔 기본 판(자리 0 왼쪽 아래 위로, 자리 1 오른쪽 위 아래로)
const LASERS = [[6, 0, 0, 'laser', 0], [0, 6, 1, 'laser', 2]];

test('처음 배치: 각자 레이저1·왕1·거울4·방패2, 자리 1은 180° 돌린 배치, 처음 빛은 둘 다 판 밖으로', () => {
  const s = G.create(Math.random, 1);
  assert.equal(s.turn, 1);
  for (const seat of [0, 1]) {
    const kinds = s.board.flat().filter(p => p && p.o === seat).map(p => p.k).sort();
    assert.deepEqual(kinds, ['king', 'laser', 'mirror', 'mirror', 'mirror', 'mirror', 'shield', 'shield']);
  }
  assert.deepEqual(s.board[6][0], { o: 0, k: 'laser', d: 0 });
  assert.deepEqual(s.board[0][6], { o: 1, k: 'laser', d: 2 });
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const a = s.board[r][c], b = s.board[N - 1 - r][N - 1 - c];
    assert.equal(!!a, !!b, `${r},${c} 대칭`);
    if (!a) continue;
    assert.equal(a.k, b.k); assert.equal(a.o, 1 - b.o);
    if (a.k !== 'king') assert.equal(b.d, (a.d + 2) % 4, `${r},${c} 방향 180°`);
  }
  assert.equal(START.length, 8);
  assert.equal(fire(s.board, 0).end, 'out');
  assert.equal(fire(s.board, 1).end, 'out');
});

test('첫 수로는 어느 왕도 맞힐 수 없음(어느 쪽이 먼저 해도)', () => {
  for (const first of [0, 1]) {
    const base = G.create(Math.random, first);
    const acts = allActions(base.board, first);
    assert.ok(acts.length > 20);
    for (const a of acts) {
      const s = G.create(Math.random, first);
      assert.ok(G.act(s, first, a).ok, JSON.stringify(a));
      assert.equal(s.over, false, `첫 수 ${JSON.stringify(a)}로 끝남`);
    }
  }
});

test('꺾는 거울: 네 방향 × 네 변(거울 면 두 변은 90° 꺾임, 뒤쪽 두 변은 잡힘)', () => {
  // 들어온 변 → 나가는 변(-1 = 잡힘). 방향: 0 위 · 1 오른쪽 · 2 아래 · 3 왼쪽
  const expect = {
    0: [1, 0, -1, -1],   // 거울 면이 위·오른쪽: 위로 들어오면 오른쪽으로, 오른쪽으로 들어오면 위로
    1: [-1, 2, 1, -1],   // 오른쪽·아래
    2: [-1, -1, 3, 2],   // 아래·왼쪽
    3: [3, -1, -1, 0],   // 왼쪽·위
  };
  for (let d = 0; d < 4; d++) for (let side = 0; side < 4; side++) {
    assert.equal(bounce({ o: 0, k: 'mirror', d }, side), expect[d][side], `거울 ${d}, 변 ${side}`);
    // 실제 빛: 가운데(3,3) 거울로 side 변 바깥 칸에서 쏜다
    const b = boardOf([[3, 3, 1, 'mirror', d]]);
    const from = [3 + [-1, 0, 1, 0][side], 3 + [0, 1, 0, -1][side]];
    const shot = trace(b, from, (side + 2) % 4);
    if (expect[d][side] < 0) {
      assert.equal(shot.end, 'cap');
      assert.deepEqual(shot.hit, { at: [3, 3], k: 'mirror', o: 1, cap: true });
    } else {
      const out = expect[d][side];
      assert.equal(shot.end, 'out');
      assert.deepEqual(shot.cells[1], [3, 3, side, out]);
      assert.deepEqual(shot.cells[2].slice(0, 2), [3 + [-1, 0, 1, 0][out], 3 + [0, 1, 0, -1][out]], '꺾인 쪽으로 계속');
      assert.equal(shot.hit, null);
    }
  }
});

test('되받는 방패: 거울 면으로 들어온 빛은 왔던 길로 되돌아가고, 나머지 세 변은 잡힘', () => {
  for (let d = 0; d < 4; d++) for (let side = 0; side < 4; side++) assert.equal(bounce({ o: 0, k: 'shield', d }, side), side === d ? side : -1);
  // 자리 0 레이저가 오른쪽으로 쏘고 (6,3) 방패가 왼쪽 면으로 받음 → 되돌아와 레이저에 막힘(아무것도 안 잡힘)
  const b = boardOf([[6, 0, 0, 'laser', 1], [6, 3, 1, 'shield', 3], [0, 6, 1, 'laser', 2]]);
  const shot = fire(b, 0);
  assert.deepEqual(pos(shot), ['6,0', '6,1', '6,2', '6,3', '6,2', '6,1', '6,0']);
  assert.deepEqual(shot.cells[3], [6, 3, 3, 3]);
  assert.equal(shot.end, 'stop');
  assert.deepEqual(shot.hit, { at: [6, 0], k: 'laser', o: 0, cap: false });
  // 레이저 없는 칸에서 쏘면 되돌아와 판 밖으로
  const t = trace(boardOf([[3, 5, 0, 'shield', 3]]), [3, 1], 1);
  assert.deepEqual(pos(t), ['3,1', '3,2', '3,3', '3,4', '3,5', '3,4', '3,3', '3,2', '3,1', '3,0']);
  assert.equal(t.end, 'out');
  // 방패 옆면으로 맞으면 잡힘
  const u = fire(boardOf([[6, 0, 0, 'laser', 1], [6, 3, 1, 'shield', 0], [0, 6, 1, 'laser', 2]]), 0);
  assert.equal(u.end, 'cap');
  assert.deepEqual(u.hit, { at: [6, 3], k: 'shield', o: 1, cap: true });
});

test('거울 여러 개를 거쳐 꺾이는 경로', () => {
  // (6,0) 레이저 오른쪽 → (6,2) 거울(왼쪽·위)로 위 → (2,2) 거울(아래·오른쪽)로 오른쪽 → (2,5) 상대 왕
  const b = boardOf([...LASERS, [6, 2, 0, 'mirror', 3], [2, 2, 1, 'mirror', 1], [2, 5, 1, 'king']]);
  b[6][0].d = 1;
  const shot = fire(b, 0);
  assert.deepEqual(pos(shot), ['6,0', '6,1', '6,2', '5,2', '4,2', '3,2', '2,2', '2,3', '2,4', '2,5']);
  assert.deepEqual(shot.hit, { at: [2, 5], k: 'king', o: 1, cap: true });
});

test('레이저에 맞으면 빛이 멈추고 레이저는 안 빠짐', () => {
  // 자리 0 빛이 위로 → (0,0) 거울(오른쪽·아래 면)로 오른쪽 → (0,6) 상대 레이저
  const s = setup([...LASERS, [0, 0, 1, 'mirror', 1], [6, 4, 0, 'king'], [3, 3, 1, 'king']]);
  const shot = fire(s.board, 0);
  assert.deepEqual(pos(shot), ['6,0', '5,0', '4,0', '3,0', '2,0', '1,0', '0,0', '0,1', '0,2', '0,3', '0,4', '0,5', '0,6']);
  assert.equal(shot.end, 'stop');
  assert.deepEqual(shot.hit, { at: [0, 6], k: 'laser', o: 1, cap: false });
  assert.ok(G.act(s, 0, { type: 'move', from: [6, 4], to: [5, 4] }).ok);
  assert.deepEqual(s.board[0][6], { o: 1, k: 'laser', d: 2 });
  assert.equal(s.over, false);
  assert.deepEqual(s.lost, [[], []]);
  assert.equal(s.last.shot.end, 'stop');
});

test('뒷면으로 맞은 거울은 빠지고(내 말이어도) 잡힌 말에 기록', () => {
  // 상대 거울 뒷면: (3,0) 거울(위·오른쪽) — 아래에서 올라온 빛은 아래 변(뒤쪽)
  const s = setup([...LASERS, [3, 0, 1, 'mirror', 0], [6, 4, 0, 'king'], [0, 3, 1, 'king']]);
  assert.ok(G.act(s, 0, { type: 'move', from: [6, 4], to: [6, 5] }).ok);
  assert.equal(s.board[3][0], null);
  assert.deepEqual(s.lost, [[], ['mirror']]);
  assert.deepEqual(s.last.hit, { k: 'mirror', o: 1, cap: true });
  assert.equal(s.turn, 1);
  // 내 빛에 내 방패 옆면 → 내 방패가 빠짐
  const t = setup([...LASERS, [4, 0, 0, 'shield', 1], [6, 4, 0, 'king'], [0, 3, 1, 'king']]);
  assert.ok(G.act(t, 0, { type: 'move', from: [6, 4], to: [6, 5] }).ok);
  assert.equal(t.board[4][0], null);
  assert.deepEqual(t.lost, [['shield'], []]);
  assert.equal(t.over, false);
});

test('상대 왕을 맞히면 이기고, 내 빛에 내 왕이 맞으면 짐', () => {
  // 거울을 돌려 빛을 상대 왕 쪽으로: (3,0) 거울(아래·오른쪽)이 위로 올라온 빛을 오른쪽 (3,4) 상대 왕으로
  const s = setup([...LASERS, [3, 0, 0, 'mirror', 0], [3, 4, 1, 'king'], [6, 4, 0, 'king']]);
  assert.equal(fire(s.board, 0).hit.k, 'mirror');   // 지금은 뒷면이라 내 거울이 잡힐 상황
  assert.ok(G.act(s, 0, { type: 'rotate', at: [3, 0], dir: 1 }).ok);
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: 0, reason: '빛이 상대 왕을 맞혀 끝났어요.' });
  assert.equal(G.act(s, 1, { type: 'rotate', at: [0, 6], dir: 1 }).ok, false, '끝난 뒤엔 못 둠');
  // 레이저를 오른쪽으로 돌렸더니 같은 줄의 내 왕이 맞음 → 자리 0 패
  const t = setup([...LASERS, [6, 3, 0, 'king'], [0, 3, 1, 'king']]);
  assert.ok(G.act(t, 0, { type: 'rotate', at: [6, 0], dir: 1 }).ok);
  assert.equal(t.over, true);
  assert.equal(G.result(t).winner, 1);
  assert.match(G.result(t).reason, /자기 빛에 자기 왕/);
  // 자리 1이 쏴서 자리 1 왕이 맞아도 자리 1 패
  const u = setup([...LASERS, [6, 3, 0, 'king'], [4, 6, 1, 'king'], [2, 2, 1, 'mirror', 0]], 1);
  assert.ok(G.act(u, 1, { type: 'move', from: [2, 2], to: [2, 3] }).ok);
  assert.equal(G.result(u).winner, 0);
});

test('무한 반사: 같은 칸을 같은 방향으로 두 번 지나면 멈춤', () => {
  // 거울 네 개로 만든 고리 안에서 쏘기
  const b = boardOf([[2, 4, 0, 'mirror', 2], [4, 4, 0, 'mirror', 3], [4, 2, 0, 'mirror', 0], [2, 2, 0, 'mirror', 1]]);
  const shot = trace(b, [2, 3], 1);
  assert.equal(shot.end, 'loop');
  assert.equal(shot.hit, null);
  assert.deepEqual(pos(shot), ['2,3', '2,4', '3,4', '4,4', '4,3', '4,2', '3,2', '2,2']);
  // 고리의 다른 칸에서 다른 방향으로 쏴도 한 바퀴 돌고 멈춤
  const u = trace(b, [3, 4], 2);
  assert.equal(u.end, 'loop');
  assert.deepEqual(pos(u), ['3,4', '4,4', '4,3', '4,2', '3,2', '2,2', '2,3', '2,4']);
  // 고리 바깥에서 들어오면 (2,2) 거울 뒷면에 맞아 잡힘(멈춤 검사와 무관)
  assert.equal(trace(b, [2, 0], 1).end, 'cap');
});

test('레이저는 옮길 수 없고 판 안쪽으로만 돌림, 왕은 못 돌림, 한 칸·빈 칸만', () => {
  const s = G.create(Math.random, 0);
  const acts = actionsOf(s.board, 0);
  const las = acts.find(x => x.k === 'laser');
  assert.deepEqual(las, { at: [6, 0], k: 'laser', to: [], rot: [1] });
  assert.deepEqual(acts.find(x => x.k === 'king').rot, []);
  assert.deepEqual(actionsOf(s.board, 1).find(x => x.k === 'laser').rot, [1]);   // 아래 → 왼쪽만
  assert.equal(G.act(s, 0, { type: 'rotate', at: [6, 0], dir: -1 }).ok, false, '판 밖 겨누기');
  assert.equal(G.act(s, 0, { type: 'move', from: [6, 0], to: [5, 0] }).ok, false, '레이저 옮기기');
  assert.equal(G.act(s, 0, { type: 'rotate', at: [6, 4], dir: 1 }).ok, false, '왕 돌리기');
  assert.equal(G.act(s, 0, { type: 'move', from: [5, 2], to: [3, 2] }).ok, false, '두 칸');
  assert.equal(G.act(s, 0, { type: 'move', from: [5, 2], to: [6, 1] }).ok, false, '내 말 칸');
  assert.equal(G.act(s, 0, { type: 'move', from: [5, 2], to: [5, 2] }).ok, false, '제자리');
  assert.equal(G.act(s, 0, { type: 'move', from: [1, 4], to: [2, 4] }).ok, false, '상대 말');
  assert.equal(G.act(s, 0, { type: 'rotate', at: [3, 3], dir: 1 }).ok, false, '빈 칸');
  assert.equal(G.act(s, 1, { type: 'rotate', at: [0, 6], dir: 1 }).ok, false, '차례 아님');
  for (const bad of [null, 5, 'move', {}, { type: 'jump' }, { type: 'move' }, { type: 'move', from: [5, 2] }, { type: 'move', from: [5.5, 2], to: [4, 2] },
    { type: 'move', from: [5, 2], to: [7, 2] }, { type: 'move', from: '5,2', to: [4, 2] }, { type: 'move', from: [5, 2, 1], to: [4, 2] },
    { type: 'move', from: { 0: 5, 1: 2, length: 2 }, to: [4, 2] }, { type: 'rotate', at: [5, 2] }, { type: 'rotate', at: [5, 2], dir: 2 },
    { type: 'rotate', at: [5, 2], dir: '1' }, { type: 'rotate', at: [-1, 2], dir: 1 }, { type: 'rotate', at: null, dir: 1 }]) {
    const r = G.act(s, 0, bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.equal(typeof r.error, 'string');
  }
  assert.equal(s.ply, 0);
  assert.deepEqual(s.board, startBoard(), '실패한 행동은 판을 안 바꿈');
  // 레이저 돌린 뒤엔 반대로만
  assert.ok(G.act(s, 0, { type: 'rotate', at: [6, 0], dir: 1 }).ok);
  assert.equal(s.board[6][0].d, 1);
  assert.ok(G.act(s, 1, { type: 'move', from: [1, 2], to: [2, 3] }).ok);
  assert.deepEqual(actionsOf(s.board, 0).find(x => x.k === 'laser').rot, [-1]);
  // 8방향 이동(대각선)
  assert.ok(G.act(s, 0, { type: 'move', from: [5, 2], to: [4, 3] }).ok);
  assert.equal(s.board[4][3].k, 'mirror');
});

test('play는 원래 판을 안 바꾸는 순수 함수(화면 미리보기용)', () => {
  const b = startBoard(), before = JSON.stringify(b);
  const r = play(b, 0, { type: 'rotate', at: [6, 0], dir: 1 });
  assert.equal(JSON.stringify(b), before);
  assert.equal(r.placed[6][0].d, 1);
  assert.equal(r.shot.cells[1].join(), '6,1,3,0', '옆 거울이 위로 꺾음');
  assert.equal(applyAction(b, 0, { type: 'rotate', at: [6, 0], dir: -1 }).error, '레이저는 판 안쪽으로만 겨눌 수 있어요.');
});

test(`두 사람 합 ${MAX_PLY}수가 지나면 무승부`, () => {
  const s = G.create(Math.random, 0);
  s.ply = MAX_PLY - 1;
  assert.ok(G.act(s, 0, { type: 'move', from: [4, 4], to: [3, 4] }).ok);
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: -1, reason: `${MAX_PLY}수가 지나 비겼어요.` });
});

test('화면 데이터: 차례·할 수 있는 행동·두 레이저 경로·지난 발사, 상태는 JSON으로 저장 가능', () => {
  const s = G.create(Math.random, 0);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false);
  assert.equal(v0.over, false); assert.equal(v1.over, false);
  assert.ok(v0.actions.length > 0); assert.deepEqual(v1.actions, []);
  assert.equal(v0.flip, false); assert.equal(v1.flip, true);
  assert.equal(v0.beams.length, 2);
  assert.deepEqual(v0.beams, v1.beams, '경로는 공개 정보');
  assert.equal(v0.last, null); assert.equal(G.result(s), null);
  assert.ok(G.act(s, 0, { type: 'rotate', at: [6, 0], dir: 1 }).ok);
  const w0 = G.view(s, 0), w1 = G.view(s, 1);
  assert.equal(w0.last.mine, true); assert.equal(w1.last.mine, false);
  assert.equal(w0.last.shot.cells[0].join(), '6,0,-1,1');
  assert.equal(w0.log.length, 1); assert.equal(w0.log[0].n, 1);
  assert.equal(w1.myTurn, true);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  assert.deepEqual(JSON.parse(JSON.stringify(w1)), w1);
  // 화면 데이터를 고쳐도 상태는 그대로
  w1.board[6][0].d = 3; w1.last.shot.cells.length = 0;
  assert.equal(s.board[6][0].d, 1); assert.ok(s.last.shot.cells.length > 0);
});

test('기록은 최근 12수까지만', () => {
  const s = G.create(Math.random, 0);
  for (let i = 0; i < 16; i++) assert.ok(G.act(s, s.turn, { type: 'rotate', at: s.turn === 0 ? [6, 0] : [0, 6], dir: i % 4 < 2 ? 1 : -1 }).ok);
  assert.equal(s.log.length, 12);
  assert.equal(s.log[0].n, 5);
  assert.equal(s.log[11].n, 16);
});

/** 화면 데이터만 보고 고르는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  const x = pick(rng, v.actions);
  if (x.to.length && (rng() < 0.6 || !x.rot.length)) return { type: 'move', from: x.at, to: pick(rng, x.to) };
  return { type: 'rotate', at: x.at, dir: pick(rng, x.rot) };
}

test('무작위로 끝까지 30판(예외·멈춤 없음, 새로고침 복원 흉내, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 목록 연결 전에도 방으로 돌려 보기
  const rng = seeded(21);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = {};
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps <= MAX_PLY + 1, '끝나지 않음');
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
    ends[room.result.reason] = (ends[room.result.reason] || 0) + 1;
  }
  assert.ok(ends['빛이 상대 왕을 맞혀 끝났어요.'] > 0, `상대 왕을 맞혀 끝난 판이 있어야 함 ${JSON.stringify(ends)}`);
});

// ---------- 화면 ----------
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** 판 칸들(화면 순서): { cls, local, sendLocal } */
function cellsOf(html) {
  return [...html.matchAll(/<div class="(laser-cell[^"]*)" ?([^>]*)>/g)].map(m => {
    const loc = m[2].match(/data-local='([^']*)'/), sl = m[2].match(/data-send-local='([^']*)'/);
    return { cls: m[1], local: loc && JSON.parse(unesc(loc[1])), sendLocal: sl && JSON.parse(unesc(sl[1])) };
  });
}
/** 버튼들: { text, local, sendLocal } */
function buttonsOf(html) {
  return [...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)].map(m => {
    const loc = m[1].match(/data-local='([^']*)'/), sl = m[1].match(/data-send-local='([^']*)'/);
    return { text: m[2], local: loc && JSON.parse(unesc(loc[1])), sendLocal: sl && JSON.parse(unesc(sl[1])) };
  });
}
/** app.js처럼 "$키"를 화면 상태로 채운 행동 */
function fill(a, local) {
  const out = { ...a };
  for (const [k, v] of Object.entries(a)) if (typeof v === 'string' && v.startsWith('$')) out[k] = local[v.slice(1)];
  return out;
}
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });

test('화면: 판은 최상위 .laser-board 하나, 칸 49개, 빛 SVG, 내 말만 고를 수 있음', () => {
  const s = G.create(Math.random, 0);
  const h = render(G.view(s, 0), ctx(0));
  assert.equal((h.match(/class="laser-board"/g) || []).length, 1);
  const cells = cellsOf(h);
  assert.equal(cells.length, N * N);
  assert.match(h, /<svg class="laser-beams"/);
  assert.equal((h.match(/laser-beam laser-b-me laser-dash/g) || []).length, 1);
  assert.equal((h.match(/laser-beam laser-b-op laser-dash/g) || []).length, 1);
  const picks = cells.filter(c => c.cls.includes('laser-pick'));
  assert.equal(picks.length, 8, '내 말 8개 모두 할 수 있는 게 있음');
  // 자리 1 화면: 내 차례가 아니라 고를 칸이 없고, 판이 뒤집혀 내 레이저(원래 0행 6열)가 왼쪽 아래 칸에 옴
  const h1 = render(G.view(s, 1), ctx(1));
  assert.equal(cellsOf(h1).filter(c => c.local).length, 0);
  assert.ok(!/data-send/.test(h1));
  const shown = h1.split('<div class="laser-cell').slice(1);
  assert.match(shown[N * (N - 1)], /laser-pc laser-me laser-k-laser/);
  assert.match(shown[N - 1], /laser-pc laser-op laser-k-laser/, '상대 레이저는 오른쪽 위');
});

test('화면: 말 고르기 → 칸 고르기 → 미리보기 → "이렇게 두기"가 맞는 행동을 보냄', () => {
  for (const me of [0, 1]) {
    const s = G.create(Math.random, me);
    const local = {};
    // 1) 거울 하나 고르기
    let cells = cellsOf(render(G.view(s, me), ctx(me, local)));
    const mirrorPick = cells.find(c => c.cls.includes('laser-pick') && s.board[c.local.sel[0]][c.local.sel[1]].k === 'mirror' && actionsOf(s.board, me).find(x => x.at.join() === c.local.sel.join()).to.length);
    Object.assign(local, mirrorPick.local);
    let h = render(G.view(s, me), ctx(me, local));
    assert.match(h, /옮길 칸을 누르거나/);
    const btns = buttonsOf(h);
    assert.ok(btns.some(b => /시계 방향/.test(b.text)));
    assert.ok(!btns.some(b => b.sendLocal), '아직 보낼 버튼 없음');
    // 2) 옮길 칸 고르기
    cells = cellsOf(h);
    const target = cells.find(c => c.cls.includes('laser-can'));
    assert.ok(target);
    Object.assign(local, target.local);
    h = render(G.view(s, me), ctx(me, local));
    assert.match(h, /이렇게 두면/);
    assert.match(h, /laser-ghost/);
    assert.match(h, /laser-planned/);
    const go = buttonsOf(h).find(b => b.sendLocal);
    assert.equal(go.text, '이렇게 두기');
    const a = fill(go.sendLocal, local);
    assert.equal(a.type, 'move');
    assert.deepEqual(a.from, mirrorPick.local.sel);
    assert.deepEqual(a.to, target.local.to);
    assert.ok(G.act(s, me, a).ok);
    // 3) 돌리기: 상대가 레이저를 돌리는 흐름
    const op = 1 - me, lp = {};
    cells = cellsOf(render(G.view(s, op), ctx(op, lp)));
    Object.assign(lp, cells.find(c => c.cls.includes('laser-pick') && s.board[c.local.sel[0]][c.local.sel[1]].k === 'laser').local);
    h = render(G.view(s, op), ctx(op, lp));
    assert.match(h, /레이저: 돌릴 방향을 고르세요/);
    const rotBtn = buttonsOf(h).find(b => b.local && b.local.rot);
    Object.assign(lp, rotBtn.local);
    h = render(G.view(s, op), ctx(op, lp));
    const go2 = buttonsOf(h).find(b => b.sendLocal);
    const a2 = fill(go2.sendLocal, lp);
    assert.deepEqual(a2, { type: 'rotate', at: op === 0 ? [6, 0] : [0, 6], dir: 1 });
    assert.ok(G.act(s, op, a2).ok);
  }
});

test('화면: 미리보기 설명(이김·짐·잡음)과 왕 위협 경고', () => {
  // 돌리면 상대 왕을 맞히는 수
  const s = setup([...LASERS, [3, 0, 0, 'mirror', 0], [3, 4, 1, 'king'], [6, 4, 0, 'king']]);
  const win = render(G.view(s, 0), ctx(0, { sel: [3, 0], rot: 1 }));
  assert.match(win, /상대 왕을 맞혀 이겨요/);
  assert.match(win, /laser-x laser-b-me/);
  // 지금 상태: 내 빛이 내 거울 뒷면 → 경고는 없고(왕 아님), 레이저를 돌리면 오른쪽 줄 → 내 왕
  const t = setup([...LASERS, [6, 3, 0, 'king'], [0, 3, 1, 'king']]);
  assert.match(render(G.view(t, 0), ctx(0, { sel: [6, 0], rot: 1 })), /내 빛이 내 왕을 맞혀 져요/);
  // 상대 빛이 지금 내 왕을 겨눔
  const u = setup([...LASERS, [6, 6, 0, 'king'], [0, 3, 1, 'king']]);
  const hu = render(G.view(u, 0), ctx(0));
  assert.match(hu, /상대 빛이 지금 내 왕을 겨누고 있어요/);
  assert.match(hu, /laser-danger/);
  assert.match(hu, /laser-aim-king/);
  // 상대 화면엔 "내 빛이 상대 왕을 겨누고 있어요"
  assert.match(render(G.view(u, 1), ctx(1)), /내 빛이 상대 왕을 겨누고 있어요/);
  // 잡는 수
  const w = setup([...LASERS, [3, 0, 1, 'mirror', 0], [6, 4, 0, 'king'], [0, 3, 1, 'king']]);
  assert.match(render(G.view(w, 0), ctx(0, { sel: [6, 4], to: [5, 4] })), /빛이 상대 거울을 잡아요/);
});

test('화면: 엉뚱한 화면 상태·끝난 판에서도 문자열, 끝나면 버튼 없음', () => {
  const s = G.create(Math.random, 0);
  for (const local of [{ sel: [9, 9] }, { sel: [0, 6] }, { sel: [3, 3], to: [3, 4] }, { sel: [5, 2], to: [0, 0] }, { sel: [5, 2], rot: 7 }, { sel: 'x', to: null, rot: null }, { sel: [6, 0], to: [5, 0] }]) {
    const h = render(G.view(s, 0), ctx(0, local));
    assert.equal(typeof h, 'string');
    assert.ok(!/data-send-local/.test(h), `엉뚱한 상태로 보낼 버튼이 생기면 안 됨 ${JSON.stringify(local)}`);
  }
  // 상대 차례 화면에 남은 화면 상태는 무시
  assert.ok(!/data-local|data-send/.test(render(G.view(s, 1), ctx(1, { sel: [1, 4], to: [2, 4] }))));
  // 끝난 판
  const t = setup([...LASERS, [6, 3, 0, 'king'], [0, 3, 1, 'king']]);
  G.act(t, 0, { type: 'rotate', at: [6, 0], dir: 1 });
  for (const seat of [0, 1]) {
    const h = render(G.view(t, seat), ctx(seat, { sel: [6, 0], rot: -1 }));
    assert.ok(!/data-send|data-local/.test(h));
    assert.match(h, /자기 빛에 자기 왕/);
    assert.match(h, /laser-solid/);
    assert.match(h, /class="history laser-log"/);
  }
});
