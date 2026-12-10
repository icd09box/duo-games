// 게임 규칙 검증: 정해진 수순 몇 가지 + 게임마다 무작위로 끝까지 두기(예외 없이 끝나는지, 화면 데이터로 둘 수 있는지)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES, GROUPS } from '../js/games/index.js';
const FIRST = ['tiles', 'bid99', 'tilebet', 'indian', 'holdem', 'twoface', 'bigsmall', 'cups'];
import { handValue, compareValues } from '../js/games/holdem.js';
import { newBetting, startHand, bet, settle } from '../js/games/betting.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

function mkRoom(rng) {
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  return { room, views };
}

/** 화면 데이터만 보고 둘 수 있는 행동 하나(무작위) */
function randomAction(id, v, rng) {
  const betAct = b => {
    const r = rng();
    if (r < 0.1) return { type: 'fold' };
    if (r < 0.4 && b.maxRaise > 0) return { type: 'raise', amount: 1 + Math.floor(rng() * Math.min(3, b.maxRaise)) };
    return { type: 'call' };
  };
  switch (id) {
    case 'tiles': return v.myTurn && { type: 'play', n: pick(rng, v.hand) };
    case 'bid99': return v.myTurn && { type: 'bid', n: Math.floor(rng() * (v.myLeft + 1)) };
    case 'tilebet':
      if (v.stage === 'pick') return v.myPick == null && { type: 'pick', n: pick(rng, v.myTiles) };
      return v.bet.myTurn && betAct(v.bet);
    case 'indian': case 'holdem': case 'twoface': return v.bet.myTurn && betAct(v.bet);
    case 'bigsmall':
      if (!v.myTurn) return null;
      return v.stage === 'claim' ? { type: 'claim', big: rng() < 0.5 } : { type: 'guess', believe: rng() < 0.5, stake: 1 + Math.floor(rng() * v.stakeMax) };
    case 'cups': {
      if (!v.myTurn) return null;
      const cups = v.cups.map((c, i) => (c.mine.length < v.perCup ? i : -1)).filter(i => i >= 0);
      return { type: 'place', n: pick(rng, v.myCubes), cup: pick(rng, cups) };
    }
  }
  return null;
}

// 1차 게임만 여기서 무작위로 끝까지 둔다(2차부터는 게임마다 test/<id>.test.js에 같은 검사가 있다)
for (const g of GROUPS[0].games.filter(g => FIRST.includes(g.id))) {
  test(`${g.title}: 무작위로 끝까지 30판(예외 없음, 결과·승수 기록)`, () => {
    const rng = seeded(7 + g.id.length);
    const { room, views } = mkRoom(rng);
    assert.ok(room.select(0, g.id).ok);
    let finished = 0;
    for (let game = 0; game < 30; game++) {
      assert.ok(room.start().ok, '시작');
      let steps = 0;
      while (room.phase === 'playing') {
        assert.ok(++steps < 3000, '끝나지 않음');
        let moved = false;
        for (const seat of [0, 1]) {
          const a = randomAction(g.id, views[seat].game, rng);
          if (!a) continue;
          const r = room.act(seat, a);
          assert.ok(r.ok, `${g.id} 행동 실패: ${JSON.stringify(a)} → ${r.error}`);
          moved = true; break;
        }
        assert.ok(moved, `${g.id}: 아무도 둘 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
      }
      assert.equal(room.phase, 'over');
      assert.ok([0, 1, -1].includes(room.result.winner));
      finished++;
    }
    assert.equal(finished, 30);
    assert.ok(room.score[0] + room.score[1] <= 30);
  });
}

test('방: 게임은 고르고 시작해야, 차례 아닌 사람·이상한 요청은 막힘, 기권하면 상대 승', () => {
  const { room, views } = mkRoom(seeded(1));
  assert.equal(room.start().ok, false);
  assert.equal(room.act(1, { type: 'select', id: '__proto__' }).ok, false);
  assert.ok(room.act(1, { type: 'select', id: 'tiles' }).ok);
  assert.ok(room.act(0, { type: 'start' }).ok);
  const t = views[0].game.myTurn ? 1 : 0;   // 차례 아닌 사람
  assert.equal(room.act(t, { type: 'play', n: 3 }).ok, false);
  for (const bad of [null, 'x', {}, { type: 'play' }, { type: 'play', n: 9 }, { type: 'play', n: 2.5 }]) assert.equal(room.act(1 - t, bad).ok, false);
  assert.ok(room.act(t, { type: 'resign' }).ok);
  assert.equal(room.phase, 'over'); assert.equal(room.result.winner, 1 - t);
  assert.equal(room.score[1 - t], 1);
  assert.ok(room.act(0, { type: 'start' }).ok, '다시 하기');
});

test('방: 세 번째 사람은 못 들어오고, 끊긴 자리는 같은 이름으로 되찾는다(게임 중), 접속 중인 자리는 못 뺏는다', () => {
  const { room } = mkRoom(seeded(2));
  assert.equal(room.join('C', 'tc'), -1);
  room.select(0, 'cups'); room.start();
  assert.equal(room.join('B', 'other'), -1, '접속 중인 B 자리는 이름으로 못 가져감');
  room.disconnect(1);
  assert.equal(room.seats[1].connected, false);
  assert.equal(room.join('B', 'newdevice'), 1);
  assert.equal(room.seats[1].token, 'newdevice');
});

test('흑백 숫자패: 상대 숫자는 끝날 때까지 안 보이고 색만, 이긴 사람이 다음 판 선', () => {
  const s = GAMES.tiles.create(Math.random, 0);
  assert.ok(GAMES.tiles.act(s, 0, { type: 'play', n: 7 }).ok);
  const v1 = GAMES.tiles.view(s, 1);
  assert.equal(v1.pendingColor, 'white'); assert.ok(!JSON.stringify(v1).includes('"myPending":7'));
  assert.ok(GAMES.tiles.act(s, 1, { type: 'play', n: 8 }).ok);
  assert.deepEqual(s.pts, [0, 1]); assert.equal(s.lead, 1);
  const v0 = GAMES.tiles.view(s, 0);
  assert.equal(v0.history[0].opp, null); assert.equal(v0.history[0].oppColor, 'black'); assert.equal(v0.history[0].mine, 7);
});

test('99 입찰: 먼저 건 금액은 한 자리/두 자리만, 남은 점수는 불 칸으로만', () => {
  const s = GAMES.bid99.create(Math.random, 1);
  assert.equal(GAMES.bid99.act(s, 1, { type: 'bid', n: 100 }).ok, false);
  assert.ok(GAMES.bid99.act(s, 1, { type: 'bid', n: 35 }).ok);
  const v = GAMES.bid99.view(s, 0);
  assert.equal(v.pending, 'black'); assert.equal(v.oppLamps, 4); assert.equal(v.oppLeft, null);
  assert.ok(GAMES.bid99.act(s, 0, { type: 'bid', n: 9 }).ok);
  assert.deepEqual(s.pts, [0, 1]); assert.deepEqual(s.left, [90, 64]);
});

test('인디언 포커: 내 카드는 안 보이고, 10 들고 포기하면 벌칙 5', () => {
  const s = GAMES.indian.create(seeded(3), 0);
  s.cards = [10, 4];
  const v0 = GAMES.indian.view(s, 0);
  assert.equal(v0.oppCard, 4); assert.ok(!('cards' in v0));
  const before = s.b.chips.slice();
  assert.ok(GAMES.indian.act(s, 0, { type: 'fold' }).ok);
  // 판돈 2(참가비) → 1번 자리, 벌칙 5 → 1번 자리
  assert.equal(s.b.chips[1], before[1] + 2 + 5 - 1);   // 다음 판 참가비 1 빠짐
  assert.equal(GAMES.indian.view(s, 0).last.penalty.mine, true);
});

test('인디언 홀덤 족보: 트리플 > 스트레이트 > 페어 > 높은 수', () => {
  const v = c => handValue(c);
  assert.ok(compareValues(v([5, 5, 5]), v([8, 9, 10])) > 0);
  assert.ok(compareValues(v([3, 4, 5]), v([10, 10, 9])) > 0);
  assert.ok(compareValues(v([2, 2, 3]), v([10, 9, 7])) > 0);
  assert.ok(compareValues(v([9, 9, 4]), v([9, 9, 3])) > 0);
  assert.equal(compareValues(v([1, 2, 3]), v([3, 2, 1])), 0);
});

test('칩 걸기: 올리기·따라가기·한도, 비기면 판돈이 넘어감', () => {
  const b = newBetting(5);
  assert.ok(startHand(b, 0));
  assert.equal(bet(b, 1, { type: 'call' }).ok, false, '차례 아님');
  assert.equal(bet(b, 0, { type: 'raise', amount: 5 }).ok, false, '한도(4) 넘음');
  assert.ok(bet(b, 0, { type: 'raise', amount: 4 }).ok);
  assert.deepEqual(b.chips, [0, 4]);
  assert.equal(bet(b, 1, { type: 'call' }).end, 'show');
  settle(b, -1);
  assert.equal(b.pot, 10); assert.deepEqual(b.chips, [0, 0]);
});

test('컵 쟁탈: 상대 숫자는 공개 전까지 개수만, 한 컵 2개 제한', () => {
  const s = GAMES.cups.create(Math.random, 0);
  assert.ok(GAMES.cups.act(s, 0, { type: 'place', n: 9, cup: 2 }).ok);
  const v1 = GAMES.cups.view(s, 1);
  assert.equal(v1.cups[2].oppCount, 1); assert.equal(v1.cups[2].opp, null); assert.equal(v1.lastCup, 2);
  assert.ok(GAMES.cups.act(s, 1, { type: 'place', n: 1, cup: 2 }).ok);
  assert.ok(GAMES.cups.act(s, 0, { type: 'place', n: 8, cup: 2 }).ok);
  assert.ok(GAMES.cups.act(s, 1, { type: 'place', n: 2, cup: 0 }).ok);
  assert.equal(GAMES.cups.act(s, 0, { type: 'place', n: 7, cup: 2 }).ok, false);
});

test('크다 작다: 비밀 카드는 숨기는 사람만, 거짓말을 믿으면 진다', () => {
  const s = GAMES.bigsmall.create(seeded(4), 0);
  s.open = 7; s.hidden = 3;
  assert.equal(GAMES.bigsmall.view(s, 1).hidden, null);
  assert.equal(GAMES.bigsmall.view(s, 0).hidden, 3);
  assert.ok(GAMES.bigsmall.act(s, 0, { type: 'claim', big: true }).ok);   // 거짓말
  assert.ok(GAMES.bigsmall.act(s, 1, { type: 'guess', believe: true, stake: 2 }, seeded(5)).ok);
  assert.deepEqual(s.pts, [12, 8]);
  assert.equal(s.last.lied, true);
});

test('칩 게임: 끝나면 칩이 사라지지 않는다(넘어간 판돈은 반씩 돌려줌)', () => {
  for (const id of ['tilebet', 'indian', 'holdem', 'twoface']) {
    const rng = seeded(11 + id.length);
    const { room } = mkRoom(rng);
    room.select(0, id);
    for (let k = 0; k < 20; k++) {
      room.start();
      let guard = 0;
      while (room.phase === 'playing' && guard++ < 3000) {
        for (const seat of [0, 1]) {
          const a = randomAction(id, room.viewFor(seat).game, rng);
          if (a) { room.act(seat, a); break; }
        }
      }
      const b = room.state.b;
      assert.equal(b.pot, 0);
      assert.ok(b.chips[0] + b.chips[1] >= 2 * (id === 'tilebet' ? 15 : 20) - 1, `${id} 칩 합 ${b.chips}`);
    }
  }
});

test('컵 쟁탈: 컵 수가 같으면 가져간 컵의 합으로 가린다', () => {
  const s = GAMES.cups.create(Math.random, 0);
  s.over = true;
  s.cups = [[[9], [1]], [[1], [9]], [[2], [2]], [[], []], [[], []]];
  const r = GAMES.cups.result(s);
  assert.deepEqual(r.score, [1, 1]); assert.equal(r.winner, -1); assert.deepEqual(r.tiebreak, [9, 9]);
  s.cups[0][0] = [9, 8];
  assert.equal(GAMES.cups.result(s).winner, 0);
});
