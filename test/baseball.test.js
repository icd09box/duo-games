// 숫자 야구 규칙·화면 검증: 스트라이크·볼 계산, 동시에 비밀 수 정하기와 숨김 정보, 번갈아 부르기,
// 먼저 맞힘·마지막 한 번(비김)·12번 비김, 이상한 요청, 무작위 30판(Room 흐름), 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import baseball, { LEN, MAX_GUESSES, isCode, judge } from '../js/games/baseball.js';
import render from '../js/ui/board/baseball.js';

// index.js에 아직 연결 전이어도 Room으로 돌릴 수 있게 테스트 안에서만 끼워 넣는다
if (!Object.hasOwn(GAMES, 'baseball')) GAMES.baseball = baseball;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const C = (me, local = {}) => ({ me, meName: '나나', oppName: '너너', local });
const dec = h => h.replaceAll('&quot;', '"');
const countOf = (h, sub) => dec(h).split(sub).length - 1;
const act = (s, seat, a) => baseball.act(s, seat, a);
/** 둘 다 비밀 수를 정한 상태 */
function ready(sec0 = [1, 2, 3, 4], sec1 = [5, 6, 7, 8], first = 0) {
  const s = baseball.create(Math.random, first);
  assert.ok(act(s, 0, { type: 'set', digits: sec0 }).ok);
  assert.ok(act(s, 1, { type: 'set', digits: sec1 }).ok);
  return s;
}
const guess = (s, seat, d) => act(s, seat, { type: 'guess', digits: d });
/** 서로 다른 숫자 4개짜리 모든 수(5040개) */
const ALL = [];
for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) for (let c = 0; c < 10; c++) for (let d = 0; d < 10; d++) {
  const x = [a, b, c, d];
  if (new Set(x).size === 4) ALL.push(x);
}

test('스트라이크·볼: 자리·숫자 다 맞으면 S, 숫자만 맞으면 B, 0도 숫자, 서로 다른 숫자 4개만 수로 인정', () => {
  assert.deepEqual(judge([1, 2, 3, 4], [1, 2, 3, 4]), { s: 4, b: 0 });
  assert.deepEqual(judge([1, 2, 3, 4], [4, 3, 2, 1]), { s: 0, b: 4 });
  assert.deepEqual(judge([1, 2, 3, 4], [5, 6, 7, 8]), { s: 0, b: 0 });
  assert.deepEqual(judge([1, 2, 3, 4], [1, 3, 5, 6]), { s: 1, b: 1 });
  assert.deepEqual(judge([0, 1, 2, 3], [3, 1, 0, 9]), { s: 1, b: 2 });
  assert.equal(ALL.length, 5040);
  assert.ok(isCode([0, 1, 2, 3])); assert.ok(isCode([9, 8, 7, 6]));
  for (const bad of [[1, 1, 2, 3], [1, 2, 3], [1, 2, 3, 4, 5], [1, 2, 3, 10], [-1, 2, 3, 4], [1.5, 2, 3, 4], ['1', 2, 3, 4], [null, 1, 2, 3], '1234', 1234, null, { length: 4 }]) {
    assert.equal(isCode(bad), false, JSON.stringify(bad));
  }
  const holes = [1, , 3, 4];   // eslint-disable-line no-sparse-arrays
  assert.equal(isCode(holes), false, '빈칸 있는 배열');
});

test('비밀 수 정하기: 동시 행동(둘 다 myTurn), 한 번만, 상대 수는 view에 없음(정했는지만), 둘 다 정하면 먼저 부르는 쪽부터', () => {
  const s = baseball.create(Math.random, 1);
  let v0 = baseball.view(s, 0), v1 = baseball.view(s, 1);
  assert.equal(v0.stage, 'setup'); assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, true);
  assert.equal(v0.iFirst, false); assert.equal(v1.iFirst, true);
  assert.equal(guess(s, 1, [1, 2, 3, 4]).ok, false, '정하기 전엔 못 부름');
  assert.equal(act(s, 0, { type: 'set', digits: [1, 1, 2, 3] }).ok, false);
  assert.ok(act(s, 0, { type: 'set', digits: [0, 9, 1, 8] }).ok);
  assert.equal(act(s, 0, { type: 'set', digits: [2, 3, 4, 5] }).ok, false, '한 번만');
  v0 = baseball.view(s, 0); v1 = baseball.view(s, 1);
  assert.equal(v0.myTurn, false); assert.deepEqual(v0.mySecret, [0, 9, 1, 8]); assert.equal(v0.oppSet, false);
  assert.equal(v1.myTurn, true); assert.equal(v1.mySecret, null); assert.equal(v1.oppSet, true); assert.equal(v1.oppSecret, null);
  // 상대가 무엇을 정했든 내 view는 똑같다(데이터에 없음)
  const s2 = baseball.create(Math.random, 1);
  act(s2, 0, { type: 'set', digits: [5, 4, 3, 2] });
  assert.equal(JSON.stringify(baseball.view(s2, 1)), JSON.stringify(v1));
  assert.ok(!JSON.stringify(v1).includes('0,9,1,8'));
  assert.ok(act(s, 1, { type: 'set', digits: [3, 4, 5, 6] }).ok);
  v0 = baseball.view(s, 0); v1 = baseball.view(s, 1);
  assert.equal(v0.stage, 'play'); assert.equal(v1.myTurn, true, '자리1이 먼저'); assert.equal(v0.myTurn, false);
  assert.equal(v0.oppSecret, null); assert.ok(!JSON.stringify(v0).includes('3,4,5,6'), '시작해도 상대 수는 숨김');
  assert.equal(act(s, 1, { type: 'set', digits: [1, 2, 3, 4] }).ok, false, '시작한 뒤엔 못 정함');
});

test('부르기: 번갈아, 결과는 둘 다 봄, 차례 아닌 사람·같은 수 두 번은 err', () => {
  const s = ready([1, 2, 3, 4], [5, 6, 7, 8], 0);
  assert.equal(guess(s, 1, [1, 2, 3, 5]).ok, false, '자리0 차례');
  assert.ok(guess(s, 0, [5, 7, 6, 0]).ok);
  assert.equal(guess(s, 0, [5, 6, 7, 9]).ok, false, '한 번씩');
  assert.ok(guess(s, 1, [1, 3, 5, 6]).ok);
  const v0 = baseball.view(s, 0), v1 = baseball.view(s, 1);
  assert.deepEqual(v0.myGuesses, [{ n: 1, d: [5, 7, 6, 0], s: 1, b: 2 }]);
  assert.deepEqual(v0.oppGuesses, [{ n: 1, d: [1, 3, 5, 6], s: 1, b: 1 }]);
  assert.deepEqual(v1.myGuesses, v0.oppGuesses); assert.deepEqual(v1.oppGuesses, v0.myGuesses);
  assert.deepEqual(v0.last, { by: 'opp', n: 1 }); assert.deepEqual(v1.last, { by: 'me', n: 1 });
  assert.equal(guess(s, 0, [5, 7, 6, 0]).ok, false, '이미 부른 수');
  assert.equal(s.turn, 0);
  assert.equal(baseball.result(s), null);
});

test('나중 쪽이 먼저 맞히면 바로 이김, 먼저 부른 쪽이 맞히면 상대에게 마지막 한 번(맞히면 비김, 못 맞히면 짐)', () => {
  // 나중 쪽(자리1)이 먼저 맞힘
  const a = ready([1, 2, 3, 4], [5, 6, 7, 8], 0);
  assert.ok(guess(a, 0, [0, 1, 2, 3]).ok);
  assert.ok(guess(a, 1, [1, 2, 3, 4]).ok);
  assert.equal(a.over, true);
  assert.deepEqual(baseball.result(a), { winner: 1, reason: '1번째 부름에서 먼저 맞혔어요.' });
  // 먼저 부른 쪽(자리0)이 맞힘 → 자리1 마지막 한 번 → 맞힘 → 비김
  const b = ready([1, 2, 3, 4], [5, 6, 7, 8], 0);
  assert.ok(guess(b, 0, [5, 6, 7, 8]).ok);
  assert.equal(b.over, false); assert.equal(baseball.result(b), null);
  let v1 = baseball.view(b, 1), v0 = baseball.view(b, 0);
  assert.equal(v1.lastChance, true); assert.equal(v1.myTurn, true); assert.equal(v0.myTurn, false); assert.equal(v0.lastChance, true);
  assert.equal(v1.oppSecret, null, '아직 공개 안 함');
  assert.equal(guess(b, 0, [5, 6, 7, 9]).ok, false);
  assert.ok(guess(b, 1, [1, 2, 3, 4]).ok);
  assert.deepEqual(baseball.result(b), { winner: -1, reason: '둘 다 1번째에 맞혀서 비겼어요.' });
  // 마지막 한 번을 놓치면 먼저 맞힌 쪽 승
  const c = ready([1, 2, 3, 4], [5, 6, 7, 8], 1);
  assert.ok(guess(c, 1, [9, 0, 1, 2]).ok);
  assert.ok(guess(c, 0, [8, 7, 6, 5]).ok);
  assert.ok(guess(c, 1, [1, 2, 3, 4]).ok);       // 자리1(먼저)이 2번째에 맞힘
  assert.equal(baseball.view(c, 0).lastChance, true);
  assert.ok(guess(c, 0, [5, 6, 8, 7]).ok);
  assert.deepEqual(baseball.result(c), { winner: 1, reason: '2번째에 먼저 맞혔고, 마지막 한 번으로도 따라잡지 못했어요.' });
  const v = baseball.view(c, 0);
  assert.equal(v.over, true); assert.equal(v.myTurn, false); assert.equal(v.lastChance, false);
  assert.deepEqual(v.oppSecret, [5, 6, 7, 8], '끝나면 상대 수 공개'); assert.deepEqual(v.final, { winner: 'opp', why: 'first' });
  assert.equal(guess(c, 0, [5, 6, 7, 8]).ok, false, '끝난 뒤엔 못 부름');
});

test(`각자 ${MAX_GUESSES}번 안에 못 맞히면 비김, 먼저 부른 쪽이 ${MAX_GUESSES}번째에 맞히면 나중 쪽도 ${MAX_GUESSES}번째 기회`, () => {
  const wrong = ALL.filter(x => judge([5, 6, 7, 8], x).s < 4 && judge([1, 2, 3, 4], x).s < 4).slice(0, MAX_GUESSES);
  const s = ready([1, 2, 3, 4], [5, 6, 7, 8], 0);
  for (let i = 0; i < MAX_GUESSES; i++) {
    assert.ok(guess(s, 0, wrong[i]).ok); assert.equal(s.over, false);
    assert.ok(guess(s, 1, wrong[i]).ok);
  }
  assert.equal(s.over, true);
  assert.deepEqual(baseball.result(s), { winner: -1, reason: `둘 다 ${MAX_GUESSES}번 안에 못 맞혀서 비겼어요.` });
  const t = ready([1, 2, 3, 4], [5, 6, 7, 8], 0);
  for (let i = 0; i < MAX_GUESSES - 1; i++) { guess(t, 0, wrong[i]); guess(t, 1, wrong[i]); }
  assert.ok(guess(t, 0, [5, 6, 7, 8]).ok);
  assert.equal(t.over, false); assert.equal(t.turn, 1);
  assert.ok(guess(t, 1, wrong[MAX_GUESSES - 1]).ok);
  assert.equal(baseball.result(t).winner, 0);
});

test('이상한 요청은 err(던지지 않음), view는 상태를 못 건드림, 상태는 JSON 그대로', () => {
  const s = baseball.create(Math.random, 0);
  for (const bad of [null, undefined, 'x', 3, [], {}, { type: 7 }, { type: 'nope' }, { type: 'set' }, { type: 'set', digits: '1234' }, { type: 'set', digits: [1, 2, 3] },
    { type: 'set', digits: [1, 2, 2, 3] }, { type: 'set', digits: [1, 2, 3, 99] }, { type: 'set', digits: { 0: 1, 1: 2, 2: 3, 3: 4, length: 4 } }, { type: 'guess', digits: [1, 2, 3, 4] }]) {
    const r = act(s, 0, bad);
    assert.equal(r.ok, false, JSON.stringify(bad)); assert.equal(typeof r.error, 'string');
  }
  assert.equal(act(s, 2, { type: 'set', digits: [1, 2, 3, 4] }).ok, false, '없는 자리');
  assert.deepEqual(s.secrets, [null, null]);
  const p = ready();
  for (const bad of [{ type: 'guess' }, { type: 'guess', digits: [5, 6, 7] }, { type: 'guess', digits: [5, 5, 6, 7] }, { type: 'guess', digits: ['5', 6, 7, 8] }, { type: 'guess', digits: [5, 6, 7, 8.5] }, { type: 'set', digits: [1, 2, 3, 4] }]) {
    assert.equal(act(p, 0, bad).ok, false, JSON.stringify(bad));
  }
  assert.equal(p.guesses[0].length, 0);
  const v = baseball.view(p, 0);
  v.mySecret[0] = 9; v.myGuesses.push({ n: 1 });
  assert.deepEqual(p.secrets[0], [1, 2, 3, 4], 'view를 고쳐도 상태는 그대로');
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p, '상태는 JSON 그대로');
});

/** 화면 데이터만 보고 부를 수(내 기록과 맞는 후보 중 하나, 가끔 아무 수) */
function smartGuess(v, rng) {
  const tried = new Set(v.myGuesses.map(g => g.d.join()));
  const fits = rng() < 0.8 ? ALL.filter(x => !tried.has(x.join()) && v.myGuesses.every(g => { const r = judge(x, g.d); return r.s === g.s && r.b === g.b; })) : [];
  return fits.length ? pick(rng, fits) : pick(rng, ALL.filter(x => !tried.has(x.join())));
}
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'setup') return { type: 'set', digits: pick(rng, ALL) };
  if (v.stage === 'play') return { type: 'guess', digits: smartGuess(v, rng) };
  return null;
}
/** 화면 상태(local)를 무작위로: 지난 단계 입력·이상한 값도 섞는다 */
function randomLocal(v, rng) {
  const x = rng(), key = v.stage === 'setup' ? 'set' : `g${v.myGuesses.length}`;
  const memo = Array.from({ length: 10 }, () => Math.floor(rng() * 3));
  if (x < 0.2) return {};
  if (x < 0.5) return { entry: { k: key, d: pick(rng, ALL).slice(0, Math.floor(rng() * 5)) }, memo };
  if (x < 0.65) return { entry: { k: 'g99', d: [1, 2, 3, 4] } };
  if (x < 0.8) return { entry: { k: key, d: [1, 1, 'x'] }, memo: 'nope' };
  return { entry: 'x', memo: [9, -1, null] };
}

test('숫자 야구: 무작위로 끝까지 30판(Room 흐름, 두 자리 모두 정하기, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  const rng = seeded(4242);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, 'baseball').ok);
  const ends = { hit: 0, first: 0, both: 0, none: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 200, '끝나지 않음');
      if (steps % 7 === 0) { room.restore(room.serialize()); room.join('B', 'tb'); }   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of rng() < 0.5 ? [0, 1] : [1, 0]) {
        if (room.phase !== 'playing') break;
        const v = views[seat].game;
        // 숨김: 끝나기 전엔 상대 수가 view에 없다
        assert.equal(v.oppSecret, null);
        const opp = room.state.secrets[1 - seat];
        if (opp) assert.ok(!JSON.stringify({ ...v, myGuesses: [], oppGuesses: [], mySecret: null }).includes(opp.join()), '상대 수가 새지 않음');
        assert.equal(typeof render(v, C(seat, randomLocal(v, rng))), 'string');
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true;
      }
      assert.ok(moved, `아무도 할 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const res = room.result;
    assert.ok([0, 1, -1].includes(res.winner)); assert.equal(typeof res.reason, 'string');
    ends[room.state.why]++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.myTurn, false);
      assert.deepEqual(v.oppSecret, room.state.secrets[1 - seat], '끝나면 공개');
      const h = render(v, C(seat, { entry: { k: `g${v.myGuesses.length}`, d: [1, 2] }, memo: [1, 2] }));
      assert.ok(!h.includes('data-send') && !h.includes('data-local'), '끝나면 누를 곳 없음');
    }
  }
  assert.equal(ends.hit + ends.first + ends.both + ends.none, 30);
  assert.ok(ends.hit + ends.first > 0 && ends.both > 0, JSON.stringify(ends));
});

test('화면: 비밀 수 정하기(숫자 버튼·칸 4개·정하기), 고른 숫자는 다시 못 누름, 다른 단계 입력은 무시', () => {
  const s = baseball.create(Math.random, 0);
  let h = render(baseball.view(s, 0), C(0));
  assert.ok(h.includes('baseball-board'));
  assert.equal(countOf(h, '"entry"'), 10, '숫자 버튼 10개');
  assert.ok(h.includes('숫자 4개 더 골라요') && !dec(h).includes('"type":"set"'));
  assert.ok(!h.includes('숫자 메모'), '정하기 단계엔 메모 없음');
  h = render(baseball.view(s, 0), C(0, { entry: { k: 'set', d: [0, 3] } }));
  assert.equal(countOf(h, '"entry"'), 8 + 2, '0·3 빼고 8개 + 지우기 2개');
  assert.ok(dec(h).includes('"d":[0,3,1]'), '다음 숫자는 뒤에 붙음');
  assert.ok(dec(h).includes('"d":[0]'), '지우기 = 마지막 하나 빼기');
  h = render(baseball.view(s, 0), C(0, { entry: { k: 'set', d: [0, 3, 9, 1] } }));
  assert.ok(dec(h).includes('"type":"set","digits":[0,3,9,1]'));
  assert.equal(countOf(h, '"entry"'), 2, '다 차면 숫자 버튼은 꺼짐(지우기만)');
  for (const bad of [{ k: 'g0', d: [1, 2, 3, 4] }, { k: 'set', d: [1, 1, 2, 3] }, { k: 'set', d: [1, 2, 3, 4, 5] }, { k: 'set', d: 'abcd' }, 'x', null]) {
    assert.ok(!dec(render(baseball.view(s, 0), C(0, { entry: bad }))).includes('"type":"set"'), `입력 ${JSON.stringify(bad)} 무시`);
  }
  act(s, 0, { type: 'set', digits: [0, 3, 9, 1] });
  h = render(baseball.view(s, 0), C(0, { entry: { k: 'set', d: [1, 2, 3, 4] } }));
  assert.ok(!h.includes('data-send') && !h.includes('data-local'), '정한 뒤엔 기다림');
  assert.ok(h.includes('상대가 비밀 수를 정하는 중') && h.includes('0 3 9 1'));
  const h1 = render(baseball.view(s, 1), C(1));
  assert.ok(h1.includes('정했어요') && countOf(h1, '"entry"') > 0, '상대는 아직 고를 수 있음');
});

test('화면: 부르기(내 차례만 보냄, 같은 수는 막음), 메모 돌리기, 기록·마지막 수 표시, 이름은 esc', () => {
  const s = ready([1, 2, 3, 4], [5, 6, 7, 8], 0);
  let h = render(baseball.view(s, 0), C(0, { entry: { k: 'g0', d: [5, 7, 6, 0] } }));
  assert.ok(dec(h).includes('"type":"guess","digits":[5,7,6,0]'));
  assert.ok(h.includes('숫자 메모'));
  assert.equal(countOf(h, '"memo"'), 10, '메모 버튼 10개');
  assert.ok(dec(h).includes('"memo":[1,0,0,0,0,0,0,0,0,0]'), '0을 누르면 0만 없음으로');
  guess(s, 0, [5, 7, 6, 0]);
  h = render(baseball.view(s, 0), C(0, { entry: { k: 'g0', d: [5, 7, 6, 0] } }));
  assert.ok(!dec(h).includes('"type":"guess"'), '보낸 입력은 지난 단계라 무시');
  h = render(baseball.view(s, 0), C(0, { entry: { k: 'g1', d: [1, 2, 3, 9] } }));
  assert.ok(h.includes('상대 차례예요') && !dec(h).includes('"type":"guess"'), '상대 차례엔 미리 입력만');
  assert.ok(h.includes('baseball-last') && h.includes('1S') && h.includes('2B'));
  assert.ok(h.includes('5 7 6 0') && h.includes('1스트라이크 2볼'));
  guess(s, 1, [9, 8, 0, 7]);
  h = render(baseball.view(s, 0), C(0, { entry: { k: 'g1', d: [5, 7, 6, 0] } }));
  assert.ok(h.includes('이미 부른 수예요') && !dec(h).includes('"type":"guess"'));
  assert.ok(h.includes('아웃'), '0S 0B = 아웃');
  // 메모 표시: 없음 = m1, 있음 = m2(숫자 버튼에도)
  h = render(baseball.view(s, 0), C(0, { memo: [1, 2, 0, 0, 0, 0, 0, 0, 0, 0] }));
  assert.ok(h.includes('baseball-key baseball-m1') && h.includes('baseball-key baseball-m2'));
  assert.ok(dec(h).includes('"memo":[2,2,0'), '없음 → 있음');
  assert.ok(dec(h).includes('"memo":[1,0,0'), '있음 → 모름');
  const n = baseball.create(Math.random, 0);
  assert.ok(!render(baseball.view(n, 0), { ...C(0), meName: '<b>x' }).includes('<b>x'), '이름은 esc');
  assert.equal(typeof render(baseball.view(n, 0), { me: 0, meName: 'a', oppName: 'b' }), 'string', 'local 없어도');
});
