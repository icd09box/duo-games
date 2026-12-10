// 같은 숫자 찾기: 판 구성, 외우기 → 가리기, 부르기(맞음·틀림·막힘·둘 다 틀림), 승리·20라운드, 숨김 정보, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { OPS, allCombos, valueOf, calc, GOAL, ROUNDS } from '../js/games/samenum.js';
import render from '../js/ui/board/samenum.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const R = seeded(99);
const ok = (s, seat, a) => { const r = G.act(s, seat, a, R); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a, R); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
/** HTML에서 data-* 행동들을 꺼낸다 */
const attrs = (html, name) => [...html.matchAll(new RegExp(`data-${name}='([^']*)'`, 'g'))].map(m => JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')));

/** 외우기를 끝내고 맞히기 단계로 */
function started(seed, first = 0) {
  const s = G.create(seeded(seed), first);
  ok(s, 0, { type: 'ready' }); ok(s, 1, { type: 'ready' });
  return s;
}
const answerOf = s => allCombos(s.board).find(c => c.value === s.target).cells;
/** 목표를 못 만드는 세 칸(칸 종류는 맞게) */
const wrongOf = s => allCombos(s.board).find(c => c.value !== s.target).cells;

test('같은 숫자 찾기: 판은 숫자 10칸(1~9) + 기호 6칸(네 기호 모두 1개 이상), 계산 규칙', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = G.create(seeded(seed), seed % 2);
    assert.equal(s.board.length, 16);
    const nums = s.board.filter(x => typeof x === 'number'), ops = s.board.filter(x => typeof x === 'string');
    assert.equal(nums.length, 10); assert.equal(ops.length, 6);
    assert.ok(nums.every(n => Number.isInteger(n) && n >= 1 && n <= 9));
    for (let n = 1; n <= 9; n++) assert.ok(nums.includes(n), '1~9가 다 있음');
    for (const o of OPS) assert.ok(ops.includes(o), `${o} 있음`);
    assert.ok(ops.every(o => OPS.includes(o)));
  }
  assert.equal(calc(7, '+', 2), 9); assert.equal(calc(7, '−', 2), 5); assert.equal(calc(2, '−', 7), null); assert.equal(calc(3, '−', 3), null);
  assert.equal(calc(7, '×', 2), 14); assert.equal(calc(8, '÷', 2), 4); assert.equal(calc(7, '÷', 2), null);
  const b = [3, '×', 4, '÷', 8, 2, '+', '−', 1, 5, 6, 7, 9, '+', '×', 4];
  assert.equal(valueOf(b, [0, 1, 2]), 12); assert.equal(valueOf(b, [4, 3, 5]), 4);
  assert.equal(valueOf(b, [1, 0, 2]), null, '기호 자리에 숫자'); assert.equal(valueOf(b, [0, 2, 4]), null);
  assert.ok(allCombos(b).every(c => valueOf(b, c.cells) === c.value && c.value >= 1 && Number.isInteger(c.value)));
});

test('같은 숫자 찾기: 외우기 단계엔 판이 보이고, 둘 다 다 외우면 가려진다(view에서 빠짐)', () => {
  const s = G.create(seeded(3), 0);
  let v = G.view(s, 1);
  assert.equal(v.stage, 'memorize'); assert.deepEqual(v.board, s.board); assert.equal(v.myTurn, true); assert.equal(v.target, null);
  assert.equal(v.memoMs, 30000);
  no(s, 0, { type: 'claim', cells: [0, 1, 2] }, '아직 외우는 중');
  ok(s, 0, { type: 'ready' });
  ok(s, 0, { type: 'ready' });   // 두 번 눌러도 괜찮음
  assert.equal(G.view(s, 0).myTurn, false); assert.equal(G.view(s, 1).oppReady, true);
  assert.equal(G.view(s, 0).board.filter(x => x != null).length, 16, '한 사람만 다 외우면 아직 보임');
  ok(s, 1, { type: 'ready' });
  v = G.view(s, 1);
  assert.equal(v.stage, 'play'); assert.equal(v.round, 1); assert.equal(v.myTurn, true);
  assert.ok(v.board.every(x => x === null), '맞히기 단계엔 판 내용 없음');
  assert.ok(allCombos(s.board).some(c => c.value === v.target), '목표는 만들 수 있는 값');
  no(s, 0, { type: 'ready' }, '외우기 끝남');
});

test('같은 숫자 찾기: 가려진 칸의 숫자·기호는 view 어디에도 새지 않는다', () => {
  const s = started(5);
  ok(s, 1, { type: 'claim', cells: answerOf(s) });   // 지난 라운드 세 칸만 공개
  const open = new Set(s.last.cells);
  // 공개 안 된 칸을 다른 값으로 바꿔도 화면 데이터가 똑같아야 한다
  const t = JSON.parse(JSON.stringify(s));
  t.board = t.board.map((x, i) => (open.has(i) ? x : typeof x === 'number' ? (x % 9) + 1 : x === '+' ? '×' : '+'));
  for (const seat of [0, 1]) {
    assert.deepEqual(G.view(t, seat), G.view(s, seat));
    const v = G.view(s, seat);
    assert.deepEqual(v.board.map((x, i) => x != null && i).filter(x => x !== false), [...open].sort((a, b) => a - b));
    assert.equal(render(v, ctx(seat)), render(G.view(t, seat), ctx(seat)), '화면도 똑같음');
  }
  // 틀린 부르기도 값을 드러내지 않음
  const u = started(6), w = wrongOf(u);
  ok(u, 0, { type: 'claim', cells: w });
  const u2 = JSON.parse(JSON.stringify(u));
  u2.board = u2.board.map(x => (typeof x === 'number' ? (x % 9) + 1 : x));
  for (const seat of [0, 1]) assert.deepEqual(G.view(u2, seat), G.view(u, seat));
});

test('같은 숫자 찾기: 맞히면 +1·세 칸 공개·다음 라운드(다음 라운드 결과가 나면 다시 가림)', () => {
  const s = started(7, 1);
  const t1 = s.target, a = answerOf(s);
  ok(s, 0, { type: 'claim', round: 1, cells: a });
  assert.deepEqual(s.pts, [1, 0]); assert.equal(s.round, 2);
  let v = G.view(s, 1);
  assert.equal(v.last.who, 'opp'); assert.equal(v.last.target, t1); assert.deepEqual(v.last.cells, a);
  assert.deepEqual(v.last.values, a.map(i => s.board[i]));
  assert.equal(G.view(s, 0).last.who, 'me');
  assert.deepEqual(a.map(i => v.board[i]), a.map(i => s.board[i]));
  assert.equal(v.myTurn, true); assert.equal(G.view(s, 0).myTurn, true, '새 라운드엔 둘 다 부를 수 있음');
  // 늦게 온 1라운드 부르기는 벌점 없이 거절
  no(s, 1, { type: 'claim', round: 1, cells: wrongOf(s) });
  assert.deepEqual(s.pts, [1, 0]); assert.equal(s.blocked[1], false);
  // 2라운드를 다른 세 칸으로 맞히면 1라운드 칸은 다시 가려짐
  const b = allCombos(s.board).find(c => c.value === s.target && c.cells.every(i => !a.includes(i)));
  if (b) {
    ok(s, 1, { type: 'claim', round: 2, cells: b.cells });
    v = G.view(s, 0);
    for (const i of a) assert.equal(v.board[i], null);
    assert.deepEqual(s.pts, [1, 1]);
  }
});

test('같은 숫자 찾기: 틀리면 −1(0 아래 없음)·이번 라운드 막힘, 둘 다 틀리면 정답 공개 후 다음 라운드', () => {
  const s = started(8);
  for (const cells of [undefined, 'x', [0, 1], [0, 1, 2, 3], [0, 0, 1], [0, 1, 16], [-1, 0, 1], [0, 1, 1.5], [0, 1, '2']]) no(s, 0, { type: 'claim', cells });
  for (const bad of [null, 'x', {}, { type: 'zzz' }]) no(s, 0, bad);
  // 칸 종류가 안 맞으면(기호 자리에 숫자 등) 틀린 것으로 침
  const numCell = s.board.findIndex(x => typeof x === 'number');
  const others = s.board.map((x, i) => i).filter(i => i !== numCell && typeof s.board[i] === 'number');
  ok(s, 0, { type: 'claim', cells: [numCell, others[0], others[1]] });
  assert.deepEqual(s.pts, [0, 0], '0점 아래로는 안 내려감'); assert.equal(s.blocked[0], true);
  assert.equal(G.view(s, 0).myTurn, false); assert.equal(G.view(s, 0).blocked, true); assert.equal(G.view(s, 1).oppBlocked, true);
  no(s, 0, { type: 'claim', cells: answerOf(s) }, '막힌 사람은 더 못 부름');
  assert.equal(s.round, 1);
  ok(s, 1, { type: 'claim', cells: wrongOf(s) });
  // 둘 다 틀림 → 정답 하나 공개, 다음 라운드
  assert.equal(s.round, 2); assert.deepEqual(s.blocked, [false, false]);
  const v = G.view(s, 0);
  assert.equal(v.last.who, 'none'); assert.equal(v.last.iMissed, true); assert.equal(v.last.oppMissed, true);
  assert.equal(valueOf(s.board, v.last.cells), v.last.target);
  // 점수가 있으면 1점 잃음
  s.pts = [2, 3];
  ok(s, 1, { type: 'claim', cells: wrongOf(s) });
  assert.deepEqual(s.pts, [2, 2]);
  ok(s, 0, { type: 'claim', cells: answerOf(s) });
  assert.deepEqual(s.pts, [3, 2]);
  assert.equal(G.view(s, 1).last.iMissed, true, '상대가 맞히기 전에 내가 틀렸음');
});

test('같은 숫자 찾기: 5점 먼저 내면 승리, 20라운드가 지나면 점수로(같으면 무승부)', () => {
  const s = started(9);
  s.pts = [GOAL - 1, 2];
  ok(s, 0, { type: 'claim', cells: answerOf(s) });
  assert.deepEqual(G.result(s), { winner: 0, score: [GOAL, 2], unit: '점', reason: `${GOAL}점을 먼저 냈어요.` });
  no(s, 1, { type: 'claim', cells: [0, 1, 2] }, '끝난 게임');
  const v = G.view(s, 1);
  assert.equal(v.over, true); assert.equal(v.stage, 'over'); assert.equal(v.myTurn, false);
  assert.deepEqual(v.board, s.board, '끝나면 판 전체 공개');

  const t = started(10);
  t.round = ROUNDS; t.pts = [1, 1];
  ok(t, 1, { type: 'claim', cells: answerOf(t) });
  assert.deepEqual(G.result(t), { winner: 1, score: [1, 2], unit: '점', reason: `${ROUNDS}라운드가 끝났어요.` });
  assert.equal(G.view(t, 0).round, ROUNDS);

  const u = started(11);
  u.round = ROUNDS; u.pts = [2, 2];
  ok(u, 0, { type: 'claim', cells: wrongOf(u) }); ok(u, 1, { type: 'claim', cells: wrongOf(u) });
  assert.equal(G.result(u).winner, -1); assert.deepEqual(G.result(u).score, [1, 1]);
  assert.equal(G.result(started(12)), null);
});

test('같은 숫자 찾기: 상태를 JSON으로 저장·복원해도 이어서 할 수 있음', () => {
  let s = G.create(seeded(13), 0);
  ok(s, 0, { type: 'ready' });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'ready' });
  ok(s, 1, { type: 'claim', cells: wrongOf(s) });
  s = JSON.parse(JSON.stringify(s));
  no(s, 1, { type: 'claim', cells: answerOf(s) });
  ok(s, 0, { type: 'claim', cells: answerOf(s) });
  assert.deepEqual(s.pts, [1, 0]); assert.equal(s.round, 2);
});

/** 무작위 선수: 외우기 화면에서 본 판을 기억해 두고(진짜 사람처럼), 맞히기 땐 가끔 기억으로 맞히고 가끔 아무 칸이나 부른다 */
function randomAction(v, rng, memory) {
  if (!v.myTurn) return null;
  if (v.stage === 'memorize') return { type: 'ready' };
  if (v.stage !== 'play') return null;
  if (memory && rng() < 0.35) {
    const hits = allCombos(memory).filter(c => c.value === v.target);
    if (hits.length) return { type: 'claim', round: v.round, cells: pick(rng, hits).cells };
  }
  const cells = [];
  while (cells.length < 3) { const i = Math.floor(rng() * 16); if (!cells.includes(i)) cells.push(i); }
  return { type: 'claim', round: rng() < 0.9 ? v.round : undefined, cells };
}
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.4) { const n = Math.floor(rng() * 4), sn = []; while (sn.length < n) { const i = Math.floor(rng() * 16); if (!sn.includes(i)) sn.push(i); } return { sn, snR: v.round }; }
  if (x < 0.5) return { sn: [0, 1, 2], snR: v.round - 1 };
  if (x < 0.6) return { sn: 'x', snR: 'y' };
  if (x < 0.7) return { sn: [0, 0, 99, -1, 2.5, 3, 4], snR: v.round };
  return {};
}

test('같은 숫자 찾기: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(31);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { goal: 0, rounds: 0, draw: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const memory = [null, null];
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 500, '끝나지 않음');
      if (steps % 17 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of rng() < 0.5 ? [0, 1] : [1, 0]) {
        const v = views[seat].game;
        if (v.stage === 'memorize') memory[seat] = v.board.slice();
        if (v.stage === 'play') assert.ok(v.board.filter(x => x != null).length <= 3, '맞히기 단계엔 많아야 세 칸만 보임');
        assert.equal(typeof render(v, ctx(seat, randomLocal(v, rng))), 'string');
        const a = randomAction(v, rng, memory[seat]);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 할 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const res = room.result;
    assert.ok([0, 1, -1].includes(res.winner)); assert.equal(typeof res.reason, 'string');
    assert.ok(res.score.every(n => n >= 0 && n <= GOAL));
    if (res.winner === -1) ends.draw++; else if (res.score[res.winner] === GOAL) ends.goal++; else ends.rounds++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.stage, 'over'); assert.equal(v.board.filter(x => x != null).length, 16);
      assert.match(render(v, ctx(seat)), /samenum-board/);
    }
  }
  assert.ok(ends.goal > 0, '5점 승리가 나와야');
});

test('같은 숫자 찾기 화면: 외우기(남은 시간·다 외웠어요), 세 칸 고르기·취소·부르기, 막힘, 끝', () => {
  const s = G.create(seeded(14), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="samenum-cell/g) || []).length, 16);
  const auto = attrs(html, 'auto-send');
  assert.deepEqual(auto, [{ type: 'ready' }]);
  assert.match(html, /class="countdown[^"]*"/); assert.match(html, /data-after-ms="30000"/); assert.match(html, /data-auto-key="samenum-memo"/);
  assert.deepEqual(attrs(html, 'send'), [{ type: 'ready' }]); assert.match(html, /다 외웠어요/);
  for (const x of s.board) assert.ok(html.includes(`>${x}<`) || html.includes(`>${x}</div>`), `외우기 화면에 ${x}`);
  ok(s, 0, { type: 'ready' });
  html = render(G.view(s, 0), ctx(0));
  assert.doesNotMatch(html, /data-auto-send/, '다 외운 뒤엔 시간 재기 없음'); assert.match(html, /상대가 외우는 중/);
  assert.match(render(G.view(s, 1), ctx(1)), /상대는 다 외웠어요/);
  ok(s, 1, { type: 'ready' });

  // 맞히기: 칸 고르기
  let v = G.view(s, 0);
  html = render(v, ctx(0));
  assert.match(html, new RegExp(`<b>${s.target}</b>`)); assert.match(html, /disabled>부르기/);
  let locs = attrs(html, 'local');
  assert.equal(locs.length, 16); assert.deepEqual(locs[5], { sn: [5], snR: 1 });
  html = render(v, ctx(0, { sn: [5, 2], snR: 1 }));
  locs = attrs(html, 'local');
  assert.ok(locs.some(l => JSON.stringify(l) === JSON.stringify({ sn: [2], snR: 1 })), '고른 칸을 다시 누르면 취소');
  assert.ok(locs.some(l => JSON.stringify(l) === JSON.stringify({ sn: [5, 2, 9], snR: 1 })));
  assert.match(html, /samenum-order">1</); assert.match(html, /samenum-order">2</);
  html = render(v, ctx(0, { sn: [5, 2, 9], snR: 1 }));
  assert.deepEqual(attrs(html, 'send-local'), [{ type: 'claim', round: 1, cells: '$sn' }]);
  assert.equal(attrs(html, 'local').filter(l => l.sn && l.sn.length === 4).length, 0, '세 칸 넘게는 못 고름');
  assert.equal(attrs(render(v, ctx(0, { sn: [5, 2, 9], snR: 0 })), 'send-local').length, 0, '지난 라운드 선택은 무시');
  assert.equal(attrs(render(v, ctx(0, { sn: [5, 5, 9], snR: 1 })), 'send-local').length, 0, '이상한 선택은 무시');
  // 화면이 보내는 행동(local 채움)을 그대로 받아 줌
  ok(s, 0, { type: 'claim', round: 1, cells: wrongOf(s) });
  html = render(G.view(s, 0), ctx(0, { sn: [1, 2, 3], snR: 1 }));
  assert.match(html, /틀려서 더 못 불러요/); assert.equal(attrs(html, 'local').length, 0); assert.equal(attrs(html, 'send-local').length, 0);
  assert.match(render(G.view(s, 1), ctx(1)), /상대는 이번 라운드에 틀려서/);
  ok(s, 1, { type: 'claim', round: 1, cells: answerOf(s) });
  html = render(G.view(s, 0), ctx(0));
  assert.match(html, /1라운드 · 목표 \d+: 상대가 맞혔어요/); assert.match(html, /samenum-open/);
  assert.equal((html.match(/samenum-open/g) || []).length, 3);
  // 끝
  s.pts = [GOAL - 1, 0];
  ok(s, 0, { type: 'claim', cells: answerOf(s) });
  html = render(G.view(s, 1), ctx(1, { sn: [1, 2, 3], snR: 2 }));
  assert.match(html, /판 전체를 공개/); assert.equal(attrs(html, 'local').length + attrs(html, 'send').length + attrs(html, 'send-local').length, 0);
  assert.equal((html.match(/samenum-hidden/g) || []).length, 0);
});
