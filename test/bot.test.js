// 컴퓨터 상대: 42개 게임 모두 컴퓨터끼리(쉬움·보통) 끝까지 둘 수 있는지, 화면 버튼 읽기가 맞는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAME_LIST } from '../js/games/index.js';
import { controls, candidates, chooseActions, LocalSession } from '../js/bot.js';

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

test('버튼 읽기: data-send·data-local·data-send-local·자동 전송, disabled는 뺌', () => {
  const html = `<button data-send='{&quot;type&quot;:&quot;go&quot;,&quot;n&quot;:2}'>a</button><button disabled data-send='{"type":"no"}'>b</button>
    <div class="x" data-local='{&quot;sel&quot;:3}'></div><td data-send-local='{"type":"mv","from":"$sel","to":4}'></td><span data-auto-send='{"type":"ready"}' data-after-ms="9"></span>`;
  assert.deepEqual(controls(html), [{ send: { type: 'go', n: 2 } }, { local: { sel: 3 } }, { sendLocal: { type: 'mv', from: '$sel', to: 4 } }, { auto: { type: 'ready' } }]);
});

/** 컴퓨터 둘이 끝까지: 막히면(둘 다 둘 수 없는데 안 끝남) 실패 */
function playOut(id, levels, seed, maxActs = 4000) {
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
      for (const a of chooseActions(room, s, levels[s], rnd, mems[s])) { if (room.act(s, a).ok) { moved = true; break; } }
      if (moved) break;
    }
    if (!moved) { idle++; if (idle > 2) break; } else { idle = 0; acts++; }
  }
  return { room, acts };
}

for (const g of GAME_LIST) {
  test(`컴퓨터끼리 끝까지(쉬움 vs 쉬움): ${g.title}`, () => {
    for (const seed of [11, 29]) {
      const { room, acts } = playOut(g.id, ['easy', 'easy'], seed);
      assert.equal(room.phase, 'over', `${g.id} seed ${seed}: ${acts}수 뒤에도 안 끝남(막힘)`);
    }
  });
}

test('혼자 하는 방: 사람이 두면 컴퓨터가 이어서 두고, 나가면 멈춘다', async () => {
  const seen = [];
  const s = new LocalSession({ name: '나', level: 'easy', onRoom: m => seen.push(m), delay: [1, 2], rng: seeded(3) });
  assert.equal(seen.at(-1).players[1].name, '컴퓨터(쉬움)');
  s.setLevel('normal');
  assert.equal(seen.at(-1).players[1].name, '컴퓨터(보통)');
  s.dispatch({ type: 'select', id: 'four' }); s.dispatch({ type: 'start' });
  for (let k = 0; k < 200 && s.room.phase === 'playing'; k++) {
    const v = s.room.viewFor(0).game;
    if (v.myTurn) { const a = chooseActions(s.room, 0, 'easy', Math.random, {}).find(x => s.room.act(0, x).ok); assert.ok(a !== undefined || s.room.phase !== 'playing'); }
    await new Promise(r => setTimeout(r, 5));
  }
  assert.equal(s.room.phase, 'over');
  s.destroy();
  assert.equal(s.think(), false);
});

test('혼자 하는 방: 게임별 생각 시간, 차례가 아닐 때도 지켜보기(보통만)', async () => {
  const { BOTS } = await import('../js/bots/index.js');
  const s = new LocalSession({ name: '나', level: 'normal', onRoom: () => {}, rng: seeded(5) });
  s.dispatch({ type: 'select', id: 'pyramid' });
  assert.deepEqual(s.delayFor({}), [4000, 10000]);
  s.setLevel('easy');
  assert.deepEqual(s.delayFor({}), [6000, 14000]);
  s.dispatch({ type: 'select', id: 'four' });
  assert.deepEqual(s.delayFor({}), [550, 1100]);
  const orig = BOTS.four; let seen = 0;
  BOTS.four = { ...orig, observe: () => { seen++; } };
  try {
    s.dispatch({ type: 'start' });
    assert.equal(seen, 0, '쉬움은 지켜보지 않음');
    s.setLevel('normal');
    assert.ok(seen > 0, '보통은 화면이 바뀔 때마다 본다');
  } finally { BOTS.four = orig; s.destroy(); }
});

test('혼자 하는 방: 단계가 그대로면 기다리던 시계를 다시 맞추지 않는다', () => {
  const s = new LocalSession({ name: '나', level: 'normal', onRoom: () => {}, rng: seeded(7) });
  s.dispatch({ type: 'select', id: 'pyramid' }); s.dispatch({ type: 'start' });
  const t = s.timer;
  assert.ok(t);
  s.schedule();
  assert.equal(s.timer, t);
  s.destroy();
  assert.equal(s.timer, null);
});
