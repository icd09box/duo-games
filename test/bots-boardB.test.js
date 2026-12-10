// 묶음 boardB '보통' 컴퓨터: 사목·리버시·점과 상자·만칼라·모리스·호랑이와 염소·벽 쌓기
// 1) 요령 장면(이기기·막기·모서리·상자·한 번 더·한 줄·잡기·길 거리) 2) 보통 vs 쉬움 20판(선 번갈아) 승률
// 3) 보통끼리 2판이 막힘 없이 끝남 4) 한 번 고르는 시간. 일곱 게임 모두 숨긴 정보·동시 행동이 없어 perfect: true.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { chooseActions } from '../js/bot.js';
import { BOTS } from '../js/bots/index.js';
import { GAMES } from '../js/games/index.js';
import { freeLines, wouldClose, boxesBeside } from '../js/games/dots.js';
import four from '../js/bots/four.js';
import reversi from '../js/bots/reversi.js';
import dots from '../js/bots/dots.js';
import mancala from '../js/bots/mancala.js';
import morris from '../js/bots/morris.js';
import tiger from '../js/bots/tiger.js';
import walls from '../js/bots/walls.js';

const MINE = { four, reversi, dots, mancala, morris, tiger, walls };
for (const [id, mod] of Object.entries(MINE)) BOTS[id] = mod;

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

/** 게임을 시작하고 상태를 손본 방(자리 0이 먼저) */
function roomWith(id, edit) {
  const room = new Room(() => {}, { rng: seeded(1) });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id }); room.act(0, { type: 'start' });
  if (edit) edit(room.state);
  return room;
}
const best = (room, seat = 0, seed = 3) => chooseActions(room, seat, 'normal', seeded(seed), {})[0];

/** 컴퓨터 둘이 끝까지(test/bot.test.js의 playOut + 보통 자리 고르는 시간 재기) */
function playOut(id, levels, seed, stat, maxActs = 4000) {
  const rnd = seeded(seed);
  const room = new Room(() => {}, { rng: rnd });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id }); room.act(0, { type: 'start' });
  const mems = [{}, {}];
  let acts = 0, idle = 0;
  while (room.phase === 'playing' && acts < maxActs) {
    const order = [0, 1].filter(s => room.viewFor(s).game?.myTurn);
    const tryOrder = order.length ? order : [0, 1];
    let moved = false;
    for (const s of tryOrder) {
      const t0 = performance.now();
      const list = chooseActions(room, s, levels[s], rnd, mems[s]);
      const dt = performance.now() - t0;
      if (stat && levels[s] === 'normal') { stat.n++; stat.ms += dt; stat.max = Math.max(stat.max, dt); }
      for (const a of list) { if (room.act(s, a).ok) { moved = true; break; } }
      if (moved) break;
    }
    if (!moved) { idle++; if (idle > 2) break; } else { idle = 0; acts++; }
  }
  return { room, acts };
}

test('boardB: 일곱 게임 모두 perfect(숨긴 정보·동시 행동 없음)', () => {
  for (const [id, mod] of Object.entries(MINE)) {
    assert.equal(mod.perfect, true, id);
    assert.equal(typeof mod.pick, 'function', id);
  }
});

// ---- 요령 장면 ----
test('사목: 바로 이기는 열을 두고, 상대가 바로 잇는 열은 막는다', () => {
  const win = roomWith('four', s => {
    s.grid[5][0] = s.grid[5][1] = s.grid[5][2] = 0;           // 내 돌 셋(가로)
    s.grid[5][6] = s.grid[4][6] = s.grid[3][6] = 1;           // 상대도 셋(세로)
    s.turn = 0;
  });
  assert.deepEqual(best(win), { type: 'drop', col: 3 });
  const block = roomWith('four', s => {
    s.grid[5][5] = s.grid[4][5] = s.grid[3][5] = 1;           // 상대 세로 셋
    s.grid[5][0] = s.grid[4][0] = s.grid[5][2] = 0;
    s.turn = 0;
  });
  assert.deepEqual(best(block), { type: 'drop', col: 5 });
});

test('사목: 상대가 이길 칸 바로 아래에는 넣지 않는다', () => {
  // 상대가 (4,3)에 넣으면 가로 넷(4,0~3) — 3열은 아직 한 칸 비어 내가 넣으면 상대에게 자리를 내준다
  const room = roomWith('four', s => {
    s.grid[5][0] = 0; s.grid[5][1] = 0; s.grid[5][2] = 1; s.grid[5][4] = 0; s.grid[5][6] = 1;
    s.grid[4][0] = 1; s.grid[4][1] = 1; s.grid[4][2] = 1;
    s.grid[4][4] = 0; s.grid[3][4] = 1;
    s.turn = 0;
  });
  for (const seed of [1, 2, 3, 4, 5]) assert.notDeepEqual(best(room, 0, seed), { type: 'drop', col: 3 }, `seed ${seed}`);
});

test('리버시: 많이 뒤집는 수보다 모서리를 잡는다', () => {
  const room = roomWith('reversi', s => {
    s.board = Array.from({ length: 8 }, () => Array(8).fill(null));
    s.board[1][1] = 1; s.board[2][2] = 0;                      // (0,0) 모서리: 하나 뒤집음
    s.board[4][3] = s.board[4][4] = s.board[4][5] = 1; s.board[4][6] = 0;   // (4,2): 셋 뒤집음
    s.board[6][6] = 1; s.board[7][7] = 0;
    s.turn = 0;
  });
  assert.deepEqual(best(room), { type: 'place', r: 0, c: 0 });
});

test('점과 상자: 닫히는 상자는 가져가고, 아니면 셋째 변을 피한다', () => {
  const take = roomWith('dots', s => { s.hLines[0][0] = 1; s.hLines[1][0] = 1; s.vLines[0][0] = 1; s.turn = 0; });
  assert.deepEqual(best(take), { type: 'line', d: 'v', r: 0, c: 1 });
  const safe = roomWith('dots', s => { s.hLines[2][2] = 1; s.hLines[3][2] = 1; s.turn = 0; });   // 상자 (2,2)에 변 둘
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const a = best(safe, 0, seed);
    assert.ok(!(a.d === 'v' && a.r === 2 && (a.c === 2 || a.c === 3)), `seed ${seed}: 셋째 변 ${JSON.stringify(a)}`);
  }
});

test('점과 상자: 안전한 선이 없으면 가장 적게 내준다(게임 규칙으로 센 값과 비교)', () => {
  // 안전한 선(셋째 변을 안 주는 선)을 무작위로 다 쓴 판을 만들고, 고른 선이 내주는 상자 수가 최소인지 본다
  const g = GAMES.dots;
  const safeOf = st => freeLines(st).filter(l => boxesBeside(l.d, l.r, l.c).every(([y, x]) =>
    [st.hLines[y][x], st.hLines[y + 1][x], st.vLines[y][x], st.vLines[y][x + 1]].filter(v => v !== -1).length <= 1));
  /** 이 선을 그은 뒤 상대가 연달아 가져가는 상자 수(게임 규칙 그대로) */
  const giveaway = (st, l) => {
    const s = JSON.parse(JSON.stringify(st)), me = s.turn, op = 1 - me, before = s.score[op];
    g.act(s, me, { type: 'line', ...l });
    for (let k = 0; k < 60 && !s.over && s.turn === op; k++) {
      const c = freeLines(s).find(x => wouldClose(s, x.d, x.r, x.c) > 0);
      if (!c) break;
      g.act(s, op, { type: 'line', ...c });
    }
    return s.score[op] - before;
  };
  for (const seed of [1, 2, 3]) {
    const rnd = seeded(seed);
    const room = roomWith('dots');
    for (let safe = safeOf(room.state); safe.length; safe = safeOf(room.state)) {
      const l = safe[Math.floor(rnd() * safe.length)];
      assert.equal(room.act(room.state.turn, { type: 'line', ...l }).ok, true);
    }
    const st = room.state, free = freeLines(st);
    assert.ok(!free.some(l => wouldClose(st, l.d, l.r, l.c) > 0), '가져갈 상자는 없는 판');
    const costs = free.map(l => giveaway(st, l)), least = Math.min(...costs);
    const a = best(room, st.turn, seed);
    const got = giveaway(st, { d: a.d, r: a.r, c: a.c });
    assert.equal(got, least, `seed ${seed}: 고른 선이 ${got}개를 내줌(최소 ${least}, 선마다 ${costs.join(',')})`);
  }
});

test('만칼라: 첫 수는 창고에 끝나 한 번 더 하는 구멍, 잡기가 크면 잡는다', () => {
  assert.deepEqual(best(roomWith('mancala')), { type: 'sow', pit: 2 });   // 씨앗 4개 → 3·4·5·창고
  const cap = roomWith('mancala', s => {
    // 자리 0: 구멍 0에 1개 → 구멍 1(빈)에 끝나 맞은편(11)의 9개를 잡는다
    s.board = [1, 0, 0, 0, 0, 2, 10, 1, 1, 1, 1, 9, 1, 10];
    s.turn = 0;
  });
  assert.deepEqual(best(cap), { type: 'sow', pit: 0 });
});

test('모리스: 한 줄을 완성하고, 상대의 두 개 줄은 막고, 뗄 땐 상대 두 개 줄의 말', () => {
  const mill = roomWith('morris', s => { s.board[0] = s.board[1] = 0; s.board[16] = s.board[17] = 1; s.hand = [7, 7]; s.turn = 0; });
  assert.deepEqual(best(mill), { type: 'place', p: 2 });
  const block = roomWith('morris', s => { s.board[0] = 0; s.board[12] = 0; s.board[8] = s.board[9] = 1; s.hand = [7, 7]; s.turn = 0; });
  assert.deepEqual(best(block), { type: 'place', p: 10 });
  const rm = roomWith('morris', s => {
    s.board[0] = s.board[1] = s.board[2] = 0;                  // 방금 한 줄
    s.board[8] = s.board[9] = 1; s.board[20] = 1;              // 상대: 8·9는 10만 채우면 한 줄
    s.hand = [6, 6]; s.removing = true; s.turn = 0;
  });
  const a = best(rm);
  assert.equal(a.type, 'remove');
  assert.ok(a.p === 8 || a.p === 9, `두 개 줄 말을 떼야: ${a.p}`);
});

test('호랑이와 염소: 호랑이는 잡을 수 있으면 잡고, 염소는 잡힐 자리를 막는다', () => {
  // 자리 0 = 염소(먼저), 자리 1 = 호랑이
  const tig = roomWith('tiger', s => { s.board[1] = 'g'; s.board[7] = 'g'; s.hand = 18; s.turn = 1; });
  const a = best(tig, 1);
  assert.deepEqual(a, { type: 'move', from: 0, to: 2 });   // 0의 호랑이가 1의 염소를 넘어 2로
  tig.act(1, a);
  assert.equal(tig.state.captured, 1);
  const goat = roomWith('tiger', s => { s.board[1] = 'g'; s.hand = 19; s.turn = 0; });   // 0의 호랑이가 1을 넘어 2로 뛸 수 있다
  assert.deepEqual(best(goat, 0), { type: 'place', p: 2 });
});

test('벽 쌓기: 길 거리 비교 — 내 쪽이 넓게 갈리는 마지막 벽을 세워 이긴다', () => {
  // 3행과 4행 사이를 벽으로 막고 3열만 열어 둠. 위(28칸)에 내 말 넷, 아래(21칸)에 상대 말 넷
  const room = roomWith('walls', s => {
    s.phase = 'main'; s.placed = 4; s.turn = 0;
    s.pieces = [[[0, 0], [1, 5], [2, 2], [3, 3]], [[4, 0], [5, 5], [6, 2], [6, 6]]];
    for (let c = 0; c < 7; c++) if (c !== 3) s.hw[3][c] = 1;
  });
  const a = best(room);
  assert.equal(room.act(0, a).ok, true);
  assert.equal(room.phase, 'over', `끝나야: ${JSON.stringify(a)}`);
  assert.equal(room.result.winner, 0);
  assert.deepEqual(room.result.score, [28, 21]);
});

// ---- 보통 vs 쉬움 20판, 보통끼리 2판, 고르는 시간 ----
const GAMES_B = ['four', 'reversi', 'dots', 'mancala', 'morris', 'tiger', 'walls'];   // 모두 실력 게임: 기준 65%
const report = [];

for (const id of GAMES_B) {
  test(`${id}: 보통 vs 쉬움 20판(선 번갈아) 승률 ≥ 65% · 한 번 고르기 150ms 안`, () => {
    // 고르는 시간: pick만(요령) · chooseActions 전체(엔진의 버튼 따라가기 포함) 따로 잰다
    const mod = MINE[id], pickStat = { n: 0, ms: 0, max: 0 };
    BOTS[id] = { ...mod, pick(v, c, ctx) { const t0 = performance.now(); try { return mod.pick(v, c, ctx); } finally { const dt = performance.now() - t0; pickStat.n++; pickStat.ms += dt; pickStat.max = Math.max(pickStat.max, dt); } } };
    const stat = { n: 0, ms: 0, max: 0 };
    let pts = 0, w = 0, d = 0, l = 0;
    try {
      for (let i = 0; i < 20; i++) {
        const ns = i % 2;                                       // 보통 자리(0이면 먼저)
        const levels = ns === 0 ? ['normal', 'easy'] : ['easy', 'normal'];
        const { room, acts } = playOut(id, levels, 500 + i, stat);
        assert.equal(room.phase, 'over', `${id} 판 ${i}: ${acts}수 뒤에도 안 끝남`);
        const win = room.result.winner;
        if (win === ns) { pts += 1; w++; } else if (win === -1) { pts += 0.5; d++; } else l++;
      }
    } finally { BOTS[id] = mod; }
    const rate = pts / 20, pAvg = pickStat.ms / pickStat.n, avg = stat.ms / stat.n;
    report.push(`${id}: 보통 승률 ${(rate * 100).toFixed(0)}% (${w}승 ${d}무 ${l}패) · pick 평균 ${pAvg.toFixed(2)}ms 최대 ${pickStat.max.toFixed(1)}ms`
      + ` · chooseActions 전체 평균 ${avg.toFixed(2)}ms 최대 ${stat.max.toFixed(1)}ms`);
    assert.ok(rate >= 0.65, `${id} 승률 ${rate}`);
    assert.ok(pickStat.max < 1000, `${id} pick 최대 ${pickStat.max.toFixed(1)}ms`);   // 최대는 여러 테스트가 동시에 돌 때 GC·부하로 튀어서 1초만 막는다(평균 150ms가 진짜 기준)
    assert.ok(avg < 150, `${id} 고르기 평균 ${avg.toFixed(1)}ms`);
  });

  test(`${id}: 보통끼리 2판이 막힘 없이 끝난다`, () => {
    for (const seed of [41, 42]) {
      const { room, acts } = playOut(id, ['normal', 'normal'], seed);
      assert.equal(room.phase, 'over', `${id} seed ${seed}: ${acts}수 뒤에도 안 끝남`);
    }
  });
}

test('boardB 결과 요약', t => { for (const line of report) t.diagnostic(line); });
