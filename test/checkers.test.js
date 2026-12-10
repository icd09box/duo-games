// 체커: 시작 배치, 합법·불법 수, 강제 잡기(다른 말·그냥 이동 금지, 여러 말 중 고르기), 보통 말은 뒤로 못 잡음,
// 연속 잡기(같은 말로 한 칸씩, 그동안 차례 안 넘어감, 갈림길), 왕 되기(끝줄, 연속 잡기 중 왕 되면 끝), 왕의 뒤로 이동·잡기,
// 승패(다 잡음·못 움직임·80수 무승부), 저장·복원, 무작위로 끝까지 30판(방을 거쳐, 화면 버튼으로도), 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { legalMoves, countOf, dark, QUIET_MAX } from '../js/games/checkers.js';
import render from '../js/ui/board/checkers.js';

if (!Object.hasOwn(GAMES, G.id)) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); return r.error; };
const mv = (from, to) => ({ type: 'move', from, to });
const key = p => p.join(',');
const sortCells = list => list.map(key).sort();
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** 화면 HTML에서 누를 수 있는 것(disabled 제외) */
function clickables(html) {
  const out = [];
  for (const m of html.matchAll(/<[a-z]+\b([^>]*)>/g)) {
    const attrs = m[1];
    if (/\sdisabled(\s|$)/.test(attrs)) continue;
    const d = attrs.match(/data-(send|local|send-local)='([^']*)'/);
    if (d) out.push({ kind: d[1] === 'send-local' ? 'sendLocal' : d[1], a: JSON.parse(unesc(d[2])) });
  }
  return out;
}
/** app.js처럼 data-send-local의 "$키"를 화면 상태로 채운다(없으면 null) */
function fill(a, local) {
  const out = { ...a };
  for (const [k, v] of Object.entries(out)) if (typeof v === 'string' && v.startsWith('$')) {
    const val = local[v.slice(1)];
    if (val === undefined || val === null) return null;
    out[k] = val; delete local[v.slice(1)];
  }
  return out;
}
/** 빈 판에 말을 직접 놓은 상태: pieces = { 0: [[r, c], [r, c, 'k'], ...], 1: [...] } */
function setup(pieces, turn = 0) {
  const s = G.create(seeded(1), 0);
  s.board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (const o of [0, 1]) for (const [r, c, k] of pieces[o] || []) { assert.ok(dark(r, c), `${r},${c}는 어두운 칸이 아님`); s.board[r][c] = { o, k: k === 'k' }; }
  s.turn = turn;
  return s;
}
/** 지금 차례가 둘 수 있는 곳을 [from → to] 문자열로 */
const flat = v => v.moves.flatMap(m => m.to.map(t => `${key(m.from)}>${key(t)}`)).sort();

test('체커: 시작은 어두운 칸에 각자 12개(가까운 세 줄), 먼저 하는 사람이 검은 말', () => {
  const s = G.create(seeded(1), 0);
  assert.equal(countOf(s.board, 0), 12); assert.equal(countOf(s.board, 1), 12);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = s.board[r][c];
    if (!dark(r, c) || (r > 2 && r < 5)) assert.equal(p, null, `${r},${c}는 비어 있어야`);
    else assert.deepEqual(p, { o: r < 3 ? 1 : 0, k: false });
  }
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myColor, 'black'); assert.equal(v0.oppColor, 'red'); assert.equal(v1.myColor, 'red');
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false); assert.equal(v0.over, false);
  assert.equal(v0.flip, false); assert.equal(v1.flip, true, '자리1은 판을 돌려 그림');
  assert.equal(v0.board[5][0], 1); assert.equal(v1.board[5][0], -1); assert.equal(v0.board[0][1], -1); assert.equal(v0.board[3][0], 0);
  assert.deepEqual(flat(v0), ['5,0>4,1', '5,2>4,1', '5,2>4,3', '5,4>4,3', '5,4>4,5', '5,6>4,5', '5,6>4,7']);
  assert.ok(v0.moves.every(m => m.jump === false)); assert.equal(v0.mustJump, false);
  assert.deepEqual(v1.moves, [], '차례 아니면 둘 곳 목록 없음');
  assert.equal(v0.myCount, 12); assert.equal(v0.oppKings, 0); assert.equal(v0.last, null); assert.equal(v0.chain, null);
  assert.equal(v0.quiet, 0); assert.equal(v0.quietMax, 80); assert.deepEqual(v0.log, []);
  assert.equal(G.result(s), null);

  const t = G.create(seeded(2), 1);
  assert.equal(t.turn, 1, '자리1이 먼저면 자리1이 검은 말');
  const w = G.view(t, 1);
  assert.equal(w.myColor, 'black'); assert.equal(w.myTurn, true);
  assert.deepEqual(flat(w), ['2,1>3,0', '2,1>3,2', '2,3>3,2', '2,3>3,4', '2,5>3,4', '2,5>3,6', '2,7>3,6'], '자리1은 아래로');
});

test('체커: 차례·내 말·앞 대각선 한 칸만, 이상한 요청은 err', () => {
  const s = G.create(seeded(3), 0);
  no(s, 1, mv([2, 1], [3, 0]), '차례 아님');
  for (const bad of [null, 'x', 7, {}, { type: 'zzz' }, { type: 5 }, { type: 'move' }]) no(s, 0, bad);
  for (const [from, to] of [[[5, 0], [4]], [[5, 0, 1], [4, 1]], [[5, -1], [4, 1]], [[8, 0], [4, 1]], [[5, 0], [4, 1.5]], [['5', 0], [4, 1]], [null, [4, 1]], [[5, 0], 'x'], [[[5], 0], [4, 1]]]) no(s, 0, mv(from, to));
  no(s, 0, mv([2, 1], [3, 0]), '상대 말');
  no(s, 0, mv([4, 1], [3, 2]), '빈 칸');
  no(s, 0, mv([5, 0], [4, 0]), '밝은 칸(옆으로)');
  no(s, 0, mv([5, 2], [3, 4]), '두 칸');
  no(s, 0, mv([6, 1], [5, 2]), '내 말이 있는 칸');
  ok(s, 0, mv([5, 2], [4, 3]));
  assert.deepEqual(s.board[4][3], { o: 0, k: false }); assert.equal(s.board[5][2], null);
  assert.equal(s.turn, 1); assert.equal(s.ply, 1); assert.equal(s.quiet, 1);
  no(s, 0, mv([4, 3], [3, 4]), '두 번 연속 못 둠');
  const v1 = G.view(s, 1);
  assert.deepEqual(v1.last, { mine: false, path: [[5, 2], [4, 3]], caps: [], crowned: false, done: true });
  assert.deepEqual(v1.log, [{ n: 1, mine: false, steps: 1, caps: 0, crowned: false }]);
  ok(s, 1, mv([2, 7], [3, 6]));
  no(s, 0, mv([4, 3], [5, 2]), '보통 말은 뒤(아래)로 못 감');
  ok(s, 0, mv([5, 0], [4, 1]));
  no(s, 1, mv([3, 6], [2, 7]), '자리1 보통 말도 뒤(위)로 못 감');
  assert.equal(s.quiet, 3);
});

test('체커: 잡을 수 있으면 꼭 잡아야 함 — 그냥 이동·다른 말 금지, 잡을 말이 여럿이면 고름', () => {
  const s = setup({ 0: [[5, 2], [5, 6], [6, 7]], 1: [[4, 3], [4, 5], [0, 1]] });
  const v = G.view(s, 0);
  assert.equal(v.mustJump, true);
  assert.deepEqual(flat(v), ['5,2>3,4', '5,6>3,4'], '잡기만 보임(두 말이 같은 칸으로)');
  assert.ok(v.moves.every(m => m.jump));
  assert.match(no(s, 0, mv([6, 7], [5, 6])), /잡을 수 있는 말로 잡아야/, '잡을 수 없는 말 금지');
  assert.match(no(s, 0, mv([5, 2], [4, 1])), /꼭 잡아야/, '잡을 수 있는 말이라도 그냥 이동 금지');
  ok(s, 0, mv([5, 6], [3, 4]));
  assert.equal(s.board[4][5], null, '잡힌 말 빠짐'); assert.deepEqual(s.board[3][4], { o: 0, k: false });
  assert.equal(s.board[4][3] && s.board[4][3].o, 1, '다른 말은 그대로');
  assert.deepEqual(s.taken, [1, 0]); assert.equal(s.quiet, 0); assert.equal(s.turn, 1);
  assert.deepEqual(s.last, { seat: 0, path: [[5, 6], [3, 4]], caps: [[4, 5]], crowned: false });

  // 보통 말은 뒤로 못 잡음: 자리0 말 (4,3) 뒤(5,4)에 상대 말 → 잡기 없음
  const t = setup({ 0: [[4, 3]], 1: [[5, 4], [0, 7]] });
  assert.deepEqual(legalMoves(t.board, 0).map(m => m.cap), [null, null]);
  assert.equal(G.view(t, 0).mustJump, false);
  no(t, 0, mv([4, 3], [6, 5]), '뒤로 잡기 금지');
  // 자리1 보통 말도 위로 못 잡음
  const u = setup({ 0: [[3, 2], [7, 0]], 1: [[4, 3]] }, 1);
  assert.equal(G.view(u, 1).mustJump, false);
  no(u, 1, mv([4, 3], [2, 1]));
});

test('체커: 연속 잡기 — 같은 말로 한 칸씩, 그동안 차례 안 넘어감, 갈림길은 고름, 다 잡으면 넘어감', () => {
  const s = setup({ 0: [[7, 0], [7, 6]], 1: [[6, 1], [4, 1], [4, 3], [2, 5], [0, 7]] });
  ok(s, 0, mv([7, 0], [5, 2]));
  assert.deepEqual(s.chain, [5, 2]); assert.equal(s.turn, 0, '아직 내 차례'); assert.equal(s.ply, 0);
  let v0 = G.view(s, 0);
  const v1 = G.view(s, 1);
  assert.deepEqual(v0.chain, [5, 2]); assert.deepEqual(v1.chain, [5, 2], '상대도 이어 잡는 중인 걸 봄');
  assert.deepEqual(flat(v0), ['5,2>3,0', '5,2>3,4'], '갈림길 두 곳, 그 말만');
  assert.equal(v1.myTurn, false);
  assert.deepEqual(v1.last, { mine: false, path: [[7, 0], [5, 2]], caps: [[6, 1]], crowned: false, done: false });
  no(s, 1, mv([4, 3], [5, 4]), '상대는 못 둠');
  assert.match(no(s, 0, mv([7, 6], [6, 5])), /방금 잡은 말로/, '다른 말 금지');
  no(s, 0, mv([5, 2], [4, 1]), '잡기 대신 이동 금지(상대 말 칸)');
  no(s, 0, mv([5, 2], [6, 3]), '뒤로 이동 금지');
  // 저장·복원해도 이어서
  const t = JSON.parse(JSON.stringify(s));
  ok(t, 0, mv([5, 2], [3, 0]));
  assert.equal(t.chain, null, '(3,0)에서 더 잡을 게 없음'); assert.equal(t.turn, 1); assert.deepEqual(t.taken, [2, 0]);

  ok(s, 0, mv([5, 2], [3, 4]));
  assert.deepEqual(s.chain, [3, 4]); assert.equal(s.turn, 0);
  v0 = G.view(s, 0);
  assert.deepEqual(flat(v0), ['3,4>1,6']);
  ok(s, 0, mv([3, 4], [1, 6]));
  assert.equal(s.chain, null); assert.equal(s.turn, 1); assert.equal(s.ply, 1);
  assert.deepEqual(s.taken, [3, 0]); assert.equal(countOf(s.board, 1), 2);
  assert.deepEqual(s.last, { seat: 0, path: [[7, 0], [5, 2], [3, 4], [1, 6]], caps: [[6, 1], [4, 3], [2, 5]], crowned: false });
  assert.deepEqual(G.view(s, 1).log, [{ n: 1, mine: false, steps: 3, caps: 3, crowned: false }]);
  assert.equal(s.board[1][6].k, false, '1줄은 아직 끝줄 아님');
});

test('체커: 왕 되기 — 끝줄에 닿으면 왕, 연속 잡기 중 왕이 되면 그 차례 끝, 왕은 앞뒤로 한 칸·뒤로도 잡음', () => {
  // 잡으며 끝줄 (0,3)에 닿음: 왕이 된 뒤 (1,4)를 뒤로 잡을 수 있어도 차례 끝
  const s = setup({ 0: [[2, 1], [7, 6]], 1: [[1, 2], [1, 4], [0, 7]] });
  ok(s, 0, mv([2, 1], [0, 3]));
  assert.deepEqual(s.board[0][3], { o: 0, k: true });
  assert.equal(s.chain, null); assert.equal(s.turn, 1, '왕이 되면 이어 잡기 없이 끝');
  assert.deepEqual(s.last, { seat: 0, path: [[2, 1], [0, 3]], caps: [[1, 2]], crowned: true });
  assert.deepEqual(G.view(s, 1).log[0], { n: 1, mine: false, steps: 1, caps: 1, crowned: true });
  assert.equal(G.view(s, 0).myKings, 1); assert.equal(G.view(s, 1).oppKings, 1);
  // 다음 내 차례엔 왕이 뒤로(아래로) 잡을 수 있음
  ok(s, 1, mv([0, 7], [1, 6]));
  assert.deepEqual(flat(G.view(s, 0)), ['0,3>2,5'], '왕은 뒤로 잡기(강제)');
  ok(s, 0, mv([0, 3], [2, 5]));
  assert.equal(s.board[1][4], null); assert.equal(s.board[2][5].k, true);

  // 그냥 이동으로 끝줄에 닿아도 왕, 잡기·왕 되기 없는 수 세기가 0으로
  const t = setup({ 0: [[1, 2], [7, 0]], 1: [[5, 6]] });
  t.quiet = 30;
  ok(t, 0, mv([1, 2], [0, 1]));
  assert.equal(t.board[0][1].k, true); assert.equal(t.quiet, 0);
  // 자리1은 7줄이 끝줄
  ok(t, 1, mv([5, 6], [6, 5]));
  assert.equal(t.quiet, 1);
  ok(t, 0, mv([0, 1], [1, 0]));
  ok(t, 1, mv([6, 5], [7, 4]));
  assert.equal(t.board[7][4].k, true); assert.equal(t.quiet, 0);

  // 왕은 네 방향 한 칸(멀리 못 감)
  const u = setup({ 0: [[4, 3, 'k']], 1: [[0, 1]] });
  assert.deepEqual(flat(G.view(u, 0)), ['4,3>3,2', '4,3>3,4', '4,3>5,2', '4,3>5,4']);
  no(u, 0, mv([4, 3], [6, 5]), '두 칸 못 감');
  ok(u, 0, mv([4, 3], [5, 4]));
  // 자리1 왕은 위로(뒤로) 잡음
  const w = setup({ 0: [[3, 2], [7, 6]], 1: [[4, 3, 'k']] }, 1);
  assert.deepEqual(flat(G.view(w, 1)), ['4,3>2,1']);
  ok(w, 1, mv([4, 3], [2, 1]));
  assert.equal(w.board[3][2], null);
});

test('체커: 승패 — 상대 말을 다 잡으면 승, 상대가 못 움직이면 승, 잡기·왕 되기 없이 80수면 무승부', () => {
  const s = setup({ 0: [[5, 2], [7, 0]], 1: [[4, 3]] });
  ok(s, 0, mv([5, 2], [3, 4]));
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: 0, score: [2, 0], unit: '남은 말', reason: '한쪽 말이 모두 잡혔어요.' });
  no(s, 1, mv([4, 3], [5, 4]), '끝난 게임');
  const e0 = G.view(s, 0), e1 = G.view(s, 1);
  assert.equal(e0.over, true); assert.equal(e0.myTurn, false); assert.deepEqual(e0.moves, []);
  assert.equal(e0.winner, 'me'); assert.equal(e1.winner, 'opp'); assert.equal(e0.end, 'all');
  assert.match(render(e0, ctx(0)), /상대 말을 다 잡았어요/); assert.match(render(e1, ctx(1)), /내 말이 다 잡혔어요/);

  // 자리1 말 (6,1)은 (7,0)·(7,2)가 막히고 뛰어넘을 칸도 판 밖 → 자리0이 한 수 두면 자리1은 못 움직임
  const t = setup({ 0: [[7, 0], [7, 2], [5, 0], [5, 2]], 1: [[6, 1]] });
  assert.equal(G.view(t, 0).mustJump, false, '(5,0)·(5,2)가 막아 잡기 없음');
  ok(t, 0, mv([5, 2], [4, 3]));
  assert.equal(t.over, true);
  assert.deepEqual(G.result(t), { winner: 0, score: [4, 1], unit: '남은 말', reason: '한쪽이 더 움직일 수 없게 됐어요.' });
  assert.match(render(G.view(t, 1), ctx(1)), /내가 더 움직일 수 없어요/);

  // 80수: 왕끼리 서성이면 무승부
  const u = setup({ 0: [[7, 0, 'k']], 1: [[0, 7, 'k']] });
  const path0 = [[6, 1], [7, 0]], path1 = [[1, 6], [0, 7]];
  for (let i = 0; i < QUIET_MAX; i++) {
    assert.equal(u.over, false, `${i}수째에 끝남`);
    const who = i % 2, at = who ? path1 : path0, k = Math.floor(i / 2) % 2;
    ok(u, who, mv(at[1 - k], at[k]));
    assert.equal(u.quiet, i + 1);
  }
  assert.equal(u.over, true); assert.equal(u.ply, 80);
  assert.deepEqual(G.result(u), { winner: -1, score: [1, 1], unit: '남은 말', reason: '잡기·왕 되기 없이 80수가 지나 비겼어요.' });
  assert.equal(G.view(u, 0).winner, 'draw');
  assert.match(render(G.view(u, 0), ctx(0)), /80수가 지나 비겼어요/);
  // 79수에서 잡으면 다시 0부터
  const w = setup({ 0: [[5, 2, 'k'], [7, 0]], 1: [[4, 3], [0, 7]] });
  w.quiet = 79;
  ok(w, 0, mv([5, 2], [3, 4]));
  assert.equal(w.over, false); assert.equal(w.quiet, 0);
});

test('체커: 상태를 JSON으로 저장·복원해도 이어서 둘 수 있음', () => {
  let s = G.create(seeded(4), 1);
  ok(s, 1, mv([2, 3], [3, 4]));
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, mv([5, 2], [4, 3]));
  s = JSON.parse(JSON.stringify(s));
  assert.deepEqual(flat(G.view(s, 1)), ['3,4>5,2'], '잡기 강제');
  ok(s, 1, mv([3, 4], [5, 2]));
  s = JSON.parse(JSON.stringify(s));
  assert.equal(s.ply, 3); assert.equal(s.turn, 0);
  assert.deepEqual(flat(G.view(s, 0)), ['6,1>4,3', '6,3>4,1'], '바로 되잡기 강제');
});

/** 화면 데이터만 보고 두는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  const m = pick(rng, v.moves);
  return mv(m.from, pick(rng, m.to));
}
/** 화면 버튼을 무작위로 눌러 행동 하나 만들기(app.js 규칙대로 data-local·data-send-local 처리) */
function clickAction(v, seat, rng, local) {
  for (let k = 0; k < 60; k++) {
    const list = clickables(render(v, ctx(seat, local)));
    if (!list.length) return null;
    const out = list.filter(x => x.kind !== 'local');
    const x = out.length && rng() < 0.7 ? pick(rng, out) : pick(rng, list);
    if (x.kind === 'local') { Object.assign(local, x.a); continue; }
    if (x.kind === 'send') return x.a;
    const a = fill(x.a, local);
    assert.ok(a, '고른 말 없이 보내는 버튼');
    return a;
  }
  assert.fail('화면 버튼으로 행동을 못 만듦');
}

test('체커: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면이 보내는 수 = view의 둘 곳, 화면 버튼으로도)', () => {
  const rng = seeded(71);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = {};
  let chains = 0, kings = 0;
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const locals = [{}, {}], byButtons = game % 2 === 1;
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 5000, '끝나지 않음');
      if (steps % 23 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      if (room.state.chain) chains++;
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        const html = render(v, ctx(seat));
        assert.equal(typeof html, 'string');
        // 고른 말 없이도 보낼 수 있는 칸(연속 잡기·말 하나뿐)은 view의 둘 곳과 같아야
        const direct = clickables(html).filter(x => x.kind === 'send').map(x => `${key(x.a.from)}>${key(x.a.to)}`).sort();
        if (direct.length) assert.deepEqual(direct, flat(v));
        const a = byButtons ? clickAction(v, seat, rng, locals[seat]) : randomAction(v, rng);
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
    assert.deepEqual(res.score, [countOf(st.board, 0), countOf(st.board, 1)]);
    ends[st.end] = (ends[st.end] || 0) + 1;
    kings += countOf(st.board, 0, true) + countOf(st.board, 1, true);
    if (st.end === 'all') assert.equal(res.score[1 - res.winner], 0);
    if (st.end === 'quiet') { assert.equal(res.winner, -1); assert.equal(st.quiet, QUIET_MAX); }
    if (st.end === 'stuck') assert.equal(legalMoves(st.board, 1 - res.winner).length, 0);
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      const html = render(v, ctx(seat));
      assert.match(html, /checkers-board/); assert.equal(clickables(html).length, 0, '끝나면 누를 칸 없음');
    }
  }
  assert.ok(ends.all > 0, `끝 방식 ${JSON.stringify(ends)}`);
  assert.ok(chains > 0, '연속 잡기가 나와야'); assert.ok(kings > 0, '왕이 나와야');
});

test('체커 화면: 말 고르기 → 갈 칸(data-send-local), 내 말이 아래, 연속 잡기는 바로 보냄, 강조·마지막 수 표시', () => {
  const s = G.create(seeded(5), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="checkers-cell/g) || []).length, 64);
  assert.equal((html.match(/checkers-dark/g) || []).length, 32);
  assert.equal((html.match(/class="checkers-board/g) || []).length, 1);
  let list = clickables(html);
  assert.ok(list.every(x => x.kind === 'local'), '처음엔 말 고르기만');
  assert.deepEqual(list.map(x => key(x.a.sel)), ['5,0', '5,2', '5,4', '5,6'], '내 말(아래쪽)을 위→아래·왼→오 순서로');
  assert.match(html, /checkers-myturn/); assert.match(html, /검은 말/);
  // 자리1 화면은 180° 돌림: 자리1 말(판 0~2줄)이 아래쪽에 그려짐
  const t = G.create(seeded(5), 1);
  list = clickables(render(G.view(t, 1), ctx(1)));
  assert.deepEqual(list.map(x => key(x.a.sel)), ['2,7', '2,5', '2,3', '2,1'], '돌려 그려서 오른쪽 말부터');
  const firstPiece = render(G.view(t, 1), ctx(1)).match(/checkers-cell[^"]*"[^>]*><span class="checkers-pc checkers-(black|red)/)[1];
  assert.equal(firstPiece, 'red', '돌린 판 맨 위 줄은 상대(자리0, 빨간 말)');

  // 말을 고르면 갈 칸에 data-send-local(from = "$sel")
  html = render(G.view(s, 0), ctx(0, { sel: [5, 2] }));
  list = clickables(html);
  const go = list.filter(x => x.kind === 'sendLocal');
  assert.deepEqual(go.map(x => x.a), [mv('$sel', [4, 1]), mv('$sel', [4, 3])]);
  assert.match(html, /checkers-sel/); assert.match(html, /갈 칸을 누르세요/);
  assert.ok(list.some(x => x.kind === 'local' && x.a.sel === null), '고른 말을 다시 누르면 고르기 취소');
  const local = { sel: [5, 2] };
  assert.deepEqual(fill(go[1].a, local), mv([5, 2], [4, 3])); assert.equal(local.sel, undefined, '보낸 뒤 고른 말은 지움');
  // 지금 상태와 안 맞는 local(상대 말·빈 칸·이상한 값)은 무시
  for (const bad of [[2, 1], [4, 1], 'x', [9, 9], null, 5]) {
    const h = render(G.view(s, 0), ctx(0, { sel: bad }));
    assert.ok(!clickables(h).some(x => x.kind === 'sendLocal'), JSON.stringify(bad));
  }
  assert.equal(clickables(render(G.view(s, 1), ctx(1, { sel: [2, 1] }))).length, 0, '상대 차례엔 누를 것 없음');

  // 잡아야 하는 말은 강조, 말이 하나뿐이면 저절로 골라 바로 보냄
  const u = setup({ 0: [[5, 2], [5, 6], [7, 0]], 1: [[4, 3], [4, 5], [0, 1]] });
  html = render(G.view(u, 0), ctx(0));
  assert.equal((html.match(/checkers-must/g) || []).length, 2);
  assert.match(html, /꼭 잡아야/);
  const one = setup({ 0: [[7, 0], [7, 6]], 1: [[6, 1], [4, 1], [4, 3], [2, 5], [0, 7]] });
  html = render(G.view(one, 0), ctx(0));
  assert.deepEqual(clickables(html).map(x => x.a), [mv([7, 0], [5, 2])], '잡을 말이 하나면 바로 칸만');
  ok(one, 0, mv([7, 0], [5, 2]));
  html = render(G.view(one, 0), ctx(0, { sel: [7, 6] }));
  assert.match(html, /이어서 잡아야 해요/);
  assert.deepEqual(clickables(html).map(x => x.a), [mv([5, 2], [3, 0]), mv([5, 2], [3, 4])], '연속 잡기: 그 말의 다음 칸만, local 무시');
  assert.match(html, /checkers-jump/);
  html = render(G.view(one, 1), ctx(1));
  assert.match(html, /상대가 이어서 잡는 중/); assert.match(html, /이어 잡는 중/);
  assert.equal((html.match(/checkers-x/g) || []).length, 1, '잡힌 자리 ×');
  assert.equal((html.match(/checkers-cell checkers-dark checkers-last/g) || []).length, 2, '지나간 칸 표시');
  ok(one, 0, mv([5, 2], [3, 4])); ok(one, 0, mv([3, 4], [1, 6]));
  html = render(G.view(one, 1), ctx(1));
  assert.equal((html.match(/checkers-x/g) || []).length, 3);
  assert.equal((html.match(/checkers-cell checkers-dark checkers-last/g) || []).length, 4);
  assert.match(html, /상대 마지막 수 · 3개 잡음/);
  assert.match(html, /<details class="history" open>/);
  assert.match(render(G.view(one, 1), { me: 1, meName: '<b>', oppName: '"', local: {} }), /&lt;b&gt;/, '이름은 esc');
});
