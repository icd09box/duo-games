// 해달별 컵: 섞기·엿보기, 먼저 거는 사람·칩 범위, 두 배 따라 걸기, 정산(맞히면 +2배, 틀리면 −), 끝나는 조건,
// 안 본 컵이 화면 데이터에 안 샘, 저장·복원, 무작위로 끝까지 30판(방을 거쳐, 화면 버튼으로도), 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { SYMS, maxLead } from '../js/games/sunmoon.js';
import render from '../js/ui/board/sunmoon.js';
import { range, shuffle } from '../js/games/util.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const bet = (s, seat, sym, n) => ok(s, seat, n == null ? { type: 'bet', sym } : { type: 'bet', sym, n });
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** 화면 HTML에서 누를 수 있는 것(disabled 제외): [{ kind: 'send'|'local'|'sendLocal', a }] */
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
const sends = html => clickables(html).filter(x => x.kind === 'send').map(x => x.a);

/** 컵 내용을 정해 둔 판: 해해해 달달달 별별별, 자리0은 0·3·6번, 자리1은 1·4·7번을 봄 */
function fixed(first = 0) {
  const s = G.create(seeded(1), first);
  s.cups = ['sun', 'sun', 'sun', 'moon', 'moon', 'moon', 'star', 'star', 'star'];
  s.seen = [[0, 3, 6], [1, 4, 7]];
  return s;
}

/** 이 자리가 못 보는 컵(안 열림·안 봄)끼리 내용을 섞어도 화면 데이터가 그대로인지 + 숨은 컵 기호는 null */
function assertNoLeak(s, seat, rng = seeded(99)) {
  const v = G.view(s, seat);
  const opened = s.history.length;
  const hidden = range(0, 8).filter(i => !s.over && i >= opened && !s.seen[seat].includes(i));
  v.cups.forEach((c, i) => {
    assert.deepEqual(Object.keys(c).sort(), ['iSaw', 'open', 'oppSaw', 'sym']);
    assert.equal(c.iSaw, s.seen[seat].includes(i)); assert.equal(c.oppSaw, s.seen[1 - seat].includes(i));
    if (hidden.includes(i)) assert.equal(c.sym, null, `${i}번 컵 기호가 보임`);
    else assert.equal(c.sym, s.cups[i]);
  });
  if (hidden.length > 1) {
    for (let k = 0; k < 3; k++) {
      const t = JSON.parse(JSON.stringify(s));
      const syms = shuffle(hidden.map(i => t.cups[i]), rng);
      hidden.forEach((i, j) => { t.cups[i] = syms[j]; });
      assert.deepEqual(G.view(t, seat), v, '안 본 컵 내용에 따라 화면 데이터가 달라짐');
    }
  }
  return v;
}

test('해달별 컵: 9컵(해·달·별 3개씩)을 rng로 섞고, 자리0이 3컵, 자리1은 나머지 중 3컵을 봄, first가 먼저', () => {
  const orig = Math.random;
  Math.random = () => { throw new Error('Math.random 쓰면 안 돼요'); };
  try {
    for (let seed = 1; seed < 40; seed++) {
      const first = seed % 2, s = G.create(seeded(seed), first);
      assert.equal(s.cups.length, 9);
      for (const x of SYMS) assert.equal(s.cups.filter(y => y === x).length, 3);
      assert.equal(s.seen[0].length, 3); assert.equal(s.seen[1].length, 3);
      assert.equal(new Set([...s.seen[0], ...s.seen[1]]).size, 6, '본 컵은 겹치지 않음');
      assert.deepEqual(s.chips, [10, 10]);
      const v = G.view(s, first), w = G.view(s, 1 - first);
      assert.equal(v.myTurn, true); assert.equal(w.myTurn, false); assert.equal(v.iLead, true); assert.equal(v.stage, 'lead');
      assert.equal(v.maxLead, 5);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s, '상태는 JSON 그대로');
    }
  } finally { Math.random = orig; }
  assert.notDeepEqual(G.create(seeded(1), 0).cups, G.create(seeded(2), 0).cups);
});

test('해달별 컵: 잘못된 걸기는 막힘(차례, 기호, 칩 범위)', () => {
  const s = fixed(0);
  no(s, 1, { type: 'bet', sym: 'sun', n: 1 }, '상대 차례');
  for (const bad of [null, {}, { type: 'pick' }, { type: 'bet' }, { type: 'bet', sym: 'cloud', n: 1 }, { type: 'bet', sym: ['sun'], n: 1 }]) no(s, 0, bad);
  for (const n of [0, 6, -1, 1.5, '2', null, undefined, 1e9]) no(s, 0, { type: 'bet', sym: 'sun', n });
  bet(s, 0, 'moon', 5);
  no(s, 0, { type: 'bet', sym: 'sun' }, '먼저 건 사람은 기다림');
  no(s, 1, { type: 'bet', sym: 'cloud' });
  assert.equal(G.view(s, 1).need, 10);
  assert.deepEqual(G.view(s, 1).lead, { sym: 'moon', n: 5 }, '먼저 건 기호·칩은 공개');
  assert.deepEqual(G.view(s, 0).lead, { sym: 'moon', n: 5 });
});

test('해달별 컵: 맞히면 건 칩의 2배를 더 받고 틀리면 잃음, 나중에 거는 칩은 정확히 2배(보낸 n은 무시)', () => {
  const s = fixed(0);
  bet(s, 0, 'sun', 3);                  // 1번 컵 = 해
  ok(s, 1, { type: 'bet', sym: 'moon', n: 1 });
  assert.deepEqual(s.chips, [16, 4]);   // 0: +6, 1: −6
  assert.equal(s.at, 1);
  const v = G.view(s, 0);
  assert.deepEqual(v.last, { cup: 0, sym: 'sun', iLed: true, mine: { sym: 'sun', n: 3, gain: 6 }, opp: { sym: 'moon', n: 6, gain: -6 } });
  assert.deepEqual(v.left, { sun: 2, moon: 3, star: 3 });
  assert.equal(v.cups[0].open, true); assert.equal(v.cups[0].sym, 'sun');
  // 칩이 적은 1번 자리가 먼저, 최대 = 상대 칩의 절반(8)이지만 내 칩(4) 이하
  assert.equal(G.view(s, 1).iLead, true); assert.equal(G.view(s, 1).myTurn, true); assert.equal(maxLead(s), 4);
  no(s, 1, { type: 'bet', sym: 'sun', n: 5 });
  bet(s, 1, 'sun', 4);                  // 2번 컵 = 해
  bet(s, 0, 'sun');                     // 같은 기호도 됨, 8칩
  assert.deepEqual(s.chips, [32, 12]);
  // 3번 컵: 1번 자리(12)가 먼저, 최대 min(12, 16) = 12. 0번 자리는 24칩을 걸어야 함
  assert.equal(maxLead(s), 12);
  bet(s, 1, 'star', 12); bet(s, 0, 'moon');
  assert.deepEqual(s.chips, [8, 0]);
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: 0, score: [8, 0], unit: '칩', reason: '칩이 0개가 된 사람이 나와서 끝났어요' });
  no(s, 1, { type: 'bet', sym: 'sun', n: 1 }, '끝난 게임');
  const w = assertNoLeak(s, 1);
  assert.ok(w.cups.every((c, i) => c.sym === s.cups[i]), '끝나면 전부 공개');
  assert.equal(w.myTurn, false); assert.equal(w.over, true);
});

test('해달별 컵: 칩이 모자라면 전부만 걸고, 칩이 같으면 직전 컵에서 나중에 건 사람이 먼저', () => {
  const s = fixed(1);
  // 첫 컵: 칩이 같아 first(1)가 먼저
  assert.equal(s.leader, 1);
  bet(s, 1, 'moon', 1); bet(s, 0, 'moon');   // 해 컵: 1은 −1, 0은 −2
  assert.deepEqual(s.chips, [8, 9]);
  assert.equal(s.leader, 0, '칩이 적은 쪽');
  bet(s, 0, 'star', 1); bet(s, 1, 'star');   // 해 컵: 0 −1 → 7, 1 −2 → 7
  assert.deepEqual(s.chips, [7, 7]);
  assert.equal(s.leader, 1, '같으면 직전 컵에서 나중에 건 사람(1)');
  // 칩 1개 vs 많은 칩: 먼저 거는 사람 최대는 1(내 칩), 상대가 1개면 상대 절반이 0이라도 최소 1
  const t = fixed(0);
  t.chips = [1, 9]; t.leader = 0;
  assert.equal(maxLead(t), 1);
  bet(t, 0, 'sun', 1);
  assert.equal(G.view(t, 1).need, 2);
  const u = fixed(0);
  u.chips = [9, 1]; u.leader = 1;
  assert.equal(maxLead(u), 1);
  bet(u, 1, 'moon', 1);
  assert.equal(G.view(u, 0).need, 2);
  const w = fixed(0);
  w.chips = [3, 3]; w.leader = 0;
  assert.equal(maxLead(w), 1, '상대 3칩의 절반은 1');
  const x = fixed(0);
  x.chips = [4, 1]; x.leader = 1;           // 1이 먼저 1칩 → 0은 2칩
  bet(x, 1, 'moon', 1);
  const y = fixed(0);
  y.chips = [10, 3]; y.leader = 1;
  bet(y, 1, 'moon', 3); assert.equal(G.view(y, 0).need, 6);
  const z = fixed(0);
  z.chips = [3, 10]; z.leader = 0;
  bet(z, 0, 'moon', 3); assert.equal(G.view(z, 1).need, 6);
  const q = fixed(0);
  q.chips = [2, 30]; q.leader = 0;          // 0이 먼저 2칩(최대) → 1은 4칩
  bet(q, 0, 'sun', 2); bet(q, 1, 'sun');
  assert.deepEqual(q.chips, [6, 38]);
  const r = fixed(0);
  r.chips = [5, 3]; r.leader = 1;           // 1이 먼저 최대 min(3, 2) = 2 → 0은 4칩
  assert.equal(maxLead(r), 2);
  bet(r, 1, 'moon', 2); bet(r, 0, 'moon');  // 해 컵이라 둘 다 틀림
  assert.deepEqual(r.chips, [1, 1]);
  // 모자라면 전부: 0번 자리 1칩, 1번 자리가 1칩을 걸면 0은 2칩 대신 1칩
  assert.equal(r.leader, 0, '칩이 같아 직전 컵에서 나중에 건 0번 자리');
  bet(r, 0, 'sun', 1);                      // 2번 컵 해
  assert.equal(G.view(r, 1).need, 1, '1칩뿐이라 전부');
  bet(r, 1, 'star');
  assert.deepEqual(r.chips, [3, 0]); assert.equal(r.over, true);
});

test('해달별 컵: 9컵을 다 열면 끝, 칩 많은 쪽 승·같으면 무승부', () => {
  const s = fixed(0);
  for (let i = 0; i < 9; i++) {
    const L = s.leader;
    bet(s, L, 'sun', 1); bet(s, 1 - L, 'sun');
  }
  // 해 컵 3개: 먼저 건 사람 +2, 나중 +4 / 나머지 6컵: −1, −2
  assert.equal(s.over, true); assert.equal(s.end, 'all');
  const r = G.result(s);
  assert.equal(r.reason, '9컵을 다 열었어요'); assert.equal(r.unit, '칩');
  assert.equal(r.winner, s.chips[0] === s.chips[1] ? -1 : s.chips[0] > s.chips[1] ? 0 : 1);
  assert.equal(s.chips[0] + s.chips[1], 20 + 3 * 6 - 6 * 3);

  const t = fixed(0);
  for (let i = 0; i < 9; i++) { const L = t.leader; bet(t, L, t.cups[i], 1); bet(t, 1 - L, t.cups[i] === 'sun' ? 'moon' : 'sun'); }
  assert.equal(G.result(t).winner, G.result(t).score[0] > G.result(t).score[1] ? 0 : G.result(t).score[0] < G.result(t).score[1] ? 1 : -1);
  const u = fixed(0);
  const eight = t0 => range(0, 7).map(i => ({ cup: i, sym: t0.cups[i], leader: 0, bets: [{ sym: 'sun', n: 1, gain: -1 }, { sym: 'sun', n: 2, gain: -2 }] }));
  u.chips = [5, 5]; u.at = 8; u.history = eight(u);
  bet(u, 0, 'sun', 1); bet(u, 1, 'sun');   // 마지막 별 컵: 4 : 3
  assert.deepEqual(G.result(u).score, [4, 3]); assert.equal(G.result(u).winner, 0);
  const d = fixed(0);
  d.chips = [6, 5]; d.at = 8; d.leader = 1; d.history = eight(d);
  bet(d, 1, 'sun', 1); bet(d, 0, 'moon');  // 1: −1 → 4, 0: −2 → 4
  assert.equal(G.result(d).winner, -1); assert.deepEqual(G.result(d).score, [4, 4]);
});

test('해달별 컵: 안 본 컵 내용은 화면 데이터(JSON)에 없음, 상대가 본 컵 위치는 보임', () => {
  for (let seed = 1; seed < 25; seed++) {
    const s = G.create(seeded(seed), seed % 2);
    for (const seat of [0, 1]) {
      const v = assertNoLeak(s, seat), json = JSON.stringify(v);
      for (const x of SYMS) {
        const shown = s.seen[seat].filter(i => s.cups[i] === x).length;
        assert.equal(json.split(`"sym":"${x}"`).length - 1, shown, `${x}가 본 컵 말고도 들어 있음`);
      }
      assert.deepEqual(v.cups.map((c, i) => (c.oppSaw ? i : -1)).filter(i => i >= 0), s.seen[1 - seat]);
    }
  }
  // 몇 컵 진행해도 그대로
  const s = G.create(seeded(5), 0), rng = seeded(8);
  while (!s.over) {
    assertNoLeak(s, 0, rng); assertNoLeak(s, 1, rng);
    const L = s.stage === 'lead' ? s.leader : 1 - s.leader;
    ok(s, L, s.stage === 'lead' ? { type: 'bet', sym: pick(rng, SYMS), n: 1 } : { type: 'bet', sym: pick(rng, SYMS) });
  }
  for (const seat of [0, 1]) assert.ok(G.view(s, seat).cups.every((c, i) => c.sym === s.cups[i]), '끝나면 전부 공개');
});

test('해달별 컵: 상태를 JSON으로 저장·복원해도 이어서 함', () => {
  let s = fixed(0);
  bet(s, 0, 'sun', 2);
  s = JSON.parse(JSON.stringify(s));
  bet(s, 1, 'moon');
  s = JSON.parse(JSON.stringify(s));
  assert.deepEqual(s.chips, [14, 6]);
  assertNoLeak(s, 0); assertNoLeak(s, 1);
  bet(s, 1, 'sun', 3);
});

/** 화면 데이터만 보고 거는 무작위 행동(본 컵이면 대개 그 기호) */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  const known = v.cups[v.at] && v.cups[v.at].sym;
  const sym = known && rng() < 0.8 ? known : pick(rng, SYMS);
  if (v.stage === 'lead') return { type: 'bet', sym, n: rng() < 0.6 ? 1 : 1 + Math.floor(rng() * v.maxLead) };
  return { type: 'bet', sym };
}
/** 화면 버튼을 무작위로 눌러 행동 하나 만들기(app.js 규칙: data-local은 화면 상태에 합치고 다시 그림) */
function clickAction(v, seat, rng, local) {
  for (let k = 0; k < 30; k++) {
    const list = clickables(render(v, ctx(seat, local)));
    if (!list.length) return null;
    const sendsOnly = list.filter(x => x.kind !== 'local');
    const x = sendsOnly.length && rng() < 0.5 ? pick(rng, sendsOnly) : pick(rng, list);
    if (x.kind === 'local') { Object.assign(local, x.a); continue; }
    assert.equal(x.kind, 'send');
    return x.a;
  }
  return null;
}

test('해달별 컵: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 안 샘, 화면 버튼으로도)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(41);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { all: 0, broke: 0 }, winners = { 0: 0, 1: 0, '-1': 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    const locals = [{}, {}], byButtons = game % 2 === 1;
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 100, '끝나지 않음');
      if (steps % 7 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      assertNoLeak(room.state, 0, rng); assertNoLeak(room.state, 1, rng);
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        assert.equal(typeof render(v, ctx(seat)), 'string');
        const a = byButtons ? clickAction(v, seat, rng, locals[seat]) : randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, '아무도 할 수 없는 상태');
    }
    assert.equal(room.phase, 'over');
    assert.ok([0, 1, -1].includes(room.result.winner));
    winners[room.result.winner]++;
    const v = views[0].game;
    ends[v.end]++;
    assert.ok(v.cups.every(c => SYMS.includes(c.sym)), '끝나면 전부 공개');
    assert.match(render(v, ctx(0)), /sunmoon-board/);
    assert.equal(sends(render(v, ctx(0))).length, 0, '끝나면 누를 것 없음');
  }
  assert.ok(ends.all > 0 && ends.broke > 0, `끝 방식이 골고루 ${JSON.stringify(ends)}`);
  assert.ok(winners[0] > 0 && winners[1] > 0, `승자가 골고루 ${JSON.stringify(winners)}`);
});

test('해달별 컵 화면: 컵 9개, 먼저 거는 사람은 칩 수 + 기호 버튼, 나중 사람은 기호 버튼, 기다리는 쪽은 누를 것 없음', () => {
  const s = fixed(0);
  let html = render(G.view(s, 0), ctx(0));
  assert.equal((html.match(/class="sunmoon-cup/g) || []).length, 9);
  assert.match(html, /^<div class="scoreline">/);
  assert.equal((html.match(/class="sunmoon-board"/g) || []).length, 1);
  assert.equal((html.match(/sunmoon-dot-me/g) || []).length, 3 + 1, '내가 본 컵 3 + 범례');
  assert.equal((html.match(/sunmoon-dot-opp/g) || []).length, 3 + 1);
  assert.deepEqual(sends(html), SYMS.map(sym => ({ type: 'bet', sym, n: 1 })));
  // 칩 수 고르기(c.local): 지금 컵 번호가 맞을 때만, 범위 밖은 잘라냄
  assert.deepEqual(sends(render(G.view(s, 0), ctx(0, { smx: 4, smk: 0 }))).map(a => a.n), [4, 4, 4]);
  assert.deepEqual(sends(render(G.view(s, 0), ctx(0, { smx: 99, smk: 0 }))).map(a => a.n), [5, 5, 5]);
  assert.deepEqual(sends(render(G.view(s, 0), ctx(0, { smx: 4, smk: 3 }))).map(a => a.n), [1, 1, 1], '다른 컵에서 고른 값은 무시');
  for (const a of sends(render(G.view(s, 0), ctx(0, { smx: 3, smk: 0 })))) assert.ok(G.act(JSON.parse(JSON.stringify(s)), 0, a).ok);
  html = render(G.view(s, 1), ctx(1));
  assert.equal(sends(html).length, 0); assert.match(html, /상대가 먼저 걸/);
  bet(s, 0, 'star', 2);
  html = render(G.view(s, 1), ctx(1));
  assert.deepEqual(sends(html), SYMS.map(sym => ({ type: 'bet', sym })));
  assert.match(html, /상대가 <b>⭐ 별<\/b>에 <b>2칩<\/b>/); assert.match(html, /4칩/);
  html = render(G.view(s, 0), ctx(0));
  assert.equal(sends(html).length, 0); assert.match(html, /내가 <b>⭐ 별<\/b>에 2칩/);
  bet(s, 1, 'sun');
  html = render(G.view(s, 0), ctx(0));
  assert.match(html, /1번 컵은 ☀️ 해/); assert.match(html, /class="history"/);
  assert.match(html, /sunmoon-open/);
  // 숨은 컵 기호는 화면에도 없음: 자리1이 본 컵(1·4·7)의 기호가 자리0 화면 컵 칸에 안 나옴
  const faces = [...html.matchAll(/<span class="sunmoon-face">([^<]*)<\/span>/g)].map(m => m[1]);
  assert.deepEqual(faces.map((f, i) => (f === '?' ? i : -1)).filter(i => i >= 0), [1, 2, 4, 5, 7, 8]);
});
