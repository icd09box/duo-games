// 수식 신호등: 계산(곱셈 먼저)·워들 색·수식 정하기·맞히기 검증·승패(마지막 기회)·숨김 정보, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { evalExpr, colorize, normExpr, allExprs, countWithValue } from '../js/games/signal.js';
import render from '../js/ui/board/signal.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const X = str => str.split(' ');   // '3 + 4 × 2' → ['3','+','4','×','2']
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sends = html => [...html.matchAll(/data-send='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const locals = html => [...html.matchAll(/data-local='([^']*)'/g)].map(m => JSON.parse(unesc(m[1])));
const g = 'green', y = 'yellow', x = 'gray';

/** 둘 다 수식을 정한 상태 */
function started(first, a, b) {
  const s = G.create(seeded(1), first);
  ok(s, 0, { type: 'set', expr: X(a) }); ok(s, 1, { type: 'set', expr: X(b) });
  return s;
}

test('수식 신호등: 곱셈 먼저 계산, 모양 검사', () => {
  assert.equal(evalExpr(X('3 + 4 × 2')), 11);
  assert.equal(evalExpr(X('3 × 4 + 2')), 14);
  assert.equal(evalExpr(X('2 − 3 × 4')), -10);
  assert.equal(evalExpr(X('9 × 9 × 9')), 729);
  assert.equal(evalExpr(X('1 − 9 − 9')), -17);
  assert.equal(evalExpr(X('8 − 2 + 5')), 11);
  assert.equal(evalExpr(X('6 × 2 − 3')), 9);
  assert.deepEqual(normExpr(['3', '-', 4, '*', '2']), X('3 − 4 × 2'), '- * 와 숫자도 표준 글자로');
  for (const bad of [null, 'abc', [], X('3 + 4'), X('3 + 4 × 2 + 1'), X('+ 3 4 × 2'), ['0', '+', '1', '+', '2'], ['10', '+', '1', '+', '2'], ['3', '/', '4', '+', '2'],
    ['3', '+', '4', '+', null], ['3', '+', '4', '+', 2.5], ['3', 'constructor', '4', '+', '2'], ['3', '+', '4', '+', '__proto__'], ['3', '+', '4', '+', '2 ']]) {
    assert.equal(normExpr(bad), null, JSON.stringify(bad));
  }
  assert.equal(allExprs().length, 6561);
  assert.equal(countWithValue(729), 1);
  assert.equal(countWithValue(99999), 0);
  assert.equal(allExprs().filter(e => evalExpr(e) === 11).length, countWithValue(11));
});

test('수식 신호등: 워들 방식 색(같은 글자는 개수까지)', () => {
  assert.deepEqual(colorize(X('3 + 4 × 2'), X('3 + 4 × 2')), [g, g, g, g, g]);
  assert.deepEqual(colorize(X('2 × 4 + 3'), X('3 + 4 × 2')), [y, y, g, y, y]);
  // 비밀에 1이 하나뿐이면 1 두 개 중 하나만 노랑
  assert.deepEqual(colorize(X('1 + 1 + 9'), X('5 × 2 − 1')), [y, x, x, x, x]);
  // 초록이 먼저 개수를 가져간다: 비밀의 7 두 개가 다 초록이면 남은 7은 회색
  assert.deepEqual(colorize(X('7 + 7 × 7'), X('2 + 7 − 7')), [x, g, g, x, g]);
  assert.deepEqual(colorize(X('1 + 1 + 1'), X('2 + 1 × 3')), [x, g, g, x, x]);
  assert.deepEqual(colorize(X('5 + 5 × 2'), X('9 × 5 − 5')), [y, x, g, y, x]);
  assert.deepEqual(colorize(X('1 + 2 + 1'), X('3 × 1 + 1')), [y, x, x, g, g]);
});

test('수식 신호등: 수식 정하기는 둘 다 따로, 정하기 전엔 맞히기 불가', () => {
  const s = G.create(seeded(2), 1);
  let v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.stage, 'set'); assert.equal(v0.myTurn, true); assert.equal(v1.myTurn, true, '정하기는 둘 다 할 일');
  no(s, 1, { type: 'guess', expr: X('1 + 1 + 1') }, '아직 정하기 단계');
  for (const bad of [null, 'x', {}, { type: 'zzz' }, { type: 'set' }, { type: 'set', expr: X('1 + 1') }, { type: 'set', expr: '1+1+1' }]) no(s, 0, bad);
  ok(s, 0, { type: 'set', expr: X('3 + 4 × 2') });
  no(s, 0, { type: 'set', expr: X('1 + 1 + 1') }, '이미 정함');
  v0 = G.view(s, 0); v1 = G.view(s, 1);
  assert.equal(v0.myTurn, false); assert.deepEqual(v0.mySecret, X('3 + 4 × 2')); assert.equal(v0.myValue, 11);
  assert.equal(v1.oppReady, true); assert.equal(v1.target, null, '시작 전엔 목표 값도 안 보임');
  assert.ok(!JSON.stringify(v1).includes('×') && !JSON.stringify(v1).includes('11'), '상대 화면에 내 수식·값이 없음');
  ok(s, 1, { type: 'set', expr: ['9', '-', '8', '+', '1'] });   // '-'도 받아서 '−'로 저장
  assert.deepEqual(s.secrets[1], X('9 − 8 + 1'));
  v0 = G.view(s, 0); v1 = G.view(s, 1);
  assert.equal(v0.stage, 'guess'); assert.equal(v0.target, 2); assert.equal(v1.target, 11);
  assert.equal(v1.myTurn, true, 'first(1)부터'); assert.equal(v0.myTurn, false);
  no(s, 1, { type: 'set', expr: X('1 + 1 + 1') }, '이미 시작');
  assert.equal(v0.oppSecret, null); assert.ok(!JSON.stringify(v0).includes('"8"'), '상대 수식은 숨김');
});

test('수식 신호등: 맞히기는 차례·모양·목표 값을 검사하고, 상대 기록은 색만', () => {
  const s = started(0, '3 + 4 × 2', '9 − 8 + 1');   // 자리 0의 목표 2, 자리 1의 목표 11
  no(s, 1, { type: 'guess', expr: X('2 + 3 × 3') }, '상대 차례');
  no(s, 0, { type: 'guess', expr: X('1 + 1 + 1') }, '값이 3이라 목표 2와 다름');
  no(s, 0, { type: 'guess', expr: X('1 + 1') });
  no(s, 0, { type: 'guess', expr: 'zz' });
  no(s, 0, { type: 'set', expr: X('1 + 1 + 1') });
  assert.equal(s.turn, 0, '거절되면 차례 안 넘어감'); assert.equal(s.guesses[0].length, 0);
  ok(s, 0, { type: 'guess', expr: X('1 + 2 − 1') });
  assert.deepEqual(s.guesses[0][0].colors, [x, y, x, y, g]);
  assert.equal(s.turn, 1);
  no(s, 0, { type: 'guess', expr: X('1 + 2 − 1') }, '두 번 연속 못 함');
  const v1 = G.view(s, 1), v0 = G.view(s, 0);
  assert.deepEqual(v1.oppGuesses, [{ colors: [x, y, x, y, g] }], '상대 기록은 색만');
  assert.deepEqual(v0.myGuesses, [{ expr: X('1 + 2 − 1'), colors: [x, y, x, y, g] }]);
  assert.equal(JSON.stringify(v1).includes('"2","−"'), false);
  assert.equal(v1.myTurn, true); assert.equal(v1.lastChance, false);
  assert.equal(G.result(s), null);
});

test('수식 신호등: 먼저 하는 쪽이 맞히면 상대에게 마지막 기회 — 못 맞히면 먼저 한 쪽 승', () => {
  const s = started(0, '3 + 4 × 2', '9 − 8 + 1');
  ok(s, 0, { type: 'guess', expr: X('9 − 8 + 1') });
  assert.equal(G.result(s), null, '아직 안 끝남');
  const v1 = G.view(s, 1), v0 = G.view(s, 0);
  assert.equal(v1.lastChance, true); assert.equal(v1.myTurn, true); assert.equal(v1.oppSolved, true);
  assert.equal(v0.lastChance, true); assert.equal(v0.mySolved, true); assert.equal(v0.myTurn, false);
  ok(s, 1, { type: 'guess', expr: X('2 + 3 × 3') });
  assert.deepEqual(G.result(s), { winner: 0, reason: '1번째에 먼저 맞혔어요.' });
  no(s, 0, { type: 'guess', expr: X('9 − 8 + 1') }, '끝난 게임');
  const end = G.view(s, 1);
  assert.equal(end.over, true); assert.equal(end.stage, 'over'); assert.equal(end.myTurn, false);
  assert.deepEqual(end.oppSecret, X('3 + 4 × 2'), '끝나면 수식 공개');
  assert.deepEqual(G.view(s, 0).oppSecret, X('9 − 8 + 1'));
});

test('수식 신호등: 같은 라운드에 둘 다 맞히면 무승부, 나중 하는 쪽이 먼저 맞히면 바로 승', () => {
  const s = started(1, '3 + 4 × 2', '9 − 8 + 1');   // 자리 1이 먼저. 자리 1의 목표 11
  ok(s, 1, { type: 'guess', expr: X('2 + 3 × 3') });
  ok(s, 0, { type: 'guess', expr: X('1 + 2 − 1') });
  ok(s, 1, { type: 'guess', expr: X('3 + 4 × 2') });
  ok(s, 0, { type: 'guess', expr: X('9 − 8 + 1') });
  assert.deepEqual(G.result(s), { winner: -1, reason: '둘 다 2번째에 맞혀서 비겼어요.' });

  const t = started(1, '3 + 4 × 2', '9 − 8 + 1');
  ok(t, 1, { type: 'guess', expr: X('2 + 3 × 3') });
  ok(t, 0, { type: 'guess', expr: X('9 − 8 + 1') });
  assert.deepEqual(G.result(t), { winner: 0, reason: '1번째에 먼저 맞혔어요.' });
});

test('수식 신호등: 각자 8번까지, 둘 다 못 맞히면 무승부(상태 JSON 저장·복원 포함)', () => {
  let s = started(0, '3 + 4 × 2', '9 − 8 + 1');
  for (let i = 0; i < 8; i++) {
    ok(s, 0, { type: 'guess', expr: X('1 + 2 − 1') });
    s = JSON.parse(JSON.stringify(s));
    if (i < 7) assert.equal(G.result(s), null);
    ok(s, 1, { type: 'guess', expr: X('2 + 3 × 3') });
  }
  assert.deepEqual(G.result(s), { winner: -1, reason: '둘 다 8번 안에 못 맞혔어요.' });
  assert.equal(G.view(s, 0).myGuesses.length, 8);
});

/** 화면 데이터만 보고 둘 수 있는 무작위 행동: 목표 값이 나오는 수식 중에서, 가끔은 지금까지 색과 맞는 것만 */
const BY_VALUE = new Map();
for (const e of allExprs()) { const k = evalExpr(e); if (!BY_VALUE.has(k)) BY_VALUE.set(k, []); BY_VALUE.get(k).push(e); }
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'set') {
    const e = pick(rng, allExprs()).slice();
    if (rng() < 0.2) e[1] = e[1] === '−' ? '-' : e[1] === '×' ? '*' : e[1];   // 다른 글자도 받아 주는지
    return { type: 'set', expr: e };
  }
  let cands = BY_VALUE.get(v.target);
  if (rng() < 0.6) {
    const fit = cands.filter(e => v.myGuesses.every(h => colorize(h.expr, e).every((col, i) => col === h.colors[i])));
    if (fit.length) cands = fit;
  }
  return { type: 'guess', expr: pick(rng, cands) };
}
function randomLocal(v, rng) {
  const r = rng(), ik = `${v.stage}:${v.myGuesses.length}`;
  const chars = ['1', '5', '9', '+', '−', '×', 'z', 7, null];
  if (r < 0.4) return { input: Array.from({ length: Math.floor(rng() * 7) }, () => pick(rng, chars)), ik };
  if (r < 0.6 && v.stage === 'guess' && BY_VALUE.get(v.target)) return { input: pick(rng, BY_VALUE.get(v.target)), ik };
  if (r < 0.7) return { input: ['1', '+', '1', '+', '1'], ik: 'old' };
  if (r < 0.8) return { input: 'abc', ik };
  return {};
}

test('수식 신호등: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(91);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { 0: 0, 1: 0, '-1': 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 100, '끝나지 않음');
      if (steps % 7 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
      let moved = false;
      for (const seat of [0, 1]) {
        const v = views[seat].game;
        assert.equal(typeof render(v, ctx(seat, randomLocal(v, rng))), 'string');
        const a = randomAction(v, rng);
        if (!a) continue;
        const r = room.act(seat, a);
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(a)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const w = room.result.winner;
    assert.ok([0, 1, -1].includes(w)); assert.equal(typeof room.result.reason, 'string');
    ends[w]++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.ok(Array.isArray(v.oppSecret));
      assert.ok(v.myGuesses.length <= 8 && v.oppGuesses.length <= 8);
      assert.match(render(v, ctx(seat)), /signal-grid/);
    }
  }
  assert.ok(ends[0] + ends[1] > 0, '가끔은 맞혀서 이겨야');
});

test('수식 신호등 화면: 정하기(키패드·확인), 맞히기(목표 값 검사·키 색), 마지막 기회, 끝', () => {
  const s = G.create(seeded(3), 0);
  let v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.equal(sends(html).length, 0, '빈 입력이면 보낼 버튼 없음');
  let ls = locals(html);
  assert.equal(ls.length, 9, '처음엔 숫자 키 9개만 누를 수 있음');
  assert.deepEqual(ls[2], { input: ['3'], ik: 'set:0' });
  html = render(v, ctx(0, { input: ['3'], ik: 'set:0' }));
  ls = locals(html);
  assert.deepEqual(ls.slice(0, 3).map(l => l.input[1]), ['+', '−', '×'], '숫자 다음엔 기호 키만');
  assert.ok(ls.some(l => l.input.length === 0), '지우기');
  html = render(v, ctx(0, { input: X('3 + 4 × 2'), ik: 'set:0' }));
  assert.deepEqual(sends(html), [{ type: 'set', expr: X('3 + 4 × 2') }]);
  assert.match(html, /= <b>11<\/b>/);
  assert.equal(sends(render(v, ctx(0, { input: X('3 + 4 × 2'), ik: 'guess:0' }))).length, 0, '단계가 다른 입력은 무시');
  assert.equal(sends(render(v, ctx(0, { input: ['3', '3', '+', '4', '4'], ik: 'set:0' }))).length, 0, '모양이 틀린 입력은 앞부분만');
  ok(s, 0, sends(html)[0]);
  html = render(G.view(s, 0), ctx(0, { input: X('1 + 1 + 1'), ik: 'set:0' }));
  assert.equal(sends(html).length, 0); assert.match(html, /상대가 수식을 정하는 중/);
  assert.match(render(G.view(s, 1), ctx(1)), /정했어요/);
  ok(s, 1, { type: 'set', expr: X('9 − 8 + 1') });

  // 맞히기: 목표와 다른 값이면 확인 버튼이 안 눌림
  v = G.view(s, 0);
  html = render(v, ctx(0, { input: X('1 + 1 + 1'), ik: 'guess:0' }));
  assert.match(html, /signal-target">2</); assert.equal(sends(html).length, 0); assert.match(html, /목표와 달라요/);
  html = render(v, ctx(0, { input: X('1 + 2 − 1'), ik: 'guess:0' }));
  assert.deepEqual(sends(html), [{ type: 'guess', expr: X('1 + 2 − 1') }]);
  ok(s, 0, sends(html)[0]);
  html = render(G.view(s, 0), ctx(0, { input: X('1 + 2 − 1'), ik: 'guess:0' }));
  assert.equal(sends(html).length, 0, '이미 낸 입력은 다음 차례에 안 남음');
  assert.match(html, /signal-t signal-yellow/); assert.match(html, /signal-key signal-green/, '키패드에도 색');
  // 상대 화면: 내 맞히기는 색만
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /상대 기록/); assert.match(html, /signal-row signal-small/);
  assert.doesNotMatch(html.slice(html.indexOf('class="signal-opp"')), />[1-9+−×]</, '상대 기록 줄엔 글자 없음');
  ok(s, 1, { type: 'guess', expr: X('2 + 3 × 3') });
  ok(s, 0, { type: 'guess', expr: X('9 − 8 + 1') });
  assert.match(render(G.view(s, 1), ctx(1)), /이번이 마지막 기회/);
  assert.match(render(G.view(s, 0), ctx(0)), /상대의 마지막 기회/);
  ok(s, 1, { type: 'guess', expr: X('3 + 4 × 2') });
  html = render(G.view(s, 1), ctx(1, { input: ['1'], ik: 'guess:2' }));
  assert.match(html, /상대 수식/); assert.match(html, /9 − 8 \+ 1 = 2/); assert.equal(sends(html).length, 0);
  assert.equal(locals(html).length, 0, '끝나면 키패드 없음');
});
