// 이동 카드 장기: 카드 10종·배치·움직임·잡기·승리·넘기기·덱 섞기·숨김 정보 + 무작위로 끝까지 30판 + 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { CARDS, CARD_IDS, cardTargets, legalMoves, homeCell, MAX_PLY } from '../js/games/cardjang.js';
import render from '../js/ui/board/cardjang.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const empty = () => Array.from({ length: 5 }, () => Array(5).fill(null));
const sortIds = a => a.slice().sort();
/** 빈 판에 말을 놓고 손패를 정한 상태(덱은 나머지 카드) */
function setup(pieces, { turn = 0, hands = [['updown', 'slant', 'cross'], ['updown', 'slant', 'cross']] } = {}) {
  const s = G.create(seeded(3), turn);
  s.board = empty();
  for (const [r, c, o, k] of pieces) s.board[r][c] = { o, k };
  s.hands = hands.map(h => h.slice());
  s.decks = hands.map(h => CARD_IDS.filter(id => !h.includes(id)));
  s.discards = [[], []];
  return s;
}
const mv = (card, from, to) => ({ type: 'move', card, from, to });

test('카드 10종: 모두 다르고, 이동 2~4개·최대 2칸·좌우 대칭, 다른 카드를 통째로 품지 않음, 4방향+장거리 없음', () => {
  assert.equal(CARD_IDS.length, 10);
  const key = id => CARDS[id].moves.map(m => m.join(',')).sort().join(' ');
  assert.equal(new Set(CARD_IDS.map(key)).size, 10, '이동이 같은 카드 없음');
  assert.equal(new Set(CARD_IDS.map(id => CARDS[id].name)).size, 10, '이름이 같은 카드 없음');
  for (const id of CARD_IDS) {
    const ms = CARDS[id].moves;
    assert.ok(ms.length >= 2 && ms.length <= 4, `${id} 이동 개수`);
    for (const [f, r] of ms) {
      assert.ok(Math.max(Math.abs(f), Math.abs(r)) <= 2 && (f || r), `${id} 범위`);
      assert.ok(ms.some(([a, b]) => a === f && b === -r), `${id} 좌우 대칭`);
    }
    for (const other of CARD_IDS) if (other !== id) {
      const big = new Set(CARDS[other].moves.map(m => m.join(',')));
      assert.ok(!ms.every(m => big.has(m.join(','))), `${id}가 ${other}에 다 들어감`);
    }
    // 가는 방향(8방위 기준)이 4가지 이상이면서 2칸짜리도 있는 카드는 없음
    const dirs = new Set(ms.map(([f, r]) => `${Math.sign(f)},${Math.sign(r)}`));
    assert.ok(!(dirs.size >= 4 && ms.some(([f, r]) => Math.abs(f) === 2 || Math.abs(r) === 2)), `${id} 너무 셈`);
  }
  const fwdOnly = CARD_IDS.filter(id => CARDS[id].moves.every(([f]) => f > 0));
  assert.ok(fwdOnly.length <= 2, '앞으로만 가는 카드는 적게');
  assert.ok(CARD_IDS.filter(id => CARDS[id].moves.some(([f]) => f < 0)).length >= 5, '뒤로 갈 수 있는 카드도 충분히');
});

test('처음 배치·덱: 왕은 뒷줄 가운데, 졸 셋 대칭, 각자 손패 3 + 덱 7 = 10종 한 장씩', () => {
  const s = G.create(seeded(5), 1);
  const at = (r, c) => s.board[r][c] && `${s.board[r][c].o}${s.board[r][c].k[0]}`;
  assert.deepEqual([at(4, 1), at(4, 2), at(4, 3), at(3, 2)], ['0p', '0k', '0p', '0p']);
  assert.deepEqual([at(0, 1), at(0, 2), at(0, 3), at(1, 2)], ['1p', '1k', '1p', '1p']);
  assert.equal(s.board.flat().filter(Boolean).length, 8);
  assert.deepEqual(homeCell(0), [4, 2]); assert.deepEqual(homeCell(1), [0, 2]);
  for (const seat of [0, 1]) {
    assert.equal(s.hands[seat].length, 3); assert.equal(s.decks[seat].length, 7);
    assert.deepEqual(sortIds([...s.hands[seat], ...s.decks[seat]]), sortIds(CARD_IDS));
  }
  assert.equal(s.turn, 1);
  // 어떤 카드로도 첫 수에 잡을 수 없음(맞붙은 말이 2칸 떨어진 곧은 앞에는 카드가 없음)
  for (const seat of [0, 1]) for (const id of CARD_IDS) for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    if (s.board[r][c]?.o !== seat) continue;
    assert.ok(cardTargets(s.board, seat, id, [r, c]).every(([y, x]) => !s.board[y][x]), `첫 수 잡기 ${seat} ${id}`);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test('카드 방향: 자리 0은 위가 앞, 자리 1은 뒤집혀 아래가 앞(오른쪽도 반대)', () => {
  const b = empty();
  // 날개 [1,±2],[-1,0]: 자리 0의 (2,2) → (1,0),(1,4),(3,2) / 자리 1의 (2,2) → (3,4),(3,0),(1,2)
  assert.deepEqual(sortIds(cardTargets(b, 0, 'wing', [2, 2]).map(String)), ['1,0', '1,4', '3,2']);
  assert.deepEqual(sortIds(cardTargets(b, 1, 'wing', [2, 2]).map(String)), ['1,2', '3,0', '3,4']);
  // 뛰어넘기는 앞으로 2칸 + 옆 1칸, 판 밖은 안 됨
  assert.deepEqual(sortIds(cardTargets(b, 0, 'leap', [2, 0]).map(String)), ['0,1']);
  assert.deepEqual(cardTargets(b, 0, 'leap', [1, 2]), []);
  // 내 말 칸은 못 가고 상대 말 칸은 감(가는 길의 말은 건너뜀)
  b[1][2] = { o: 0, k: 'pawn' }; b[0][1] = { o: 1, k: 'pawn' };
  assert.deepEqual(sortIds(cardTargets(b, 0, 'leap', [2, 2]).map(String)), ['0,1', '0,3']);
  assert.deepEqual(sortIds(cardTargets(b, 0, 'updown', [2, 2]).map(String)), ['3,2']);
});

test('잘못된 행동은 던지지 않고 거절', () => {
  const s = G.create(seeded(9), 0);
  const c0 = s.hands[0][0], notMine = CARD_IDS.find(id => !s.hands[0].includes(id));
  assert.equal(G.act(s, 1, mv(s.hands[1][0], [1, 2], [2, 2])).ok, false, '차례 아님');
  for (const bad of [null, 'move', {}, { type: 'jump', card: c0 }, { type: 'move' }, mv('nope', [3, 2], [2, 2]), mv('__proto__', [3, 2], [2, 2]),
    mv(notMine, [3, 2], [2, 2]), mv(c0, [3, 2]), mv(c0, [3, 2], [2]), mv(c0, [3.5, 2], [2, 2]), mv(c0, [9, 9], [2, 2]), mv(c0, '3,2', [2, 2]),
    mv(c0, [2, 2], [1, 2]), mv(c0, [1, 2], [2, 2]), mv(c0, [4, 2], [4, 1]), { type: 'pass', card: c0 }, { type: 'move', card: ['updown'], from: [3, 2], to: [2, 2] }]) {
    assert.equal(G.act(s, 0, bad).ok, false, JSON.stringify(bad));
  }
  // 카드 모양에 없는 칸
  const t = setup([[4, 2, 0, 'king'], [0, 2, 1, 'king']], { hands: [['updown', 'leap', 'side'], ['updown', 'slant', 'cross']] });
  assert.equal(G.act(t, 0, mv('updown', [4, 2], [3, 1])).ok, false, '앞뒤로 대각선은 못 감');
  assert.equal(G.act(t, 0, mv('leap', [4, 2], [3, 2])).ok, false);
  assert.equal(G.act(t, 0, mv('side', [4, 2], [4, 5])).ok, false, '판 밖');
  assert.equal(s.ply, 0); assert.equal(t.ply, 0);
});

test('카드를 내면 버린 더미로 가고 덱에서 한 장 뽑음, 덱이 비면 버린 더미를 섞어 덱으로', () => {
  const rng = seeded(21);
  const s = setup([[4, 2, 0, 'king'], [2, 0, 0, 'pawn'], [0, 2, 1, 'king'], [2, 4, 1, 'pawn']]);
  // 덱을 정해 두고 뽑기 순서 확인(뒤에서 뽑음)
  s.decks[0] = ['fork', 'side', 'hat', 'leap', 'far', 'back', 'wing'];
  assert.ok(G.act(s, 0, mv('updown', [2, 0], [1, 0]), rng).ok);
  assert.deepEqual(s.discards[0], ['updown']);
  assert.deepEqual(s.hands[0], ['slant', 'cross', 'wing']);
  assert.equal(s.decks[0].length, 6);
  assert.equal(s.drew[0], 'wing');
  assert.deepEqual(s.played[0], [{ card: 'updown', pass: false, shuffled: false }]);
  assert.equal(s.turn, 1);
  // 덱을 비워 두면 다음에 낼 때 버린 더미(방금 낸 카드 포함)를 섞어 덱으로
  s.decks[1] = [];
  s.discards[1] = ['fork', 'side', 'hat', 'leap', 'far', 'back', 'wing'];
  assert.ok(G.act(s, 1, mv('updown', [2, 4], [3, 4]), rng).ok);
  assert.deepEqual(s.discards[1], []);
  assert.equal(s.decks[1].length, 7);
  assert.equal(s.hands[1].length, 3);
  assert.deepEqual(sortIds([...s.hands[1], ...s.decks[1]]), sortIds(CARD_IDS));
  assert.equal(s.played[1][0].shuffled, true);
  const v0 = G.view(s, 0);
  assert.equal(v0.oppPlayed[0].shuffled, true);
  assert.deepEqual(v0.oppDiscard, []); assert.equal(v0.oppDeck, 7);
  assert.deepEqual(v0.oppPool, CARD_IDS, '버린 더미가 비면 상대 손·덱은 10종 전부');
});

test('잡기, 왕을 잡으면 승리, 끝난 뒤엔 못 둠', () => {
  const s = setup([[4, 2, 0, 'king'], [2, 2, 0, 'pawn'], [0, 2, 1, 'king'], [1, 1, 1, 'pawn'], [3, 3, 1, 'pawn']]);
  assert.ok(G.act(s, 0, mv('slant', [2, 2], [1, 1])).ok);   // 졸 잡기
  assert.equal(s.board[1][1].o, 0);
  assert.equal(s.last.cap, 'pawn');
  assert.equal(s.over, false);
  assert.ok(G.act(s, 1, mv('cross', [3, 3], [4, 2])).ok);   // 자리 1 졸이 비스듬히(아래가 앞) 자리 0 왕을 잡음
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: 1, reason: '왕을 잡아서 끝났어요.' });
  assert.equal(G.act(s, 0, mv('updown', [1, 1], [0, 1])).ok, false);
  const v0 = G.view(s, 0);
  assert.equal(v0.over, true); assert.equal(v0.myTurn, false); assert.deepEqual(v0.oppHand, s.hands[1], '끝나면 상대 손패 공개');
});

test('왕이 상대 왕의 처음 칸에 들어가면 승리(졸은 안 됨)', () => {
  const t = setup([[1, 2, 0, 'king'], [1, 1, 0, 'pawn'], [2, 4, 1, 'king'], [4, 0, 1, 'pawn']]);
  assert.ok(G.act(t, 0, mv('slant', [1, 1], [0, 2])).ok, '졸이 들어감');
  assert.equal(t.over, false);
  const u = setup([[1, 2, 0, 'king'], [2, 4, 1, 'king'], [4, 0, 1, 'pawn']]);
  assert.ok(G.act(u, 0, mv('updown', [1, 2], [0, 2])).ok);
  assert.equal(u.over, true);
  assert.deepEqual(G.result(u), { winner: 0, reason: '왕이 상대 왕의 처음 칸에 들어가서 끝났어요.' });
  // 자리 1 왕은 (4,2)로
  const w = setup([[2, 0, 0, 'king'], [3, 2, 1, 'king']], { turn: 1 });
  assert.ok(G.act(w, 1, mv('updown', [3, 2], [4, 2])).ok);
  assert.equal(G.result(w).winner, 1);
});

test('넘기기: 어떤 카드로도 못 움직일 때만 한 장 버리고 뽑기(덱이 비면 섞기)', () => {
  // 이 카드 구성에서는 손패 3장이 한꺼번에 막히는 판이 없어서(막히는 카드는 많아야 1장),
  // 손패를 '뛰어넘기' 한 장으로 줄인 상태로 넘기기 길을 검사한다. 왕이 맨 윗줄이라 앞으로 2칸을 못 간다.
  const rng = seeded(4);
  const s = setup([[0, 0, 0, 'king'], [4, 4, 1, 'king']], { hands: [['leap'], ['updown', 'slant', 'cross']] });
  s.decks[0] = []; s.discards[0] = CARD_IDS.filter(id => id !== 'leap');
  const v = G.view(s, 0);
  assert.deepEqual(v.moves, []); assert.equal(v.canPass, true);
  assert.equal(G.act(s, 0, { type: 'pass', card: 'slant' }, rng).ok, false, '손에 없는 카드');
  assert.ok(G.act(s, 0, { type: 'pass', card: 'leap' }, rng).ok);
  assert.equal(s.turn, 1); assert.equal(s.ply, 1);
  assert.equal(s.hands[0].length, 1); assert.equal(s.decks[0].length, 9); assert.deepEqual(s.discards[0], []);
  assert.deepEqual(s.played[0], [{ card: 'leap', pass: true, shuffled: true }]);
  assert.equal(G.view(s, 1).last.pass, true);
  // 움직일 수 있으면 넘기기 불가
  const t = G.create(seeded(2), 0);
  assert.equal(G.view(t, 0).canPass, false);
  assert.equal(G.act(t, 0, { type: 'pass', card: t.hands[0][0] }, rng).ok, false);
  // 실제 판: 말이 하나만 남아도 어느 칸에서든 막히는 카드는 많아야 1장(그래서 손패 3장이 다 막히는 일은 없음)
  const cells = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) cells.push([r, c]);
  for (const [r, c] of cells) {
    const b = empty(); b[r][c] = { o: 0, k: 'king' };
    assert.ok(CARD_IDS.filter(id => !cardTargets(b, 0, id, [r, c]).length).length <= 1, `${r},${c}`);
  }
});

test(`합 ${MAX_PLY}수가 지나면 무승부`, () => {
  const s = G.create(seeded(8), 0);
  s.ply = MAX_PLY - 1;
  const m = legalMoves(s, 0)[0];
  assert.ok(G.act(s, 0, mv(m.card, m.from, m.to[0]), seeded(1)).ok);
  assert.equal(s.over, true);
  assert.deepEqual(G.result(s), { winner: -1, reason: `${MAX_PLY}수가 지나 비겼어요.` });
});

test('숨김 정보: 상대 손패·덱 순서·상대가 뽑은 카드는 화면 데이터에 없음', () => {
  const rng = seeded(31);
  const s = G.create(rng, 0);
  // 몇 수 두고 나서
  for (let i = 0; i < 6; i++) { const m = legalMoves(s, s.turn).find(x => x.to.some(([r, c]) => !s.board[r][c])); G.act(s, s.turn, mv(m.card, m.from, m.to.find(([r, c]) => !s.board[r][c])), rng); }
  assert.equal(s.over, false);
  const v0 = G.view(s, 0), json = JSON.stringify(v0);
  assert.equal(v0.oppHand, null);
  assert.equal(v0.oppHandCount, 3);
  assert.ok(!json.includes(JSON.stringify(s.hands[1])), '상대 손패 배열이 없음');
  assert.ok(!json.includes(JSON.stringify(s.decks[1])) && !json.includes(JSON.stringify(s.decks[0])), '덱 순서가 없음');
  assert.ok(!('drew' in v0) && v0.myDrew === s.drew[0]);
  // 상대 손패·덱 안에서 카드를 바꿔 넣어도(숨긴 것만 다른 상태) 내 화면 데이터는 똑같음
  const t = JSON.parse(JSON.stringify(s));
  [t.hands[1][0], t.decks[1][0]] = [t.decks[1][0], t.hands[1][0]];
  t.decks[1].reverse(); t.drew[1] = t.hands[1][2];
  t.decks[0].reverse();   // 내 덱 순서도 나에게 안 보임
  assert.deepEqual(G.view(t, 0), v0);
  // 공개 정보로 셀 수 있는 것: 상대 손·덱 = 10종 − 상대 버린 더미
  assert.deepEqual(sortIds(v0.oppPool), sortIds([...s.hands[1], ...s.decks[1]]));
  // 반대 자리도
  const v1 = G.view(s, 1);
  assert.ok(!JSON.stringify(v1).includes(JSON.stringify(s.hands[0])));
  assert.deepEqual(v1.hand, s.hands[1]);
});

test('화면 데이터: 내 차례일 때만 둘 수 있는 수, 내 말·뒤집기·목표 칸, 상태는 JSON으로 저장 가능', () => {
  const s = G.create(seeded(6), 0);
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, false);
  assert.equal(v0.over, false); assert.equal(v1.over, false);
  assert.ok(v0.moves.length > 0); assert.deepEqual(v1.moves, []);
  assert.ok(v0.moves.every(m => v0.hand.includes(m.card)));
  assert.equal(v0.canPass, false); assert.equal(v1.canPass, false);
  assert.equal(v0.board[4][2].mine, true); assert.equal(v1.board[4][2].mine, false); assert.equal(v0.board[4][2].k, 'king');
  assert.equal(v0.flip, false); assert.equal(v1.flip, true);
  assert.deepEqual(v0.goal, [0, 2]); assert.deepEqual(v1.goal, [4, 2]);
  assert.deepEqual(v0.oppGoal, [4, 2]);
  assert.equal(G.result(s), null);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

/** 화면 데이터만 보고 고르는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.canPass) return { type: 'pass', card: pick(rng, v.hand) };
  const m = pick(rng, v.moves);
  return { type: 'move', card: m.card, from: m.from, to: pick(rng, m.to) };
}

test('무작위로 끝까지 30판(예외·멈춤 없음, 새로고침 복원 흉내)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 목록 연결 전에도 방으로 돌려 보기
  const rng = seeded(12);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const reasons = {};
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps <= MAX_PLY + 1, '끝나지 않음');
      room.state = JSON.parse(JSON.stringify(room.state));   // 방장 새로고침처럼 JSON으로 되살려도 이어서
      let moved = false;
      for (const seat of [0, 1]) {
        const a = randomAction(views[seat].game, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없음 ${JSON.stringify(views[0].game).slice(0, 300)}`);
      for (const seat of [0, 1]) {
        const g = views[seat].game;
        assert.equal(typeof render(g, { me: seat, meName: 'A', oppName: 'B', local: {} }), 'string');
        // 손패·덱·버린 더미는 늘 10장
        assert.equal(g.hand.length + g.myDeck + g.myDiscard.length, 10);
      }
    }
    assert.equal(room.phase, 'over');
    assert.ok([0, 1, -1].includes(room.result.winner));
    reasons[room.result.reason] = (reasons[room.result.reason] || 0) + 1;
  }
  assert.ok(Object.keys(reasons).length >= 2, `끝나는 방식이 다양해야 함 ${JSON.stringify(reasons)}`);
});

test('화면: 카드→말→칸 / 말→카드, 넘기기, 끝난 판, 엉뚱한 화면 상태에서도 문자열', () => {
  const s = G.create(seeded(14), 0);
  const c = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
  const v0 = G.view(s, 0);
  const h0 = render(v0, c(0));
  assert.match(h0, /class="cardjang-board"/);
  assert.equal((h0.match(/class="cardjang-cell/g) || []).length, 25);
  assert.match(h0, /class="cardjang-cell[^"]*pick/);
  assert.equal((h0.match(/cardjang-backs"><i><\/i><i><\/i><i><\/i>/g) || []).length, 1, '상대 손패는 뒷면 3장');
  assert.ok(!/data-send-local/.test(h0), '아무것도 안 골랐으면 보낼 칸 없음');
  // 카드 고르고 말 고르면 갈 칸이 data-send-local로
  const m = v0.moves[0];
  const h2 = render(v0, c(0, { card: m.card, from: m.from }));
  assert.match(h2, /data-send-local=/);
  assert.match(h2, /&quot;\$card&quot;/); assert.match(h2, /&quot;\$from&quot;/);
  assert.equal((h2.match(/class="cardjang-cell[^"]*\bcan\b/g) || []).length, m.to.length);
  // 말만 고르면 갈 수 있는 칸은 옅게(보내지 않음), 카드만 고르면 말 고르기
  const hp = render(v0, c(0, { from: m.from }));
  assert.match(hp, /cardjang-cell[^"]*peek/); assert.ok(!/data-send-local/.test(hp));
  const hc = render(v0, c(0, { card: m.card }));
  assert.match(hc, /cardjang-card sel/);
  // 엉뚱한 화면 상태(없는 카드·판 밖 칸·상대 차례)
  for (const local of [{ card: 'nope', from: [9, 9] }, { card: '__proto__', from: 'x' }, { card: null, from: null }, { from: [0, 2] }]) {
    assert.equal(typeof render(v0, c(0, local)), 'string');
  }
  const h1 = render(G.view(s, 1), c(1, { card: m.card, from: m.from }));
  assert.ok(!/data-send|data-local/.test(h1), '상대 차례엔 누를 것 없음');
  // 자리 1 화면은 뒤집혀서 첫 칸이 (4,4), 자리 0 왕 줄이 위로 가지 않음
  assert.match(h1, /^[\s\S]*?class="cardjang-grid"><div class="cardjang-cell[^"]*"\s*><\/div><div class="cardjang-cell[^"]*"\s*><span class="cardjang-pc op pawn/);
  // 넘기기 화면
  const p = setup([[0, 0, 0, 'king'], [4, 4, 1, 'king']], { hands: [['leap'], ['updown', 'slant', 'cross']] });
  const hpass = render(G.view(p, 0), c(0));
  assert.match(hpass, /&quot;type&quot;:&quot;pass&quot;/);
  // 끝난 판: 상대 손패 공개, 누를 것 없음
  s.over = true; s.winner = 0; s.reason = '왕을 잡아서 끝났어요.'; s.turn = null;
  const ho = render(G.view(s, 1), c(1, { card: m.card }));
  assert.ok(!/data-send|data-local/.test(ho));
  assert.match(ho, /왕을 잡아서/);
  assert.ok(!/cardjang-backs/.test(ho));
});
