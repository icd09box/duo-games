// 거꾸로 대답: 번호 정하기·질문·대답(거짓말 강제·참말 2번)·맞히기, 숨김 정보, 건너뛰기·무승부, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { truthOf, asCode, questionText } from '../js/games/liar.js';
import render from '../js/ui/board/liar.js';
import { shuffle, range } from '../js/games/util.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const unq = x => x.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** HTML에서 data-send / data-send-local / data-local 값을 꺼낸다 */
const attrs = (html, name) => [...html.matchAll(new RegExp(`${name}='([^']*)'`, 'g'))].map(m => JSON.parse(unq(m[1])));
const sends = html => attrs(html, 'data-send');
const sendLocals = html => attrs(html, 'data-send-local');
/** app.js처럼 "$키"를 local 값으로 채운다 */
const fill = (a, local) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('$') ? local[v.slice(1)] : v]));

/** 둘 다 번호를 정한 상태 */
function started(first = 0, c0 = [1, 2, 3, 4], c1 = [5, 6, 7, 8]) {
  const s = G.create(seeded(1), first);
  ok(s, 0, { type: 'set', code: c0 }); ok(s, 1, { type: 'set', code: c1 });
  return s;
}

test('거꾸로 대답: 번호는 서로 다른 숫자 4개, 한 번만, 둘 다 정해야 시작', () => {
  const s = G.create(seeded(1), 1);
  let v = G.view(s, 0);
  assert.equal(v.stage, 'set'); assert.equal(v.myTurn, true); assert.equal(G.view(s, 1).myTurn, true, '정하기는 둘 다 할 일');
  for (const code of [undefined, 'abcd', [1, 2, 3], [1, 2, 3, 4, 5], [1, 1, 2, 3], [1, 2, 3, 10], [1, 2, 3, -1], [1, 2, 3, 2.5], [1, 2, 3, '4'], [1, 2, 3, null]]) {
    no(s, 0, { type: 'set', code });
  }
  for (const bad of [null, 'x', {}, { type: 'zzz' }, []]) no(s, 0, bad);
  no(s, 1, { type: 'ask', q: 'has', x: 1 }, '아직 정하는 중');
  no(s, 1, { type: 'guess', code: [1, 2, 3, 4] }, '아직 정하는 중');
  ok(s, 0, { type: 'set', code: [0, 9, 4, 7] });
  no(s, 0, { type: 'set', code: [1, 2, 3, 4] }, '이미 정함');
  v = G.view(s, 0);
  assert.deepEqual(v.myCode, [0, 9, 4, 7]); assert.equal(v.myTurn, false); assert.equal(v.oppSet, false);
  const v1 = G.view(s, 1);
  assert.equal(v1.myCode, null); assert.equal(v1.oppSet, true); assert.equal(v1.oppCode, null);
  assert.ok(!JSON.stringify(v1).includes('[0,9,4,7]'), '상대 번호가 화면 데이터에 없음');
  ok(s, 1, { type: 'set', code: [3, 1, 4, 5] });
  assert.equal(G.view(s, 0).stage, 'ask');
  assert.equal(G.view(s, 1).myTurn, true, 'first(1)부터'); assert.equal(G.view(s, 0).myTurn, false);
  assert.equal(G.result(s), null);
});

test('거꾸로 대답: 참 대답 계산(has·gt·eq)과 질문 문장', () => {
  const c = [3, 0, 9, 5];
  assert.equal(truthOf(c, { q: 'has', x: 9 }), true); assert.equal(truthOf(c, { q: 'has', x: 1 }), false);
  assert.equal(truthOf(c, { q: 'gt', i: 0, x: 2 }), true); assert.equal(truthOf(c, { q: 'gt', i: 0, x: 3 }), false);
  assert.equal(truthOf(c, { q: 'gt', i: 2, x: 8 }), true); assert.equal(truthOf(c, { q: 'gt', i: 1, x: 0 }), false);
  assert.equal(truthOf(c, { q: 'eq', i: 3, x: 5 }), true); assert.equal(truthOf(c, { q: 'eq', i: 3, x: 3 }), false);
  assert.equal(questionText({ q: 'has', x: 2 }), '숫자 2가 들어 있나요?');
  assert.equal(questionText({ q: 'has', x: 3 }), '숫자 3이 들어 있나요?');
  assert.equal(questionText({ q: 'gt', i: 1, x: 5 }), '2번째 자리가 5보다 큰가요?');
  assert.equal(questionText({ q: 'eq', i: 3, x: 0 }), '4번째 자리가 0인가요?');
  assert.deepEqual(asCode([9, 8, 7, 6]), [9, 8, 7, 6]); assert.equal(asCode([9, 8, 7, 7]), null);
});

test('거꾸로 대답: 질문은 차례인 사람만, 대답은 상대만. 거짓말이 기본, 참말은 2번까지', () => {
  const s = started(0, [1, 2, 3, 4], [5, 6, 7, 8]);
  no(s, 1, { type: 'ask', q: 'has', x: 5 }, '상대 차례');
  for (const a of [{ q: 'has' }, { q: 'has', x: 10 }, { q: 'gt', x: 3 }, { q: 'gt', i: 4, x: 3 }, { q: 'eq', i: -1, x: 3 }, { q: 'zz', i: 0, x: 3 }, { q: 'eq', i: '0', x: 3 }, { q: 'eq', i: 0, x: 3.5 }]) {
    no(s, 0, { type: 'ask', ...a });
  }
  no(s, 1, { type: 'answer', yes: true }, '아직 질문 없음');
  ok(s, 0, { type: 'ask', q: 'has', x: 5 });   // 참 대답: 예
  // 대답 기다리는 중
  let v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.equal(v0.stage, 'answer'); assert.equal(v0.myTurn, false); assert.equal(v1.myTurn, true);
  assert.equal(v0.pending.truth, null, '묻는 사람은 참 대답을 모름');
  assert.equal(v1.pending.truth, true, '대답하는 사람은 어느 쪽이 참말인지 봄');
  assert.equal(v0.myAsks, 11); assert.equal(v1.oppAsks, 11);
  no(s, 0, { type: 'answer', yes: false }, '묻는 사람이 대답 못 함');
  no(s, 0, { type: 'ask', q: 'has', x: 6 }, '대답 기다리는 중');
  no(s, 1, { type: 'answer', yes: 'no' });
  no(s, 1, { type: 'answer' });
  ok(s, 1, { type: 'answer', yes: false });     // 거짓말
  assert.equal(s.truths[1], 2, '거짓말은 기회를 안 씀');
  v0 = G.view(s, 0); v1 = G.view(s, 1);
  assert.equal(v0.stage, 'ask'); assert.equal(v1.myTurn, true, '대답한 사람이 다음 차례');
  assert.deepEqual(v0.mine, [{ n: 1, kind: 'ask', q: 'has', i: null, x: 5, yes: false, honest: null }], '묻는 사람에겐 참말 여부 비공개');
  assert.deepEqual(v1.theirs[0].honest, false, '대답한 사람은 자기 대답이 참말이었는지 봄');
  assert.ok(!('truths' in v0) && !JSON.stringify(v0).includes('oppTruths'), '상대 참말 기회는 비공개');
  // 1이 묻고 0이 참말 두 번
  ok(s, 1, { type: 'ask', q: 'eq', i: 0, x: 1 });   // 참: 예
  ok(s, 0, { type: 'answer', yes: true });          // 참말 1
  assert.equal(G.view(s, 0).myTruths, 1);
  ok(s, 0, { type: 'ask', q: 'gt', i: 3, x: 7 });   // 1의 번호 8 > 7 참: 예
  ok(s, 1, { type: 'answer', yes: false });
  ok(s, 1, { type: 'ask', q: 'gt', i: 1, x: 5 });   // 0의 번호 2 > 5 거짓: 아니오
  ok(s, 0, { type: 'answer', yes: false });         // 참말 2
  assert.equal(G.view(s, 0).myTruths, 0);
  ok(s, 0, { type: 'ask', q: 'has', x: 0 });
  ok(s, 1, { type: 'answer', yes: true });
  ok(s, 1, { type: 'ask', q: 'has', x: 9 });        // 참: 아니오
  no(s, 0, { type: 'answer', yes: false }, '참말 기회를 다 쓰면 참말 금지');
  assert.match(G.act(s, 0, { type: 'answer', yes: false }).error, /참말 기회/);
  ok(s, 0, { type: 'answer', yes: true });
  assert.deepEqual(G.view(s, 0).theirs.map(e => e.honest), [true, true, false]);
  assert.equal(G.result(s), null);
});

test('거꾸로 대답: 맞히면 바로 승리, 틀리면 기회가 줄고 차례가 넘어감, 끝나면 전부 공개', () => {
  const s = started(0, [1, 2, 3, 4], [5, 6, 7, 8]);
  for (const code of [[5, 6, 7], [5, 5, 6, 7], 'x', null]) no(s, 0, { type: 'guess', code });
  ok(s, 0, { type: 'ask', q: 'has', x: 1 });
  ok(s, 1, { type: 'answer', yes: true });   // 1의 번호엔 1이 없으니 거짓말
  ok(s, 1, { type: 'guess', code: [4, 3, 2, 1] });
  assert.equal(G.view(s, 1).myGuesses, 2); assert.equal(G.view(s, 0).oppGuesses, 2);
  assert.equal(G.view(s, 0).myTurn, true, '틀리면 차례가 넘어감');
  assert.deepEqual(G.view(s, 0).theirs[0], { n: 2, kind: 'guess', code: [4, 3, 2, 1], hit: false });
  assert.equal(G.result(s), null);
  ok(s, 0, { type: 'guess', code: [5, 6, 7, 8] });
  assert.deepEqual(G.result(s), { winner: 0, reason: '번호를 맞혀서 끝났어요.' });
  no(s, 1, { type: 'ask', q: 'has', x: 1 }, '끝난 게임');
  const v1 = G.view(s, 1);
  assert.equal(v1.over, true); assert.equal(v1.stage, 'over'); assert.equal(v1.myTurn, false);
  assert.deepEqual(v1.oppCode, [1, 2, 3, 4]);
  assert.equal(G.view(s, 0).mine[0].honest, false, '끝나면 받은 대답의 참말 여부 공개');
});

test('거꾸로 대답: 맞히기를 다 쓰면 질문만, 질문을 다 쓰면 맞히기만, 할 게 없으면 건너뛰고 둘 다 없으면 무승부', () => {
  const s = started(0);
  s.guesses[0] = 1;
  ok(s, 0, { type: 'guess', code: [0, 1, 2, 3] });
  ok(s, 1, { type: 'ask', q: 'has', x: 0 }); ok(s, 0, { type: 'answer', yes: true });
  no(s, 0, { type: 'guess', code: [0, 1, 2, 9] }, '맞히기 기회 없음');
  assert.match(render(G.view(s, 0), ctx(0, { kind: 'guess' })), /질문만 할 수 있어요/);
  s.asks[0] = 0;
  no(s, 0, { type: 'ask', q: 'has', x: 1 }, '질문도 다 씀');
  // 0은 아무것도 못 하는데 차례 → 화면이 둘 수 없는 상태가 되지 않도록 1에게 넘어가야 함
  s.turn = 1;
  ok(s, 1, { type: 'ask', q: 'has', x: 2 }); ok(s, 0, { type: 'answer', yes: false });
  assert.equal(G.view(s, 1).myTurn, true, '0이 할 게 없으니 다시 1');
  s.asks[1] = 0; s.guesses[1] = 1;
  ok(s, 1, { type: 'guess', code: [9, 8, 7, 6] });
  assert.deepEqual(G.result(s), { winner: -1, reason: '둘 다 질문과 맞히기를 다 썼어요.' });

  // 질문은 다 썼고 맞히기만 남음
  const t = started(1);
  t.asks[1] = 0;
  no(t, 1, { type: 'ask', q: 'has', x: 1 });
  const html = render(G.view(t, 1), ctx(1, { kind: 'has', dig: 3 }));
  assert.equal(sendLocals(html).length, 0, '질문 버튼 없음'); assert.match(html, /맞히기만 할 수 있어요/);
  ok(t, 1, { type: 'guess', code: [9, 8, 7, 6] });
  assert.equal(G.view(t, 0).myTurn, true);
});

test('거꾸로 대답: 상태를 JSON으로 저장·복원해도 이어서 할 수 있음', () => {
  let s = G.create(seeded(3), 0);
  ok(s, 1, { type: 'set', code: [2, 4, 6, 8] });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'set', code: [1, 3, 5, 7] });
  ok(s, 0, { type: 'ask', q: 'eq', i: 1, x: 4 });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'answer', yes: true });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'guess', code: [1, 3, 5, 7] });
  assert.equal(G.result(s).winner, 1);
});

// ---------- 무작위로 끝까지 ----------
const ALL = [];
for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) for (let c = 0; c < 10; c++) for (let d = 0; d < 10; d++) {
  if (new Set([a, b, c, d]).size === 4) ALL.push([a, b, c, d]);
}
/** 화면 데이터(내 질문 기록)와 맞는 후보: 참말이 truthMax번 이하인 번호, 이미 틀린 번호 제외 */
function candidates(v) {
  const asked = v.mine.filter(e => e.kind === 'ask' && e.yes != null);
  const wrong = new Set(v.mine.filter(e => e.kind === 'guess').map(e => e.code.join('')));
  return ALL.filter(code => !wrong.has(code.join('')) && asked.filter(e => truthOf(code, e) === e.yes).length <= v.truthMax);
}
/** 화면 데이터만 보고 할 수 있는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'set') return { type: 'set', code: shuffle(range(0, 9), rng).slice(0, 4) };
  if (v.stage === 'answer') {
    const honest = v.myTruths > 0 && rng() < 0.3;
    return { type: 'answer', yes: honest ? v.pending.truth : !v.pending.truth };
  }
  if (v.myGuesses > 0) {
    const cs = candidates(v);
    if (v.myAsks === 0 || (cs.length <= 8 && rng() < 0.8) || rng() < 0.05) return { type: 'guess', code: pick(rng, cs.length ? cs : ALL) };
  }
  const q = pick(rng, ['has', 'has', 'gt', 'eq']), x = Math.floor(rng() * 10);
  return q === 'has' ? { type: 'ask', q, x } : { type: 'ask', q, i: Math.floor(rng() * 4), x };
}
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.15) return { draft: shuffle(range(0, 9), rng).slice(0, Math.floor(rng() * 5)) };
  if (x < 0.25) return { draft: [1, 1], g: 'zz', kind: 'nope', pos: 9, dig: -3 };
  if (x < 0.55) return { kind: pick(rng, ['has', 'gt', 'eq', 'guess']), pos: Math.floor(rng() * 4), dig: Math.floor(rng() * 10), g: shuffle(range(0, 9), rng).slice(0, 4) };
  if (x < 0.65) return { kind: 'guess', g: [1, 2, 3, 4, 5] };
  return {};
}

test('거꾸로 대답: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(91);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { win: 0, draw: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 500, '끝나지 않음');
      if (steps % 17 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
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
      assert.ok(moved, `아무도 할 수 없는 상태 ${JSON.stringify(views[0].game).slice(0, 300)}`);
    }
    assert.equal(room.phase, 'over');
    const w = room.result.winner;
    assert.ok([0, 1, -1].includes(w)); assert.equal(typeof room.result.reason, 'string');
    ends[w === -1 ? 'draw' : 'win']++;
    for (const seat of [0, 1]) {
      const v = views[seat].game;
      assert.equal(v.over, true); assert.equal(v.oppCode.length, 4);
      assert.ok(v.mine.every(e => e.kind === 'guess' || typeof e.honest === 'boolean'), '끝나면 참말 여부 공개');
      assert.match(render(v, ctx(seat)), /liar-codes/);
    }
  }
  assert.equal(ends.win + ends.draw, 30);
  assert.ok(ends.win > 0, '후보를 좁혀 맞히니 가끔은 이겨야');
});

// ---------- 화면 ----------
test('거꾸로 대답 화면: 번호 정하기(숫자판·정하기 버튼), 기다리기', () => {
  const s = G.create(seeded(5), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.match(html, /비밀 번호 4자리/);
  assert.equal(attrs(html, 'data-local').filter(o => Array.isArray(o.draft) && o.draft.length === 1).length, 10, '숫자 10개 다 누를 수 있음');
  assert.equal(sendLocals(html).length, 0, '4개 고르기 전엔 정하기 버튼 없음');
  html = render(G.view(s, 0), ctx(0, { draft: [7, 0, 3] }));
  const next = attrs(html, 'data-local').filter(o => Array.isArray(o.draft) && o.draft.length === 4);
  assert.equal(next.length, 7, '이미 고른 3개는 막힘');
  html = render(G.view(s, 0), ctx(0, { draft: [7, 0, 3, 9] }));
  const [a] = sendLocals(html);
  assert.deepEqual(a, { type: 'set', code: '$draft' });
  ok(s, 0, fill(a, { draft: [7, 0, 3, 9] }));
  assert.match(render(G.view(s, 0), ctx(0)), /상대가 번호를 정하는 중/);
  assert.match(render(G.view(s, 1), ctx(1, { draft: [1, 1, 2] })), /상대는 번호를 정했어요/, '잘못된 local은 무시');
});

test('거꾸로 대답 화면: 질문 만들기(종류 → 자리 → 숫자 → 묻기), 맞히기, 대답하기(참말 버튼 막힘), 끝', () => {
  const s = started(0, [1, 2, 3, 4], [5, 6, 7, 8]);
  let v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.match(html, /질문 종류나 맞히기를 고르세요/);
  assert.deepEqual(attrs(html, 'data-local').map(o => o.kind), ['has', 'gt', 'eq', 'guess']);
  assert.equal(render(G.view(s, 1), ctx(1, { kind: 'has', dig: 3 })).includes('data-send'), false, '내 차례 아니면 버튼 없음');
  // 자리가 필요한 질문: 자리 없으면 묻기 버튼 없음
  html = render(v, ctx(0, { kind: 'gt', dig: 4 }));
  assert.equal(sendLocals(html).length, 0); assert.match(html, /자리와 숫자를 고르세요/);
  html = render(v, ctx(0, { kind: 'gt', pos: 2, dig: 4 }));
  assert.match(html, /3번째 자리가 4보다 큰가요\?/);
  let [a] = sendLocals(html);
  assert.deepEqual(a, { type: 'ask', q: 'gt', i: 2, x: '$dig' });
  html = render(v, ctx(0, { kind: 'has', pos: 2, dig: 6 }));
  [a] = sendLocals(html);
  assert.deepEqual(a, { type: 'ask', q: 'has', x: '$dig' });
  ok(s, 0, fill(a, { dig: 6 }));
  // 묻는 쪽: 기다림 / 대답하는 쪽: 참말·거짓말 표시
  assert.match(render(G.view(s, 0), ctx(0)), /상대가 대답하는 중/);
  html = render(G.view(s, 1), ctx(1));
  assert.match(html, /숫자 6이 들어 있나요\?/);
  let ans = sends(html);
  assert.deepEqual(ans, [{ type: 'answer', yes: true }, { type: 'answer', yes: false }]);
  assert.match(html, /참말 · 기회 2번 남음/); assert.match(html, /거짓말/);
  s.truths[1] = 0;
  html = render(G.view(s, 1), ctx(1));
  ans = sends(html);
  assert.deepEqual(ans, [{ type: 'answer', yes: false }], '참말 기회가 없으면 참말(예) 버튼은 막힘');
  assert.match(html, /disabled><b>예<\/b><small>참말 · 기회 없음/);
  ok(s, 1, ans[0]);
  html = render(G.view(s, 0), ctx(0));
  assert.match(html, /상대 대답: 아니오/);
  // 1 차례: 맞히기
  html = render(G.view(s, 1), ctx(1, { kind: 'guess', g: [4, 3, 2] }));
  assert.equal(sendLocals(html).length, 0, '4개 전엔 맞히기 버튼 없음');
  html = render(G.view(s, 1), ctx(1, { kind: 'guess', g: [1, 2, 3, 4] }));
  [a] = sendLocals(html);
  assert.deepEqual(a, { type: 'guess', code: '$g' });
  ok(s, 1, fill(a, { g: [1, 2, 3, 4] }));
  // 끝난 화면: 두 번호와 참말 여부
  html = render(G.view(s, 0), ctx(0, { kind: 'has', dig: 1 }));
  assert.match(html, /상대 번호/); assert.match(html, /liar-opp/); assert.match(html, /참\/거짓/);
  assert.equal(sends(html).length + sendLocals(html).length, 0, '끝나면 누를 행동 없음');
  assert.match(html, /거짓말/);
});
