// 보통 컴퓨터(psychA 묶음): 흑백 숫자패 · 99 입찰 · 숫자패 베팅 · 인디언 포커 · 인디언 홀덤 · 양면 카드 · 크다 작다
// - 보통 vs 쉬움 20판(선 번갈아) 승률, 보통끼리 2판 막힘 없음, 숨김 확인(내가 몰라야 할 것만 다른 두 판 → 같은 선택), 고르는 시간
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import { chooseActions } from '../js/bot.js';
import { BOTS } from '../js/bots/index.js';
import tiles from '../js/bots/tiles.js';
import bid99 from '../js/bots/bid99.js';
import tilebet from '../js/bots/tilebet.js';
import indian from '../js/bots/indian.js';
import holdem from '../js/bots/holdem.js';
import twoface from '../js/bots/twoface.js';
import bigsmall from '../js/bots/bigsmall.js';

const MINE = { tiles, bid99, tilebet, indian, holdem, twoface, bigsmall };
// 실력 게임은 65%, 운이 큰 게임은 50% 이상(무승부는 반)
const MIN_RATE = { tiles: 0.5, bid99: 0.65, tilebet: 0.5, indian: 0.5, holdem: 0.5, twoface: 0.5, bigsmall: 0.5 };
const BET_GAMES = new Set(['tilebet', 'indian', 'holdem', 'twoface']);

// 고르는 시간 재기 + 공짜로 볼 수 있는데 포기하는지 감시(모듈은 그대로 등록하고 pick만 감싼다)
const stats = {};
for (const [id, mod] of Object.entries(MINE)) {
  BOTS[id] = mod;
  const orig = mod.pick, st = (stats[id] = { n: 0, ms: 0, max: 0, freeFold: 0 });
  mod.pick = function (v, cands, ctx) {
    const t0 = performance.now();
    const r = orig.call(this, v, cands, ctx);
    const d = performance.now() - t0;
    st.n++; st.ms += d; st.max = Math.max(st.max, d);
    const first = Array.isArray(r) ? r[0] : r;
    if (BET_GAMES.has(id) && first && first.type === 'fold' && v.bet && v.bet.need <= 0) st.freeFold++;
    return r;
  };
}

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

/** 컴퓨터 둘이 끝까지(test/bot.test.js의 playOut과 같음).
 *  LocalSession처럼 화면이 바뀔 때마다 보통 쪽 observe(차례가 아닐 때 기억하기)도 부른다 */
function playOut(id, levels, seed, maxActs = 4000) {
  const rnd = seeded(seed);
  const mems = [{}, {}];
  const bot = BOTS[id];
  let room = null;
  const watch = () => {
    if (!room || room.phase !== 'playing' || !bot || typeof bot.observe !== 'function') return;
    for (const s of [0, 1]) if (levels[s] === 'normal') bot.observe(room.viewFor(s).game, { rnd, seat: s, mem: mems[s] });
  };
  room = new Room(() => {}, { rng: rnd });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id }); room.act(0, { type: 'start' });
  const act = room.act.bind(room);
  room.act = (s, a) => { const r = act(s, a); if (r && r.ok) watch(); return r; };
  watch();
  let acts = 0, idle = 0;
  while (room.phase === 'playing' && acts < maxActs) {
    const order = [0, 1].filter(s => room.viewFor(s).game?.myTurn);
    const tryOrder = order.length ? order : [0, 1];
    let moved = false;
    for (const s of tryOrder) {
      for (const a of chooseActions(room, s, levels[s], rnd, mems[s])) { if (room.act(s, a).ok) { moved = true; break; } }
      if (moved) break;
    }
    if (!moved) { idle++; if (idle > 2) break; } else { idle = 0; acts++; }
  }
  return { room, acts };
}

/** 지금 상태를 그대로 쓴 방(자리 0 = 컴퓨터 쪽) */
function roomWith(id, state) {
  const room = new Room(() => {}, { rng: seeded(1) });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id }); room.act(0, { type: 'start' });
  room.state = state;
  return room;
}

// 숨김 확인용: 자리 0이 몰라야 할 것만 다른 두 상태 [A, B]
const rngOf = seed => seeded(seed);
const HIDDEN = {
  tiles() {
    const g = GAMES.tiles, mk = (o1, o2) => {
      const s = g.create(rngOf(1), 1);
      g.act(s, 1, { type: 'play', n: o1 });   // 상대가 먼저(검정)
      g.act(s, 0, { type: 'play', n: 3 });    // 내가 3으로 받아 짐
      g.act(s, 1, { type: 'play', n: o2 });   // 이긴 상대가 또 먼저(흰색)
      return s;
    };
    return [mk(6, 1), mk(8, 5)];
  },
  bid99() {
    const g = GAMES.bid99, mk = n => { const s = g.create(rngOf(1), 1); g.act(s, 1, { type: 'bid', n }); return s; };
    return [mk(35), mk(30)];   // 둘 다 두 자리, 남은 점수 불도 4칸으로 같다
  },
  tilebet() {
    const g = GAMES.tilebet, mk = n => { const s = g.create(rngOf(1), 0); g.act(s, 0, { type: 'pick', n: 5 }); g.act(s, 1, { type: 'pick', n }); return s; };
    return [mk(2), mk(6)];     // 상대 패 색(검정)만 보인다
  },
  indian() {
    const g = GAMES.indian, a = g.create(rngOf(3), 0), b = JSON.parse(JSON.stringify(a));
    b.cards[0] = a.cards[0] === 10 ? 1 : 10;   // 내 카드만 다르다
    return [a, b];
  },
  holdem() {
    const g = GAMES.holdem, a = g.create(rngOf(3), 0), b = JSON.parse(JSON.stringify(a));
    b.cards[0] = a.cards[0] === 10 ? 1 : 10;
    return [a, b];
  },
  twoface() {
    const g = GAMES.twoface, a = g.create(rngOf(3), 0), b = JSON.parse(JSON.stringify(a));
    const free = (avoid) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(n => !avoid.includes(n));
    b.cards[0].back = free([a.cards[0].front, a.cards[0].back]);   // 내 뒷면
    b.cards[1].front = free([a.cards[1].back, a.cards[1].front]);  // 상대 앞면
    return [a, b];
  },
  bigsmall() {
    const g = GAMES.bigsmall, a = g.create(rngOf(4), 1);   // 상대가 숨기는 사람
    g.act(a, 1, { type: 'claim', big: true });
    const b = JSON.parse(JSON.stringify(a));
    b.hidden = a.hidden > a.open ? (a.open > 1 ? 1 : a.open + 1) : (a.open < 13 ? 13 : a.open - 1);   // 참·거짓이 뒤집힌 비밀 카드
    return [a, b];
  },
};

for (const id of Object.keys(MINE)) {
  const title = GAMES[id].title;

  test(`${title}: 보통 vs 쉬움 20판 승률 ≥ ${MIN_RATE[id] * 100}%`, t => {
    let w = 0, d = 0, l = 0;
    for (let g = 0; g < 20; g++) {
      const ns = g % 2;   // 보통 자리(선 번갈아)
      const { room, acts } = playOut(id, ns === 0 ? ['normal', 'easy'] : ['easy', 'normal'], 500 + g);
      assert.equal(room.phase, 'over', `${id} 판 ${g}: ${acts}수 뒤에도 안 끝남`);
      const win = room.result.winner;
      if (win === ns) w++; else if (win === -1) d++; else l++;
    }
    const rate = (w + d / 2) / 20;
    t.diagnostic(`${id} 보통 ${w}승 ${d}무 ${l}패 = ${(rate * 100).toFixed(1)}%`);
    assert.ok(rate >= MIN_RATE[id], `${id} 보통 승률 ${(rate * 100).toFixed(1)}%`);
  });

  test(`${title}: 보통끼리 2판이 막힘 없이 끝난다`, () => {
    for (const seed of [71, 72]) {
      const { room, acts } = playOut(id, ['normal', 'normal'], seed);
      assert.equal(room.phase, 'over', `${id} seed ${seed}: ${acts}수 뒤에도 안 끝남`);
    }
  });

  test(`${title}: perfect = false, 몰라야 할 것만 다른 두 판에서 같은 선택`, () => {
    assert.equal(MINE[id].perfect, false);
    const [sa, sb] = HIDDEN[id]();
    assert.notDeepEqual(sa, sb, '두 판의 숨은 정보가 달라야 한다');
    const ra = roomWith(id, sa), rb = roomWith(id, sb);
    const va = ra.viewFor(0).game, vb = rb.viewFor(0).game;
    assert.deepEqual(va, vb, '컴퓨터 자리 화면은 같아야 한다');
    for (const seed of [5, 6, 7]) {
      // 시간 한도가 있으면 부하에 따라 후보 목록이 달라지니, 이 비교에선 한도를 없앤다
      const xa = chooseActions(ra, 0, 'normal', seeded(seed), {}, { budgetMs: 1e9 });
      const xb = chooseActions(rb, 0, 'normal', seeded(seed), {}, { budgetMs: 1e9 });
      assert.ok(xa.length > 0, '둘 수가 있어야 한다');
      assert.deepEqual(xa, xb, `seed ${seed}: 숨은 정보에 따라 선택이 달라짐`);
    }
  });
}

test('고르는 시간(150ms 안쪽)·공짜로 볼 수 있을 때 포기 안 함', t => {
  for (const [id, st] of Object.entries(stats)) {
    if (!st.n) continue;
    t.diagnostic(`${id}: pick ${st.n}회 평균 ${(st.ms / st.n).toFixed(2)}ms 최대 ${st.max.toFixed(1)}ms`);
    assert.ok(st.ms / st.n < 150, `${id} 평균 ${(st.ms / st.n).toFixed(1)}ms`);
    assert.equal(st.freeFold, 0, `${id}: 따라갈 칩이 0인데 포기를 먼저 골랐다`);
  }
});
