// 보통 컴퓨터(묶음 psychB): 컵 쟁탈·해달별 컵·네 장 모으기·거꾸로 대답·카드 순서 맞히기·거짓말 주사위·배 찾기.
// 1) 게임마다 보통 vs 쉬움 20판(선 번갈아, 무승부는 반) 승률 확인 — 실력 게임 ≥ 65%, 운이 큰 게임 ≥ 50%
// 2) 보통끼리 2판이 막힘 없이 끝나는지
// 3) 숨김: 상대 비밀만 다른 두 판에서 화면 데이터가 같으면 pick 결과도 같아야 한다(같은 시드, 새 mem)
// 엔진 버튼 읽기(candidates)가 게임에 따라 한 수에 수십 ms라 판 돌리기는 worker 여러 개로 나눠 돌린다(전체 30초 안쪽).
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { GAMES } from '../js/games/index.js';
import { BOTS } from '../js/bots/index.js';
import { randomFleet, cellsOf } from '../js/games/subs.js';
import cups from '../js/bots/cups.js';
import sunmoon from '../js/bots/sunmoon.js';
import quattro from '../js/bots/quattro.js';
import liar from '../js/bots/liar.js';
import truth from '../js/bots/truth.js';
import liardice from '../js/bots/liardice.js';
import subs from '../js/bots/subs.js';

const MINE = { cups, sunmoon, quattro, liar, truth, liardice, subs };
Object.assign(BOTS, MINE);   // 등록은 index.js에서 따로 한다. 테스트 안에서만 끼워 넣음
// 기준 승률: 실력 게임 0.65, 운이 큰 게임 0.5.
// 거꾸로 대답은 추리 게임이지만 질문 12번(예/아니오, 참말 2번이 섞임)으로는 5040가지를 다 못 좁혀 잘 둬도 무승부가 대부분이다
// (보통이 끝까지 맞히는 판이 20~35%, 쉬움은 거의 못 맞힘) → 운이 큰 쪽 기준 + "지는 판이 거의 없음"을 따로 본다.
const BAR = { cups: 0.65, sunmoon: 0.5, quattro: 0.5, liar: 0.5, truth: 0.65, liardice: 0.5, subs: 0.65 };
const MAX_LOSS = { liar: 1 };
const GAMES_VS_EASY = 20, GAMES_VS_NORMAL = 2;

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

// ── 판 돌리기(worker 안에서): bot.test.js의 playOut과 같고, 보통 자리의 pick·chooseActions 시간을 잰다 ──
const WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
(async () => {
  const base = workerData.base;
  const { Room } = await import(base + 'js/room.js');
  const { chooseActions } = await import(base + 'js/bot.js');
  const { BOTS } = await import(base + 'js/bots/index.js');
  const ids = [...new Set(workerData.jobs.map(j => j.id))];
  const pickMs = {};
  for (const id of ids) {
    const bot = (await import(base + 'js/bots/' + id + '.js')).default;
    BOTS[id] = bot;
    const orig = bot.pick;
    pickMs[id] = [];
    bot.pick = function (...a) { const t = performance.now(); try { return orig.apply(this, a); } finally { pickMs[id].push(performance.now() - t); } };
  }
  function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
  // LocalSession.think와 같이 보통은 고른 수가 안 먹히면 쉬움 목록으로 한 번 더 찾는다.
  // 엔진의 화면 따라가기는 시간 상한(budgetMs)이 있어 부하가 크면 가끔 빈 목록이 나오므로 몇 번 더 시도한다(그래도 안 되면 막힘)
  function playOut(id, levels, seed, chooseMs, maxActs = 4000) {
    let fallback = 0;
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
        for (const level of levels[s] === 'normal' ? ['normal', 'easy'] : ['easy']) {
          const t = performance.now();
          const list = chooseActions(room, s, level, rnd, mems[s]);
          if (level === 'normal') chooseMs.push(performance.now() - t);
          for (const a of list) { if (room.act(s, a).ok) { moved = true; break; } }
          if (moved) { if (level === 'easy' && levels[s] === 'normal') fallback++; break; }
        }
        if (moved) break;
      }
      if (!moved) { idle++; if (idle > 20) break; } else { idle = 0; acts++; }
    }
    return { over: room.phase === 'over', winner: room.result ? room.result.winner : null, acts, fallback };
  }
  const out = [];
  for (const j of workerData.jobs) {
    const chooseMs = [];
    const before = pickMs[j.id].length;
    const r = playOut(j.id, j.levels, j.seed, chooseMs);
    out.push({ ...j, ...r, pickMs: pickMs[j.id].slice(before), chooseMs });
  }
  parentPort.postMessage(out);
})();
`;

const COST = { liar: 6, truth: 5, subs: 3, quattro: 1, cups: 1, liardice: 1, sunmoon: 1 };   // 대략 한 판 시간 비율(나누기용)
function runAll() {
  const jobs = [];
  for (const id of Object.keys(MINE)) {
    for (let i = 0; i < GAMES_VS_EASY; i++) {
      const normalSeat = i % 2;   // 방은 판마다 선이 아니라 자리 0이 먼저라, 보통 자리를 번갈아 선을 바꾼다
      jobs.push({ id, kind: 'easy', seed: 500 + i, normalSeat, levels: normalSeat === 0 ? ['normal', 'easy'] : ['easy', 'normal'] });
    }
    for (let i = 0; i < GAMES_VS_NORMAL; i++) jobs.push({ id, kind: 'normal', seed: 900 + i, normalSeat: 0, levels: ['normal', 'normal'] });
  }
  // 너무 많이 나누면 엔진 화면 따라가기의 시간 상한에 걸려 쉬움 쪽이 빈 목록을 자주 받는다 → 4개까지만
  const K = Math.max(2, Math.min(4, (os.availableParallelism ? os.availableParallelism() : os.cpus().length) - 2));
  const buckets = Array.from({ length: K }, () => ({ load: 0, jobs: [] }));
  for (const j of jobs.sort((a, b) => COST[b.id] - COST[a.id])) {
    const b = buckets.reduce((x, y) => (y.load < x.load ? y : x));
    b.jobs.push(j); b.load += COST[j.id] * (j.kind === 'normal' ? 1.5 : 1);
  }
  const base = new URL('../', import.meta.url).href;
  return Promise.all(buckets.filter(b => b.jobs.length).map(b => new Promise((resolve, reject) => {
    const w = new Worker(WORKER, { eval: true, workerData: { base, jobs: b.jobs } });
    w.once('message', resolve);
    w.once('error', reject);
    w.once('exit', code => { if (code !== 0) reject(new Error(`worker exit ${code}`)); });
  }))).then(parts => parts.flat());
}
let ALL = null;
const results = () => (ALL ||= runAll());

const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const SUMMARY = [];
for (const id of Object.keys(MINE)) {
  test(`보통 vs 쉬움 ${GAMES_VS_EASY}판 + 보통끼리 ${GAMES_VS_NORMAL}판: ${GAMES[id].title}(${id})`, async () => {
    const all = (await results()).filter(r => r.id === id);
    const easy = all.filter(r => r.kind === 'easy'), duo = all.filter(r => r.kind === 'normal');
    for (const r of [...easy, ...duo]) assert.ok(r.over, `${id} seed ${r.seed}: ${r.acts}수 뒤에도 안 끝남(막힘)`);
    const w = easy.filter(r => r.winner === r.normalSeat).length, d = easy.filter(r => r.winner === -1).length;
    const rate = (w + d / 2) / easy.length;
    const picks = all.flatMap(r => r.pickMs), chooses = all.flatMap(r => r.chooseMs);
    const fallback = all.reduce((t, r) => t + r.fallback, 0);
    const line = `${id}: 보통 승 ${w} · 무 ${d} · 패 ${easy.length - w - d} → 승률 ${(rate * 100).toFixed(0)}% (기준 ${BAR[id] * 100}%) · pick 평균 ${avg(picks).toFixed(1)}ms 최대 ${Math.max(0, ...picks).toFixed(1)}ms · 고르기 전체(엔진 포함) 평균 ${avg(chooses).toFixed(1)}ms 최대 ${Math.max(0, ...chooses).toFixed(1)}ms · 쉬움으로 넘어간 수 ${fallback}`;
    SUMMARY.push(line);
    console.log(line);
    assert.ok(rate >= BAR[id], line);
    if (MAX_LOSS[id] != null) assert.ok(easy.length - w - d <= MAX_LOSS[id], `${id}: 쉬움에게 진 판이 너무 많음 — ${line}`);
    assert.ok(avg(picks) < 150, `${id}: pick 평균이 150ms를 넘음`);   // 한 번 최대는 아래 숨김 확인(한 줄로 돌림)에서 잰다
  });
}

// ── 숨김 확인: 상대 비밀만 바꾼 판 ──
const other = s => 1 - s;
function shuffleWith(a, rnd) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
/** seat 쪽에서 안 보이는 상대 비밀만 바꾼 복사본(바꿀 게 없으면 null) */
const TWIN = {
  cups(s, seat, rnd) {
    const t = structuredClone(s), op = other(seat);
    const vals = shuffleWith([1, 2, 3, 4, 5, 6, 7, 8, 9], rnd);
    let k = 0;
    t.cups.forEach(c => { c[op] = c[op].map(() => vals[k++]); });
    t.cubes[op] = vals.slice(k);
    return t;
  },
  sunmoon(s, seat) {
    const t = structuredClone(s);
    const hidden = t.cups.map((_, i) => i).filter(i => i >= t.history.length && !t.seen[seat].includes(i));
    if (hidden.length < 2) return null;
    const syms = hidden.map(i => t.cups[i]);
    hidden.forEach((i, k) => { t.cups[i] = syms[(k + 1) % syms.length]; });
    return t;
  },
  quattro(s, seat) {
    const t = structuredClone(s), op = other(seat);
    if (t.deck.length < 8) return null;
    t.hands[op] = t.hands[op].map((c, i) => (t.up[op][i] ? c : t.deck.pop()));
    t.bundles = t.bundles.map((b, i) => (t.turn === seat && t.openB === i ? b : b.map(() => t.deck.pop())));
    return t;
  },
  liar(s, seat) {
    const t = structuredClone(s), op = other(seat);
    if (!t.codes[op]) return null;
    t.codes[op] = [...t.codes[op].slice(1), t.codes[op][0]];
    return t;
  },
  truth(s, seat) {
    const t = structuredClone(s), op = other(seat);
    if (!t.orders[op]) return null;
    t.orders[op] = t.orders[op].slice().reverse();
    return t;
  },
  liardice(s, seat) {
    const t = structuredClone(s), op = other(seat);
    t.dice[op] = t.dice[op].map(d => 7 - d).sort((a, b) => a - b);
    return t;
  },
  subs(s, seat, rnd) {
    const t = structuredClone(s), op = other(seat);
    if (t.shots[seat].some(x => x.res !== 'miss')) return null;   // 맞힌 게 있으면 배 자리가 일부 드러남
    const shot = new Set(t.shots[seat].map(x => x.r * 8 + x.c));
    for (let k = 0; k < 200; k++) {
      const f = randomFleet(rnd);
      if (f.every(sh => cellsOf(sh).every(([r, c]) => !shot.has(r * 8 + c)))) { t.fleets[op] = f; return t; }
    }
    return null;
  },
};

for (const id of Object.keys(MINE)) {
  test(`숨김: 상대 비밀만 다르면 같은 화면·같은 pick: ${GAMES[id].title}(${id})`, () => {
    const G = GAMES[id], bot = MINE[id];
    assert.equal(bot.perfect, false, `${id}은(는) 숨긴 정보가 있어 perfect: false여야 함`);
    let checked = 0, differed = 0;
    const seqMs = [];
    for (const seed of [3, 17, 41]) {
      const rnd = seeded(seed);
      const s = G.create(rnd, seed % 2);
      // 보통 요령끼리 두며 여러 시점에서 비교한다(엔진 화면 따라가기 없이 pick만: 빠르고, 한 번 고르는 시간도 여기서 잰다)
      for (let step = 0; step < 60 && !G.result(s); step++) {
        for (const seat of [0, 1]) {
          const v = G.view(s, seat);
          if (!v || !v.myTurn) continue;
          const t = TWIN[id](s, seat, seeded(seed * 7 + step));
          if (!t) continue;
          assert.deepEqual(G.view(t, seat), v, `${id}: 상대 비밀만 바꿨는데 화면 데이터가 다름`);
          if (JSON.stringify(t) !== JSON.stringify(s)) differed++;
          const ctx = () => ({ rnd: seeded(99 + step), seat, mem: {}, candidates: () => [] });
          const t0 = performance.now();
          const a = bot.pick(structuredClone(v), [], ctx());
          seqMs.push(performance.now() - t0);
          const b = bot.pick(G.view(t, seat), [], ctx());
          assert.deepEqual(b, a, `${id} step ${step}: 같은 화면인데 pick이 다름`);
          checked++;
        }
        // 한 수 진행: 차례인 자리가 pick 결과(없으면 아무 수)로 둔다
        const seat = [0, 1].find(p => G.view(s, p)?.myTurn);
        if (seat == null) break;
        const v = G.view(s, seat);
        const picked = bot.pick(v, [], { rnd, seat, mem: {}, candidates: () => [] });
        const list = picked == null ? [] : Array.isArray(picked) ? picked : [picked];
        if (!list.some(a => G.act(s, seat, a, rnd).ok)) break;
      }
    }
    const line = `${id}: 한 줄로 잰 pick ${seqMs.length}번 평균 ${avg(seqMs).toFixed(1)}ms 최대 ${Math.max(0, ...seqMs).toFixed(1)}ms`;
    SUMMARY.push(line);
    console.log(line);
    assert.ok(Math.max(0, ...seqMs) < 1000, `${id}: pick 한 번이 1초를 넘음 — ${line}`);   // 최대는 여러 테스트가 동시에 돌 때 GC·부하로 튀어서 1초만 막는다(평균 150ms가 진짜 기준)
    assert.ok(checked >= 6, `${id}: 비교한 시점이 너무 적음(${checked})`);
    assert.ok(differed >= 3, `${id}: 실제로 비밀이 다른 판이 너무 적음(${differed})`);
  });
}

test.after?.(() => { if (SUMMARY.length) console.log(`\n[psychB 요약]\n${SUMMARY.join('\n')}`); });
