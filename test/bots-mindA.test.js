// 컴퓨터 '보통' 요령(묶음 mindA): 기억의 미로·같은 숫자 찾기·육각 숫자·수식 피라미드·셋 맞추기·같은 그림 찾기·숫자 야구.
// 게임마다 보통 vs 쉬움 20판(보통 자리를 번갈아), 보통끼리 2판이 막힘 없이 끝나는지, 숨김(상대 비밀만 다른 두 판에서
// 화면이 같으면 pick도 같음), 한 번 고르는 시간(pick, 150ms 안쪽)을 본다.
// 쉬움 쪽의 버튼 읽기(candidates)가 한 번에 30~50ms라 판을 worker 여러 개로 나눠 동시에 돈다(같은 파일이 worker로도 돈다).
import { isMainThread, Worker, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import { chooseActions, candidates } from '../js/bot.js';
import { BOTS } from '../js/bots/index.js';
import maze from '../js/bots/maze.js';
import samenum from '../js/bots/samenum.js';
import hexagon from '../js/bots/hexagon.js';
import pyramid from '../js/bots/pyramid.js';
import gyulhap from '../js/bots/gyulhap.js';
import pairs from '../js/bots/pairs.js';
import baseball from '../js/bots/baseball.js';
import { judge } from '../js/games/baseball.js';

const MINE = { maze, samenum, hexagon, pyramid, gyulhap, pairs, baseball };
Object.assign(BOTS, MINE);   // 등록은 테스트에서만(js/bots/index.js는 따로 등록)

const GAMES_VS_EASY = 20;
// 실력 게임은 보통 승률 ≥ 65%(무승부는 반). 여기 일곱 개는 모두 실력(기억·계산·추리) 쪽이다
const MIN_RATE = { maze: 0.65, samenum: 0.65, hexagon: 0.65, pyramid: 0.65, gyulhap: 0.65, pairs: 0.65, baseball: 0.65 };
// 판 하나가 무거운 게임은 worker 하나에 적은 판만. COST = 보통 vs 쉬움 한 판에 드는 대략의 초(혼자 돌 때)
const CHUNK = { maze: 10, samenum: 10, hexagon: 7, pyramid: 4, gyulhap: 3, pairs: 20, baseball: 7 };
const COST = { maze: 0.45, samenum: 0.25, hexagon: 0.6, pyramid: 1.6, gyulhap: 2, pairs: 0.01, baseball: 0.55 };
const PICK_MS = 150;

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
const clone = o => JSON.parse(JSON.stringify(o));

function newRoom(id, rnd) {
  const room = new Room(() => {}, { rng: rnd });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id }); room.act(0, { type: 'start' });
  return room;
}

/** 한 수: 둘 다 둘 수 있으면(빨리 하기·외우기) 먼저 할 자리를 무작위로. 보통이 고른 수가 안 먹히면 LocalSession처럼 쉬움 목록으로 한 번 더. 둔 게 있으면 true */
function step(room, levels, rnd, mems) {
  const order = [0, 1].filter(s => room.viewFor(s).game?.myTurn);
  const tryOrder = order.length ? order : [0, 1];
  if (tryOrder.length === 2 && rnd() < 0.5) tryOrder.reverse();
  for (const s of tryOrder) {
    for (const level of levels[s] === 'normal' ? ['normal', 'easy'] : ['easy']) {
      for (const a of chooseActions(room, s, level, rnd, mems[s])) if (room.act(s, a).ok) return true;
    }
  }
  return false;
}

/** bot.test.js의 playOut과 같되, 동시에 둘 수 있을 땐 먼저 할 자리를 무작위로 */
function playOut(id, levels, seed, maxActs = 4000) {
  const rnd = seeded(seed), room = newRoom(id, rnd), mems = [{}, {}];
  let acts = 0, idle = 0;
  while (room.phase === 'playing' && acts < maxActs) {
    if (!step(room, levels, rnd, mems)) { idle++; if (idle > 2) break; } else { idle = 0; acts++; }
  }
  return { room, acts };
}

/** worker 한 개의 일: 보통 vs 쉬움 몇 판(또는 보통끼리) + 고르는 시간 */
function runJob({ id, mode, games }) {
  const mod = MINE[id], time = { ms: 0, n: 0, max: 0 };
  BOTS[id] = { ...mod, pick(v, cands, ctx) {
    const t = performance.now();
    try { return mod.pick(v, cands, ctx); } finally { const d = performance.now() - t; time.ms += d; time.n++; time.max = Math.max(time.max, d); }
  } };
  const out = [];
  for (const g of games) {
    if (mode === 'easy') {
      const ns = g % 2, levels = ns === 0 ? ['normal', 'easy'] : ['easy', 'normal'];
      const { room, acts } = playOut(id, levels, 1000 + g * 7);
      const w = room.result ? room.result.winner : null;
      out.push({ g, phase: room.phase, acts, outcome: w === ns ? 'win' : w === 1 - ns ? 'loss' : 'draw' });
    } else {
      const { room, acts } = playOut(id, ['normal', 'normal'], 5000 + g);
      out.push({ g, phase: room.phase, acts });
    }
  }
  return { id, mode, out, time };
}

if (!isMainThread) {
  parentPort.postMessage(runJob(workerData));
} else {
  const { test } = await import('node:test');
  const assert = (await import('node:assert/strict')).default;
  const IDS = Object.keys(MINE);

  // 일감: 게임별 보통 vs 쉬움 20판을 CHUNK판씩 + 보통끼리 2판
  const jobs = [];
  for (const id of IDS) {
    for (let g = 0; g < GAMES_VS_EASY; g += CHUNK[id]) jobs.push({ id, mode: 'easy', games: Array.from({ length: Math.min(CHUNK[id], GAMES_VS_EASY - g) }, (_, k) => g + k) });
    jobs.push({ id, mode: 'normal', games: [0, 1] });
  }
  jobs.sort((a, b) => b.games.length * COST[b.id] - a.games.length * COST[a.id]);   // 무거운 일부터
  const runAll = () => new Promise((resolve, reject) => {
    const limit = Math.max(2, Math.min(jobs.length, availableParallelism()));
    const results = [];
    let next = 0, running = 0;
    const launch = () => {
      while (running < limit && next < jobs.length) {
        const job = jobs[next++];
        running++;
        const w = new Worker(new URL(import.meta.url), { workerData: job });
        w.once('message', r => { results.push(r); });
        w.once('error', reject);
        w.once('exit', code => {
          running--;
          if (code !== 0) return reject(new Error(`${job.id} worker 종료 코드 ${code}`));
          if (results.length === jobs.length) resolve(results); else launch();
        });
      }
    };
    launch();
  });
  const all = runAll();
  const merged = async (id, mode) => {
    const rs = (await all).filter(r => r.id === id && r.mode === mode);
    const time = rs.reduce((t, r) => ({ ms: t.ms + r.time.ms, n: t.n + r.time.n, max: Math.max(t.max, r.time.max) }), { ms: 0, n: 0, max: 0 });
    return { out: rs.flatMap(r => r.out).sort((a, b) => a.g - b.g), time };
  };

  // ── 숨김: 상대 비밀(가려진 칸·벽·패·다음 판)만 다른 두 판에서 컴퓨터 자리 화면이 같으면 고른 수도 같아야 한다 ──
  // (worker들이 판을 도는 동안 먼저 돈다)
  /** 보통끼리 steps수 둔 판과 그때까지의 기억 */
  function prefix(id, seed, steps) {
    const rnd = seeded(seed), room = newRoom(id, rnd), mems = [{}, {}];
    for (let k = 0; k < steps && room.phase === 'playing'; k++) step(room, ['normal', 'normal'], rnd, mems);
    return { room, mems };
  }
  function roomWith(id, state) { const room = newRoom(id, seeded(3)); room.state = clone(state); return room; }
  /** 숨긴 것만 바꾼 두 판: 화면이 같아야 하고, 같은 시드·같은 기억이면 pick도 같아야 한다.
   *  (일곱 요령 모두 cands: false라 엔진도 빈 후보 목록으로 pick을 부른다. 같은 조건으로 pick만 비교한다) */
  function assertHidden(id, room, mems, seat, hide) {
    const a = clone(room.state), b = hide(clone(a));
    assert.notDeepEqual(a, b, `${id}: 바꾼 게 없음`);
    const ra = roomWith(id, a), rb = roomWith(id, b);
    const va = ra.viewFor(seat).game, vb = rb.viewFor(seat).game;
    assert.deepEqual(va, vb, `${id}: 숨긴 것만 바꿨는데 화면이 다름`);
    assert.ok(va.myTurn, `${id}: 컴퓨터 차례가 아님`);
    assert.equal(MINE[id].cands, false);
    for (const seed of [7, 8, 9]) {
      const run = (r, v) => MINE[id].pick(v, [], { rnd: seeded(seed), seat, mem: clone(mems[seat]), candidates: (w, who = seat) => candidates(id, w, who, { rnd: seeded(seed) }) });
      const x = run(ra, clone(va)), y = run(rb, clone(vb));
      assert.ok(x != null, `${id}: 고른 수가 없음`);
      assert.deepEqual(x, y, `${id}: 화면이 같은데 고른 수가 다름(숨긴 정보를 읽음)`);
      const first = Array.isArray(x) ? x[0] : x;
      assert.ok(roomWith(id, a).act(seat, first).ok, `${id}: 고른 수 ${JSON.stringify(first)}를 둘 수 없음`);
    }
  }
  const myTurnSeat = room => [0, 1].find(s => room.viewFor(s).game?.myTurn);
  const swapHidden = (arr, hidden) => {   // 가려진 두 칸(값이 다른)을 맞바꾼다
    for (const i of hidden) for (const j of hidden) if (i < j && arr[i] !== arr[j]) { [arr[i], arr[j]] = [arr[j], arr[i]]; return arr; }
    throw new Error('맞바꿀 가려진 칸이 없음');
  };

  test('숨김: 기억의 미로 — 안 가 본 변의 벽만 다른 두 미로', () => {
    const { room, mems } = prefix('maze', 21, 12), seat = myTurnSeat(room);
    assertHidden('maze', room, mems, seat, s => {
      const seen = new Set(Object.keys(s.seen[seat]));
      for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) if (!seen.has(`h${r}-${c}`)) { s.hw[r][c] = 1 - s.hw[r][c]; return s; }
      throw new Error('안 본 변이 없음');
    });
  });
  test('숨김: 같은 숫자 찾기 — 가려진 칸만 다른 두 판', () => {
    const { room, mems } = prefix('samenum', 22, 4), seat = myTurnSeat(room);
    assert.equal(room.state.stage, 'play');
    const open = new Set(room.state.last ? room.state.last.cells : []);
    assertHidden('samenum', room, mems, seat, s => { swapHidden(s.board, s.board.map((_, i) => i).filter(i => !open.has(i))); return s; });
  });
  test('숨김: 육각 숫자 — 가려진 숫자만 다른 두 판', () => {
    const { room, mems } = prefix('hexagon', 23, 5), seat = myTurnSeat(room);
    assert.equal(room.state.stage, 'play');
    const v = room.viewFor(seat).game;
    assertHidden('hexagon', room, mems, seat, s => { swapHidden(s.nums, v.nums.map((x, i) => (x == null ? i : -1)).filter(i => i >= 0)); return s; });
  });
  test('숨김: 수식 피라미드 — 다음 라운드 목표만 다른 두 판', () => {
    const { room, mems } = prefix('pyramid', 24, 3), seat = myTurnSeat(room);
    assert.ok(room.state.round < 5);
    assertHidden('pyramid', room, mems, seat, s => { s.targets[4] = s.targets[4] + 1000; return s; });
  });
  test('숨김: 셋 맞추기 — 다음 라운드 판만 다른 두 판', () => {
    const { room, mems } = prefix('gyulhap', 25, 3), seat = myTurnSeat(room);
    assert.ok(room.state.round < 5);
    assertHidden('gyulhap', room, mems, seat, s => { s.boards[4] = s.boards[4].slice().reverse(); return s; });
  });
  test('숨김: 같은 그림 찾기 — 엎어진 카드 그림만 다른 두 판', () => {
    const { room, mems } = prefix('pairs', 26, 9), seat = myTurnSeat(room);
    const v = room.viewFor(seat).game;
    assertHidden('pairs', room, mems, seat, s => { swapHidden(s.cards, v.cards.map((x, i) => (x.state === 'down' ? i : -1)).filter(i => i >= 0)); return s; });
  });
  test('숨김: 숫자 야구 — 상대 비밀 수만 다른 두 판(지금까지 결과는 같게)', () => {
    const { room, mems } = prefix('baseball', 27, 4), seat = myTurnSeat(room);
    assert.equal(room.state.stage, 'play');
    assertHidden('baseball', room, mems, seat, s => {
      const op = 1 - seat, mine = s.guesses[seat];
      for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) for (let c = 0; c < 10; c++) for (let d = 0; d < 10; d++) {
        const code = [a, b, c, d];
        if (new Set(code).size < 4 || code.join() === s.secrets[op].join()) continue;
        if (mine.every(g => { const r = judge(code, g.d); return r.s === g.s && r.b === g.b; })) { s.secrets[op] = code; return s; }
      }
      throw new Error('같은 결과를 내는 다른 비밀 수가 없음');
    });
  });

  for (const id of IDS) {
    const title = GAMES[id].title;
    test(`보통 vs 쉬움 ${GAMES_VS_EASY}판(보통 자리 번갈아): ${title}`, async t => {
      const { out, time } = await merged(id, 'easy');
      assert.equal(out.length, GAMES_VS_EASY);
      for (const r of out) assert.equal(r.phase, 'over', `${id} ${r.g}판: ${r.acts}수 뒤에도 안 끝남`);
      const win = out.filter(r => r.outcome === 'win').length, draw = out.filter(r => r.outcome === 'draw').length;
      const rate = (win + draw / 2) / out.length, avg = time.ms / Math.max(1, time.n);
      t.diagnostic(`${id} 보통 승 ${win} · 무 ${draw} · 패 ${out.length - win - draw} → 승률 ${(rate * 100).toFixed(0)}% · 고르기 평균 ${avg.toFixed(2)}ms(최대 ${time.max.toFixed(1)}ms, ${time.n}번)`);
      assert.ok(rate >= MIN_RATE[id], `${id} 보통 승률 ${(rate * 100).toFixed(0)}% < ${MIN_RATE[id] * 100}%`);
      assert.ok(avg < PICK_MS, `${id} 고르기 평균 ${avg.toFixed(1)}ms`);
    });
    test(`보통끼리 2판 막힘 없이 끝남: ${title}`, async () => {
      const { out } = await merged(id, 'normal');
      for (const r of out) assert.equal(r.phase, 'over', `${id} 보통끼리 ${r.g}판: ${r.acts}수 뒤에도 안 끝남(막힘)`);
    });
  }
}
