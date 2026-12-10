// 컴퓨터 '보통' 요령(묶음 boardA): 오목·9줄 바둑·장기·체커·큰 틱택토
// 게임마다 보통 vs 쉬움 20판(선 번갈아) 승률 ≥ 65%, 보통끼리 2판이 막힘 없이 끝나는지, 한 번 고르는 시간,
// 장기(perfect: false)는 차림 고르기의 숨김(상대 차림만 다른 두 판에서 같은 고르기)을 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import { chooseActions } from '../js/bot.js';
import { BOTS } from '../js/bots/index.js';
import { RENDER } from '../js/ui/games.js';
import { sendAttr } from '../js/ui/kit.js';
import omok from '../js/bots/omok.js';
import baduk from '../js/bots/baduk.js';
import janggi from '../js/bots/janggi.js';
import checkers from '../js/bots/checkers.js';
import ttt9 from '../js/bots/ttt9.js';

const MODS = { omok, baduk, janggi, checkers, ttt9 };
/** 고른 시간을 재는 껍데기로 등록(perfect·extra는 그대로) */
const TIMES = {};
for (const [id, mod] of Object.entries(MODS)) {
  TIMES[id] = [];
  BOTS[id] = { ...mod, pick(v, cands, ctx) { const t = performance.now(); try { return mod.pick(v, cands, ctx); } finally { TIMES[id].push(performance.now() - t); } } };
}

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

/** 컴퓨터 둘이 끝까지(test/bot.test.js의 playOut과 같음). levels[seat] = 'easy' | 'normal', 자리0이 먼저 */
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

// 오목 15×15: 엔진의 화면 버튼 따라가기(두 번 눌러 두기 → 고르기 화면 160개 + 무작위 따라가기 40갈래)가
// 한 번에 0.1~0.3초 걸려서 20판이 30초를 넘는다. 이 파일에서만 같은 '둘 수 있는 칸'을 한 번에 보내는
// 가벼운 화면으로 바꿔 둔다(쉬움 = 둘 수 있는 칸 중 아무거나, 보통 요령은 cands를 안 쓰고 view만 본다).
const realOmok = RENDER.omok;
function fastOmok(v) {
  if (v.over || !v.myTurn) return '';
  const ban = new Set(v.ban.map(p => p.join(','))), iBlack = v.myColor === 'black';
  let h = '';
  for (let r = 0; r < v.board.length; r++) for (let c = 0; c < v.board.length; c++) {
    if (!v.board[r][c] && !(iBlack && ban.has(`${r},${c}`))) h += `<i ${sendAttr({ type: 'place', r, c })}></i>`;
  }
  return h;
}

const SKILL = ['omok', 'baduk', 'janggi', 'checkers', 'ttt9'];
const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

for (const id of SKILL) {
  test(`보통 vs 쉬움 20판(선 번갈아): ${GAMES[id].title}`, t => {
    if (id === 'omok') RENDER.omok = fastOmok;
    try {
      TIMES[id].length = 0;
      let win = 0, draw = 0, acts = 0;
      for (let g = 0; g < 20; g++) {
        const ns = g % 2;   // 보통 자리: 짝수 판은 먼저(자리0), 홀수 판은 나중(자리1)
        const levels = ns === 0 ? ['normal', 'easy'] : ['easy', 'normal'];
        const { room, acts: n } = playOut(id, levels, 9000 + g * 31);
        assert.equal(room.phase, 'over', `${id} ${g}판: ${n}수 뒤에도 안 끝남`);
        acts += n;
        const w = room.result.winner;
        if (w === ns) win++; else if (w !== 0 && w !== 1) draw++;
      }
      const rate = (win + draw / 2) / 20;
      const times = TIMES[id].slice(3);   // 첫 몇 번은 JIT 데우기
      t.diagnostic(`${id}: 보통 승 ${win} · 무 ${draw} · 패 ${20 - win - draw} → 승률 ${(rate * 100).toFixed(0)}% · 판당 ${(acts / 20).toFixed(0)}수 · 고르기 평균 ${avg(times).toFixed(2)}ms · 최대 ${Math.max(...times).toFixed(1)}ms (${times.length}번)`);
      assert.ok(rate >= 0.65, `${id} 보통 승률 ${rate}`);
      assert.ok(avg(times) < 150, `${id} 평균 ${avg(times)}ms`);
      assert.ok(Math.max(...times) < 1000, `${id} 최대 ${Math.max(...times)}ms`);   // 최대는 여러 테스트가 동시에 돌 때 GC·부하로 튀어서 1초만 막는다(평균 150ms가 진짜 기준)
    } finally { RENDER.omok = realOmok; }
  });

  test(`보통끼리 2판이 막힘 없이 끝남: ${GAMES[id].title}`, t => {
    if (id === 'omok') RENDER.omok = fastOmok;
    try {
      for (const seed of [41, 77]) {
        const { room, acts } = playOut(id, ['normal', 'normal'], seed);
        assert.equal(room.phase, 'over', `${id} seed ${seed}: ${acts}수 뒤에도 안 끝남`);
        t.diagnostic(`${id} seed ${seed}: ${acts}수, 결과 ${JSON.stringify(room.result.winner)}`);
      }
    } finally { RENDER.omok = realOmok; }
  });
}

test('perfect 값: 장기만 false(차림을 몰래 동시에 고름), 나머지는 true', () => {
  assert.equal(omok.perfect, true); assert.equal(baduk.perfect, true);
  assert.equal(checkers.perfect, true); assert.equal(ttt9.perfect, true);
  assert.equal(janggi.perfect, false);
});

test('장기 숨김: 상대 차림만 다른 두 판에서 내 view가 같으면 고르기도 같다', () => {
  const rooms = [0, 3].map(oppPick => {
    const room = new Room(() => {}, { rng: seeded(5) });
    room.addHost('A'); room.join('B', 'b');
    room.act(0, { type: 'select', id: 'janggi' }); room.act(0, { type: 'start' });
    assert.ok(room.act(0, { type: 'setup', pick: oppPick }).ok);   // 상대(자리0)가 먼저 몰래 고름
    return room;
  });
  const [a, b] = rooms.map(r => r.viewFor(1).game);
  assert.deepEqual(a, b);   // 자리1이 보는 화면은 같다(상대 차림은 숨김)
  assert.equal(a.oppPick, null);
  for (const seed of [1, 2, 3, 4, 5]) {
    const pa = janggi.pick(a, [], { rnd: seeded(seed), seat: 1, mem: {} });
    const pb = janggi.pick(b, [], { rnd: seeded(seed), seat: 1, mem: {} });
    assert.deepEqual(pa, pb);
    assert.equal(pa.type, 'setup');
    assert.deepEqual(chooseActions(rooms[0], 1, 'normal', seeded(seed), {}, { budgetMs: 1e9 }), chooseActions(rooms[1], 1, 'normal', seeded(seed), {}, { budgetMs: 1e9 }));   // 시간 한도 없이 비교(부하에 안 흔들리게)
  }
});

test('장기: 차림 단계에서 보통도 차림을 고른다', () => {
  const room = new Room(() => {}, { rng: seeded(8) });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id: 'janggi' }); room.act(0, { type: 'start' });
  for (const s of [0, 1]) {
    const a = chooseActions(room, s, 'normal', seeded(s + 1), {})[0];
    assert.equal(a.type, 'setup');
    assert.ok(room.act(s, a).ok);
  }
  assert.equal(room.state.stage, 'play');
});

// --- 요령이 맞게 고르는지 몇 장면 ---
const tiny = () => ({ rnd: seeded(3), seat: 0, mem: {} });
const first = x => (Array.isArray(x) ? x[0] : x);

test('오목: 5 만들기 > 상대 4 막기 > 상대 열린 3 막기', () => {
  const N = 15;
  const view = (stones, myColor = 'white') => {
    const board = Array.from({ length: N }, () => Array(N).fill(0));
    for (const [r, c, x] of stones) board[r][c] = x;
    return { myTurn: true, over: false, board, ban: [], myColor, oppColor: myColor === 'white' ? 'black' : 'white', placed: stones.length };
  };
  // 상대 열린 3(7,5~7) → 양 끝(7,4 | 7,8) 중 하나로 막는다
  let a = first(omok.pick(view([[7, 5, 2], [7, 6, 2], [7, 7, 2], [3, 3, 1], [12, 12, 1]]), [], tiny()));
  assert.ok(a.r === 7 && (a.c === 4 || a.c === 8), JSON.stringify(a));
  // 한쪽 막힌 상대 4 → 남은 끝(7,8)
  a = first(omok.pick(view([[7, 3, 1], [7, 4, 2], [7, 5, 2], [7, 6, 2], [7, 7, 2], [3, 3, 1]]), [], tiny()));
  assert.deepEqual([a.r, a.c], [7, 8]);
  // 내 4(3,3~6)가 있으면 막기보다 이기기
  a = first(omok.pick(view([[7, 3, 1], [7, 4, 2], [7, 5, 2], [7, 6, 2], [7, 7, 2], [3, 3, 1], [3, 4, 1], [3, 5, 1], [3, 6, 1]]), [], tiny()));
  assert.ok(a.r === 3 && (a.c === 2 || a.c === 7), JSON.stringify(a));
  // 흑이면 3·3 금지 자리는 고르지 않는다
  const v = view([[7, 5, 1], [7, 6, 1], [5, 7, 1], [6, 7, 1], [0, 0, 2], [0, 14, 2], [14, 0, 2]], 'black');
  v.ban = [[7, 7]];
  const all = omok.pick(v, [], tiny());
  assert.ok(all.every(x => !(x.r === 7 && x.c === 7)));
});

test('오목: 실제 화면(두 번 눌러 두기) 그대로도 보통 수가 먼저 들어간다', () => {
  RENDER.omok = realOmok;
  const rnd = seeded(12);
  const room = new Room(() => {}, { rng: rnd });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id: 'omok' }); room.act(0, { type: 'start' });
  for (const [s, r, c] of [[0, 7, 4], [1, 2, 2], [0, 7, 5], [1, 2, 3], [0, 7, 6]]) assert.ok(room.act(s, { type: 'place', r, c }).ok);
  // 흑(자리0)이 열린 3을 만들었다 → 백(자리1, 보통)은 양 끝(7,3 | 7,7)을 막는다
  const t0 = performance.now();
  const list = chooseActions(room, 1, 'normal', rnd, {});
  const ms = performance.now() - t0;
  assert.ok(room.act(1, list[0]).ok);
  assert.ok(list[0].r === 7 && (list[0].c === 3 || list[0].c === 7), JSON.stringify(list[0]));
  assert.ok(ms < 2000);
});

test('바둑: 단수 잡기 · 내 눈 안 메우기 · 계가 단계에서 죽은 돌 표시 후 계가', () => {
  const N = 9;
  const mk = (rows, extra = {}) => {
    const board = rows.map(row => [...row].map(ch => (ch === 'X' ? 1 : ch === 'O' ? 2 : 0)));
    const legal = [];
    board.forEach((row, r) => row.forEach((x, c) => { if (!x) legal.push([r, c]); }));
    return { over: false, myTurn: true, stage: 'play', myColor: 'black', oppColor: 'white', size: N, komi: 6.5, board, legal, ko: [], moves: 30, passes: 0, dead: [], last: null, ...extra };
  };
  // 상대 돌(4,4)이 단수 → (4,5)로 잡는다
  let v = mk(['.........', '.........', '.........', '....X....', '...XO....', '....X....', '.........', '.........', '.........']);
  let a = first(baduk.pick(v, [], tiny()));
  assert.deepEqual([a.r, a.c], [4, 5]);
  // 계가: 내 집 안의 상대 돌 하나(죽은 돌)를 표시하고, 다 맞으면 계가
  const rows = ['..X.X....', 'XXXXXXXXX', '.........', '.........', '.........', '.........', '.........', 'OOOOOOOOO', '....O.O.X'];
  // 위: 흑(1) 집, 아래 끝 (8,8) 흑 돌 하나는 백 집 안에서 죽음
  v = mk(rows, { stage: 'count', moves: 60, agree: { me: false, opp: false } });
  v.legal = [];
  const mem = {};
  a = baduk.pick(v, [], { rnd: seeded(1), seat: 0, mem });
  assert.deepEqual(a, { type: 'dead', r: 8, c: 8 });   // 내 죽은 돌도 정직하게 표시
  v.dead = [[8, 8]];
  a = baduk.pick(v, [], { rnd: seeded(1), seat: 0, mem });
  assert.deepEqual(a, { type: 'score' });
});

test('장기: 공짜 차 잡기, 외통이 있으면 바로 둔다', () => {
  // 초(나, 아래) 차가 한의 공짜 차를 잡을 수 있는 장면을 room으로 만든다
  const room = new Room(() => {}, { rng: seeded(4) });
  room.addHost('A'); room.join('B', 'b');
  room.act(0, { type: 'select', id: 'janggi' }); room.act(0, { type: 'start' });
  room.act(0, { type: 'setup', pick: 0 }); room.act(1, { type: 'setup', pick: 0 });
  const s = room.state;
  // 판을 비우고 궁·사만 두고, 초 차(5,0) 앞에 한 차(5,8)
  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) s.board[r][c] = null;
  const cho = s.cho, han = 1 - cho;
  s.board[8][4] = { o: cho, p: 'gung' }; s.board[1][4] = { o: han, p: 'gung' };
  s.board[9][3] = { o: cho, p: 'sa' }; s.board[0][3] = { o: han, p: 'sa' };
  s.board[5][0] = { o: cho, p: 'cha' }; s.board[5][8] = { o: han, p: 'cha' };
  s.turn = cho;
  let a = first(chooseActions(room, cho, 'normal', seeded(2), {}));
  assert.deepEqual(a, { type: 'move', from: [5, 0], to: [5, 8] });
  // 외통: 한 궁(0,4)이 궁성 맨 윗줄, 초 차 두 개로 1행·0행을 잠근다
  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) s.board[r][c] = null;
  s.board[8][4] = { o: cho, p: 'gung' }; s.board[0][4] = { o: han, p: 'gung' };
  s.board[1][0] = { o: cho, p: 'cha' }; s.board[5][8] = { o: cho, p: 'cha' };
  a = first(chooseActions(room, cho, 'normal', seeded(2), {}));
  assert.ok(room.act(cho, a).ok);
  assert.equal(room.phase, 'over', JSON.stringify(a));
  assert.equal(room.result.winner, cho);
});

test('체커: 잡을 수 있으면 이어 잡기까지 고른다', () => {
  // 자리0(아래→위). (5,2) 내 말, (4,3)·(2,5) 상대 말 → (5,2)→(3,4)→(1,6) 두 번 잡기
  const board = Array.from({ length: 8 }, () => Array(8).fill(0));
  board[5][2] = 1; board[4][3] = -1; board[2][5] = -1; board[4][1] = -1; board[0][1] = -1;
  const v = { over: false, myTurn: true, flip: false, board, moves: [{ from: [5, 2], to: [[3, 4]], jump: true }], chain: null };
  let a = first(checkers.pick(v, [], tiny()));
  assert.deepEqual(a, { type: 'move', from: [5, 2], to: [3, 4] });
  board[5][2] = 0; board[4][3] = 0; board[3][4] = 1;
  a = first(checkers.pick({ ...v, chain: [3, 4] }, [], tiny()));
  assert.deepEqual(a, { type: 'move', from: [3, 4], to: [1, 6] });
});

test('큰 틱택토: 작은 판 따기 · 큰 줄 완성', () => {
  const cells = Array.from({ length: 9 }, () => Array(9).fill(null));
  const boards = Array(9).fill('open');
  // 0·1판은 내가 차지, 2판에서 0·1칸이 내 것 → 2판 2칸이면 큰 줄 완성
  boards[0] = 'me'; boards[1] = 'me';
  cells[2][0] = 'me'; cells[2][1] = 'me'; cells[2][4] = 'opp'; cells[5][5] = 'opp';
  const v = { over: false, myTurn: true, cells, boards, allowed: [2], free: false, ply: 12 };
  assert.deepEqual(first(ttt9.pick(v, [], tiny())), { type: 'place', b: 2, i: 2 });
});
