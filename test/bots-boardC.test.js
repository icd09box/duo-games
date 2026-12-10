// 컴퓨터 '보통' 요령(묶음 boardC): 열두 칸 장기·거울 레이저·레일 잇기·선 긋기·이동 카드 장기·눈치 윷놀이·기억 오목·입찰 오목.
// 게임마다 보통 vs 쉬움 20판(보통 자리를 번갈아 → 선이 번갈아 바뀜) 승률, 보통끼리 2판이 막힘 없이 끝나는지,
// 한 번 고르는 시간(pick, 150ms 안쪽), 숨긴 정보가 있는 게임(perfect: false)은 상대 비밀만 다른 두 판에서
// 화면이 같으면 pick도 같은지 본다. 엔진의 버튼 읽기가 한 번에 수~수십 ms라 판은 worker 여러 개로 나눠 동시에 돈다
// (같은 파일이 worker로도 돈다).
import { isMainThread, Worker, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import { chooseActions, candidates } from '../js/bot.js';
import { BOTS } from '../js/bots/index.js';
import { movesFor } from '../js/games/yut.js';
import { emptyTriples } from '../js/games/omok-util.js';
import janggi12 from '../js/bots/janggi12.js';
import laser from '../js/bots/laser.js';
import rail from '../js/bots/rail.js';
import link from '../js/bots/link.js';
import cardjang from '../js/bots/cardjang.js';
import yut from '../js/bots/yut.js';
import blindomok from '../js/bots/blindomok.js';
import bidomok from '../js/bots/bidomok.js';

const MINE = { janggi12, laser, rail, link, cardjang, yut, blindomok, bidomok };
Object.assign(BOTS, MINE);   // 등록은 테스트에서만(js/bots/index.js는 따로 등록)

const GAMES_VS_EASY = 20;
// 실력 게임은 보통 승률 ≥ 65%, 운이 큰 게임(윷: 몰래 면 고르기 + 결과가 바로 갈림)은 ≥ 50%. 무승부는 반
const MIN_RATE = { janggi12: 0.65, laser: 0.65, rail: 0.65, link: 0.65, cardjang: 0.65, yut: 0.5, blindomok: 0.65, bidomok: 0.65 };
// 숨긴 패·몰래 내기·안 보이는 돌·덱이 있으면 false
const PERFECT = { janggi12: true, laser: true, rail: true, link: true, cardjang: false, yut: false, blindomok: false, bidomok: false };
// worker 하나에 몇 판씩(판 하나가 무거운 게임은 적게). COST = 보통 vs 쉬움 한 판에 드는 대략의 초(혼자 돌 때)
const CHUNK = { janggi12: 20, laser: 5, rail: 10, link: 5, cardjang: 20, yut: 20, blindomok: 7, bidomok: 3 };
const COST = { janggi12: 0.01, laser: 0.13, rail: 0.07, link: 0.2, cardjang: 0.03, yut: 0.04, blindomok: 0.1, bidomok: 0.4 };
const PICK_MS = 150;

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
const clone = o => JSON.parse(JSON.stringify(o));

function newRoom(id, rnd) {
  const room = new Room(() => {}, { rng: rnd });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id }); room.act(0, { type: 'start' });
  return room;
}

/** 컴퓨터 둘이 끝까지(test/bot.test.js의 playOut과 같되, 앱(LocalSession)처럼 보통이 못 찾으면 쉬움 목록으로 한 번 더) */
function playOut(id, levels, seed, maxActs = 4000) {
  const rnd = seeded(seed), room = newRoom(id, rnd), mems = [{}, {}];
  let acts = 0, idle = 0;
  const tryLevel = (s, level) => { for (const a of chooseActions(room, s, level, rnd, mems[s])) if (room.act(s, a).ok) return true; return false; };
  while (room.phase === 'playing' && acts < maxActs) {
    const order = [0, 1].filter(s => room.viewFor(s).game?.myTurn);
    const tryOrder = order.length ? order : [0, 1];
    let moved = false;
    for (const s of tryOrder) {
      moved = tryLevel(s, levels[s]) || (levels[s] === 'normal' && tryLevel(s, 'easy'));
      if (moved) break;
    }
    // 엔진의 버튼 읽기는 시간 예산(90ms)이 있어 기계가 바쁘면 선 긋기처럼 여러 번 눌러야 하는 행동을 하나도 못 찾을 때가 있다
    // → 쉬움 쪽이 빈손이면 몇 번 더 시도한다(연속 실패 30번이면 막힘으로 본다)
    if (!moved) { idle++; if (idle > 30) break; } else { idle = 0; acts++; }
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
    const limit = Math.max(2, Math.min(jobs.length, Math.ceil(availableParallelism() * 0.6)));   // 다 쓰면 버튼 읽기 시간 예산에 걸린다
    const results = [];
    let next = 0, running = 0;
    const launch = () => {
      while (running < limit && next < jobs.length) {
        const job = jobs[next++];
        running++;
        // worker 출력은 부모 stdout에 잇지 않는다(worker가 많으면 리스너 경고가 남). 쓰는 것도 없어 흘려보낸다
        const w = new Worker(new URL(import.meta.url), { workerData: job, stdout: true, stderr: true });
        w.stdout.resume(); w.stderr.resume();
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

  test('perfect 값: 숨긴 패·몰래 내기·안 보이는 돌·덱이 있는 게임은 false', () => {
    for (const id of IDS) {
      assert.equal(MINE[id].perfect, PERFECT[id], id);
      assert.equal(typeof MINE[id].pick, 'function', id);
    }
  });

  // ── 숨김: 상대 비밀만 다른 두 판에서 컴퓨터 자리 화면이 같으면 고른 수도 같아야 한다(worker들이 판을 도는 동안 먼저 돈다) ──
  /** 무작위로 몇 수 둔 판(엔진 버튼 읽기 없이 규칙으로 바로 둔다) */
  const RANDOM = {
    cardjang(s, rnd) {
      const g = GAMES.cardjang, seat = s.turn, v = g.view(s, seat);
      if (v.canPass) return g.act(s, seat, { type: 'pass', card: v.hand[0] }, rnd);
      const m = v.moves[Math.floor(rnd() * v.moves.length)];
      return g.act(s, seat, { type: 'move', card: m.card, from: m.from, to: m.to[Math.floor(rnd() * m.to.length)] }, rnd);
    },
    yut(s, rnd) {
      const g = GAMES.yut;
      if (s.stage === 'throw') {
        for (const seat of [0, 1]) if (!s.picks[seat]) g.act(s, seat, { type: 'throw', flat: [rnd() < 0.5, rnd() < 0.5] }, rnd);
        return { ok: true };
      }
      const opts = movesFor(s.pcs, s.turn, s.roll.steps);
      return g.act(s, s.turn, { type: 'move', from: opts[Math.floor(rnd() * opts.length)].from }, rnd);
    },
    blindomok(s, rnd) {
      const free = s.board.flatMap((row, r) => row.map((x, c) => (x == null ? [r, c] : null))).filter(Boolean);
      return GAMES.blindomok.act(s, s.turn, { type: 'place', to: free[Math.floor(rnd() * free.length)] }, rnd);
    },
    bidomok(s, rnd) {
      const g = GAMES.bidomok;
      if (s.stage === 'propose') { const ts = emptyTriples(s.board); return g.act(s, s.proposer, { type: 'propose', cells: ts[Math.floor(rnd() * ts.length)] }, rnd); }
      if (s.stage === 'bid') { for (const seat of [0, 1]) if (s.bids[seat] == null) g.act(s, seat, { type: 'bid', n: Math.floor(rnd() * Math.min(4, s.pts[seat] + 1)) }, rnd); return { ok: true }; }
      const free = s.cells.filter(([r, c]) => s.board[r][c] == null);
      return g.act(s, s.placer, { type: 'pick', to: free[Math.floor(rnd() * free.length)] }, rnd);
    },
  };
  function randomState(id, seed, steps, stop) {
    const rnd = seeded(seed), s = GAMES[id].create(rnd, seed % 2);
    for (let k = 0; k < steps && !s.over && !stop(s); k++) RANDOM[id](s, rnd);
    return s;
  }
  /** 두 판의 seat 화면이 같으면, 같은 버튼 목록·같은 시드·빈 기억으로 고른 수가 같아야 한다(엔진이 주는 ctx 그대로: state·sim 없음) */
  function assertSamePick(id, sa, sb, seat, seed) {
    const g = GAMES[id];
    assert.notDeepEqual(sa, sb, `${id}: 바꾼 게 없음`);
    const va = g.view(sa, seat), vb = g.view(sb, seat);
    assert.deepEqual(va, vb, `${id}: 숨긴 것만 바꿨는데 화면이 다름`);
    assert.ok(va.myTurn, `${id}: 컴퓨터 차례가 아님`);
    const cands = candidates(id, va, seat, { rnd: seeded(seed), budgetMs: 1e9 });
    const ctx = () => ({ rnd: seeded(seed), seat, mem: {}, candidates: (v, who = seat) => candidates(id, v, who, { rnd: seeded(seed) }) });
    const pa = MINE[id].pick(va, cands.slice(), ctx()), pb = MINE[id].pick(vb, cands.slice(), ctx());
    assert.ok(pa != null, `${id}: 고른 게 없음`);
    assert.deepEqual(pa, pb, `${id}: 상대 비밀만 다른데 고른 수가 다름`);
    // 엔진을 거쳐도 숨김 게임엔 state·sim을 주지 않는다
    const room = newRoom(id, seeded(seed)); room.state = clone(sa);
    let seen = null;
    BOTS[id] = { ...MINE[id], pick(v, c, cx) { seen = cx; return MINE[id].pick(v, c, cx); } };
    try { chooseActions(room, seat, 'normal', seeded(seed), {}); } finally { BOTS[id] = MINE[id]; }
    assert.ok(seen && !('sim' in seen) && !('state' in seen), `${id}: 숨김 게임에 sim·state가 들어감`);
  }

  test('숨김: 이동 카드 장기 — 상대 손패·덱만 다른 두 판에서 같은 수', () => {
    let checked = 0;
    for (let seed = 1; seed <= 14 && checked < 8; seed++) {
      const s = randomState('cardjang', seed, 2 + (seed % 9), () => false);
      if (s.over) continue;
      const op = 1 - s.turn;
      if (!s.decks[op].length) continue;
      const b = clone(s);
      // 상대 손패 한 장과 덱 한 장을 바꾸고 덱 순서도 뒤집는다(버린 더미·장수는 그대로 → 화면 같음)
      const hi = seed % b.hands[op].length, di = seed % b.decks[op].length;
      [b.hands[op][hi], b.decks[op][di]] = [b.decks[op][di], b.hands[op][hi]];
      b.decks[op].reverse();
      if (b.drew[op] != null) b.drew[op] = b.hands[op][b.hands[op].length - 1];   // 상대가 뽑은 카드는 상대 화면에만
      assertSamePick('cardjang', s, b, s.turn, seed);
      checked++;
    }
    assert.ok(checked >= 5, `비교한 판 ${checked}`);
  });

  test('숨김: 눈치 윷놀이 — 상대가 몰래 낸 면만 다른 두 판에서 같은 면', () => {
    let checked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = randomState('yut', seed, 400, st => st.stage === 'throw' && !st.picks[0] && !st.picks[1] && st.throws >= seed * 2);
      if (s.over || s.stage !== 'throw') continue;
      const me = seed % 2, op = 1 - me;
      const a = clone(s), b = clone(s);
      a.picks[op] = [true, false]; b.picks[op] = [false, true];
      assertSamePick('yut', a, b, me, seed);
      checked++;
    }
    assert.ok(checked >= 5, `비교한 판 ${checked}`);
  });

  test('숨김: 기억 오목 — 누구 돌인지만 다른 두 판에서 같은 수', () => {
    let checked = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = randomState('blindomok', seed, 8 + seed * 3, () => false);
      if (s.over) continue;
      const b = clone(s), key = p => p && `${p[0]},${p[1]}`;
      const lasts = new Set([key(s.last[0]), key(s.last[1])]);
      // 방금 놓은 자리가 아닌 내 돌 하나와 상대 돌 하나의 주인을 바꾼다(찬 칸·방금 놓은 자리는 그대로 → 화면 같음)
      const cells = who => b.board.flatMap((row, r) => row.map((x, c) => (x === who && !lasts.has(`${r},${c}`) ? [r, c] : null))).filter(Boolean);
      const m = cells(s.turn), o = cells(1 - s.turn);
      if (!m.length || !o.length) continue;
      const p = m[seed % m.length], q = o[seed % o.length];
      b.board[p[0]][p[1]] = 1 - s.turn; b.board[q[0]][q[1]] = s.turn;
      assertSamePick('blindomok', s, b, s.turn, seed);
      checked++;
    }
    assert.ok(checked >= 5, `비교한 판 ${checked}`);
  });

  test('숨김: 입찰 오목 — 상대가 몰래 건 금액만 다른 두 판에서 같은 금액', () => {
    let checked = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = randomState('bidomok', seed, 200, st => st.stage === 'bid' && st.bids[0] == null && st.bids[1] == null && st.round >= 1 + (seed % 5));
      if (s.over || s.stage !== 'bid') continue;
      const me = seed % 2, op = 1 - me;
      const a = clone(s), b = clone(s);
      a.bids[op] = 0; b.bids[op] = Math.min(s.pts[op], 7);
      if (a.bids[op] === b.bids[op]) continue;
      assertSamePick('bidomok', a, b, me, seed);
      checked++;
    }
    assert.ok(checked >= 5, `비교한 판 ${checked}`);
  });

  // ── 판 돌리기 결과(worker) ──
  for (const id of IDS) {
    test(`보통 vs 쉬움 ${GAMES_VS_EASY}판 (선 번갈아): ${GAMES[id].title}`, async t => {
      const { out, time } = await merged(id, 'easy');
      assert.equal(out.length, GAMES_VS_EASY);
      for (const r of out) assert.equal(r.phase, 'over', `${id} ${r.g}판: ${r.acts}수 뒤에도 안 끝남`);
      const win = out.filter(r => r.outcome === 'win').length, draw = out.filter(r => r.outcome === 'draw').length;
      const rate = (win + draw / 2) / out.length, avg = time.n ? time.ms / time.n : 0;
      t.diagnostic(`${id}: 보통 ${win}승 ${draw}무 ${out.length - win - draw}패 → 승률 ${(rate * 100).toFixed(0)}% · pick 평균 ${avg.toFixed(1)}ms(최대 ${time.max.toFixed(1)}ms, ${time.n}번)`);
      assert.ok(rate >= MIN_RATE[id], `${id}: 보통 승률 ${rate} < ${MIN_RATE[id]}`);
      assert.ok(avg < PICK_MS, `${id}: pick 평균 ${avg.toFixed(1)}ms`);
    });
    test(`보통끼리 2판이 막힘 없이 끝남: ${GAMES[id].title}`, async () => {
      const { out } = await merged(id, 'normal');
      assert.equal(out.length, 2);
      for (const r of out) assert.equal(r.phase, 'over', `${id} 보통끼리 ${r.g}판: ${r.acts}수 뒤에도 안 끝남(막힘)`);
    });
  }
}
