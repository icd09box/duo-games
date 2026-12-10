// 카드 순서 맞히기: 배치·질문(토큰·자동 대답)·맞히기(자리 맞은 수), 숨김 정보, 건너뛰기·무승부, 무작위로 끝까지 30판, 화면 함수
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../js/room.js';
import { GAMES } from '../js/games/index.js';
import G, { answerOf, hitsOf, questionText, COST } from '../js/games/truth.js';
import render from '../js/ui/board/truth.js';
import { shuffle, range } from '../js/games/util.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const ctx = (me, local = {}) => ({ me, meName: '나', oppName: '상대', local });
const ok = (s, seat, a) => { const r = G.act(s, seat, a); assert.ok(r.ok, `${JSON.stringify(a)}: ${r.error}`); };
const no = (s, seat, a, why) => { const r = G.act(s, seat, a); assert.equal(r.ok, false, why || JSON.stringify(a)); assert.equal(typeof r.error, 'string'); };
const unq = x => x.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attrs = (html, name) => [...html.matchAll(new RegExp(`${name}='([^']*)'`, 'g'))].map(m => JSON.parse(unq(m[1])));
const sends = html => attrs(html, 'data-send');
const sendLocals = html => attrs(html, 'data-send-local');
/** app.js처럼 "$키"를 local 값으로 채운다 */
const fill = (a, local) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('$') ? local[v.slice(1)] : v]));

const A = [3, 1, 4, 6, 5, 2], B = [6, 5, 4, 3, 2, 1];
function started(first = 0, o0 = A, o1 = B) {
  const s = G.create(seeded(1), first);
  ok(s, 0, { type: 'arrange', order: o0 }); ok(s, 1, { type: 'arrange', order: o1 });
  return s;
}

test('카드 순서: 배치는 1~6 한 번씩, 한 번만, 둘 다 놓아야 시작. 상대 배치는 안 보임', () => {
  const s = G.create(seeded(1), 1);
  assert.equal(G.view(s, 0).myTurn, true); assert.equal(G.view(s, 1).myTurn, true, '놓기는 둘 다 할 일');
  for (const order of [undefined, 'x', [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 1], [1, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 7], [1, 2, 3, 4, 5, '6'], [1, 2, 3, 4, 5, 5.5]]) {
    no(s, 0, { type: 'arrange', order });
  }
  for (const bad of [null, 'x', {}, { type: 'zzz' }]) no(s, 0, bad);
  no(s, 1, { type: 'ask', q: 'at', i: 0 }, '아직 놓는 중');
  ok(s, 0, { type: 'arrange', order: A });
  no(s, 0, { type: 'arrange', order: B }, '이미 놓음');
  const v1 = G.view(s, 1);
  assert.equal(v1.myOrder, null); assert.equal(v1.oppReady, true); assert.equal(v1.oppOrder, null);
  assert.ok(!JSON.stringify(v1).includes(JSON.stringify(A)), '상대 배치가 화면 데이터에 없음');
  assert.equal(G.view(s, 0).myTurn, false); assert.equal(G.view(s, 0).oppReady, false);
  ok(s, 1, { type: 'arrange', order: B });
  assert.equal(G.view(s, 0).stage, 'play');
  assert.equal(G.view(s, 1).myTurn, true, 'first(1)부터'); assert.equal(G.view(s, 0).myTurn, false);
  assert.equal(G.result(s), null);
});

test('카드 순서: 대답 계산과 질문 문장', () => {
  assert.equal(answerOf(A, { q: 'at', i: 0 }), 3); assert.equal(answerOf(A, { q: 'at', i: 5 }), 2);
  assert.equal(answerOf(A, { q: 'left', a: 3, b: 2 }), true); assert.equal(answerOf(A, { q: 'left', a: 5, b: 6 }), false);
  assert.equal(answerOf(A, { q: 'sum', i: 0, j: 1 }), 4); assert.equal(answerOf(A, { q: 'sum', i: 2, j: 5 }), 17);
  assert.equal(hitsOf([3, 1, 4, 6, 5, 2], A), 6); assert.equal(hitsOf([1, 3, 4, 6, 2, 5], A), 2); assert.equal(hitsOf(B, A), 1);
  assert.equal(questionText({ q: 'at', i: 2 }), '3번째 자리 카드는?');
  assert.equal(questionText({ q: 'left', a: 2, b: 5 }), '카드 2가 카드 5보다 왼쪽?');
  assert.equal(questionText({ q: 'left', a: 3, b: 5 }), '카드 3이 카드 5보다 왼쪽?');
  assert.equal(questionText({ q: 'sum', i: 1, j: 3 }), '2~4번째 자리 합은?');
});

test('카드 순서: 질문은 차례인 사람만, 토큰을 쓰고 상대 배치로 참 대답이 자동으로 나옴', () => {
  const s = started(0);
  no(s, 1, { type: 'ask', q: 'at', i: 0 }, '상대 차례');
  for (const a of [{ q: 'at' }, { q: 'at', i: 6 }, { q: 'at', i: -1 }, { q: 'left', a: 2, b: 2 }, { q: 'left', a: 0, b: 2 }, { q: 'left', a: 1, b: 7 },
    { q: 'sum', i: 0, j: 0 }, { q: 'sum', i: 0, j: 4 }, { q: 'sum', i: 3, j: 2 }, { q: 'sum', i: 4, j: 6 }, { q: 'sum', i: '0', j: 1 }, { q: 'zz', i: 0 }]) {
    no(s, 0, { type: 'ask', ...a });
  }
  assert.equal(s.tokens[0], 12, '잘못된 질문엔 토큰 안 씀');
  ok(s, 0, { type: 'ask', q: 'at', i: 0 });             // 상대(B) 1번째 = 6
  assert.equal(s.tokens[0], 12 - COST.at);
  assert.equal(G.view(s, 1).myTurn, true, '차례가 넘어감');
  ok(s, 1, { type: 'ask', q: 'left', a: 2, b: 3 });     // A에서 2는 3보다 오른쪽 → false
  ok(s, 0, { type: 'ask', q: 'sum', i: 2, j: 5 });      // B 4+3+2+1 = 10
  const v0 = G.view(s, 0), v1 = G.view(s, 1);
  assert.deepEqual(v0.mine, [{ n: 1, kind: 'ask', q: 'at', i: 0, ans: 6, cost: 3 }, { n: 3, kind: 'ask', q: 'sum', i: 2, j: 5, ans: 10, cost: 2 }]);
  assert.deepEqual(v0.theirs, [{ n: 2, kind: 'ask', q: 'left', a: 2, b: 3, ans: false, cost: 1 }], '상대가 나에게 무엇을 물었는지 보임');
  assert.equal(v0.myTokens, 7); assert.equal(v0.oppTokens, 11); assert.equal(v1.oppTokens, 7);
  assert.deepEqual(v1.theirs.map(e => e.ans), [6, 10]);
  assert.equal(G.result(s), null);
});

test('카드 순서: 맞히기는 토큰 2개, 틀리면 자리 맞은 수만, 맞으면 승리하고 전부 공개', () => {
  const s = started(1);
  no(s, 1, { type: 'guess', order: [1, 2, 3] });
  no(s, 1, { type: 'guess', order: [1, 1, 2, 3, 4, 5] });
  ok(s, 1, { type: 'guess', order: [1, 3, 4, 6, 2, 5] });   // A와 비교: 4·6 자리 맞음
  assert.deepEqual(G.view(s, 1).mine, [{ n: 1, kind: 'guess', order: [1, 3, 4, 6, 2, 5], hits: 2, cost: 2 }]);
  assert.equal(G.view(s, 1).myTokens, 10);
  assert.equal(G.view(s, 0).myTurn, true);
  ok(s, 0, { type: 'guess', order: B });
  assert.deepEqual(G.result(s), { winner: 0, reason: '카드 순서를 맞혀서 끝났어요.' });
  no(s, 1, { type: 'ask', q: 'at', i: 0 }, '끝난 게임');
  const v1 = G.view(s, 1);
  assert.equal(v1.over, true); assert.equal(v1.stage, 'over'); assert.equal(v1.myTurn, false);
  assert.deepEqual(v1.oppOrder, A); assert.deepEqual(G.view(s, 0).oppOrder, B);
});

test('카드 순서: 토큰이 모자라면 못 묻고, 할 게 없으면 건너뛰고, 둘 다 없으면 무승부', () => {
  const s = started(0);
  s.tokens = [2, 12];
  no(s, 0, { type: 'ask', q: 'at', i: 0 }, '3개 필요');
  ok(s, 0, { type: 'ask', q: 'sum', i: 0, j: 1 });
  assert.equal(s.tokens[0], 0);
  ok(s, 1, { type: 'ask', q: 'left', a: 1, b: 2 });
  assert.equal(G.view(s, 1).myTurn, true, '0은 토큰이 없어 건너뜀');
  assert.equal(G.view(s, 0).myTurn, false);
  s.tokens[1] = 1;
  no(s, 1, { type: 'guess', order: A }, '맞히기는 2개 필요');
  const html = render(G.view(s, 1), ctx(1, { kind: 'guess', g: A }));
  assert.equal(sendLocals(html).length, 0, '토큰이 모자라면 맞히기 버튼 없음');
  ok(s, 1, { type: 'ask', q: 'left', a: 3, b: 4 });
  assert.deepEqual(G.result(s), { winner: -1, reason: '둘 다 토큰이 모자라 더 할 수 있는 게 없어요.' });
});

test('카드 순서: 상태를 JSON으로 저장·복원해도 이어서 할 수 있음', () => {
  let s = G.create(seeded(3), 0);
  ok(s, 1, { type: 'arrange', order: B });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 0, { type: 'arrange', order: A });
  ok(s, 0, { type: 'ask', q: 'left', a: 1, b: 6 });
  s = JSON.parse(JSON.stringify(s));
  ok(s, 1, { type: 'guess', order: A });
  assert.equal(G.result(s).winner, 1);
});

// ---------- 무작위로 끝까지 ----------
const PERMS = [];
(function perm(pre, rest) {
  if (!rest.length) { PERMS.push(pre); return; }
  rest.forEach((x, k) => perm([...pre, x], rest.filter((_, m) => m !== k)));
})([], range(1, 6));
/** 내 질문·맞히기 기록과 맞는 상대 배치 후보 */
const candidates = v => PERMS.filter(p => v.mine.every(e => (e.kind === 'guess' ? hitsOf(e.order, p) === e.hits : answerOf(p, e) === e.ans)));
/** 화면 데이터만 보고 할 수 있는 무작위 행동 */
function randomAction(v, rng) {
  if (!v.myTurn) return null;
  if (v.stage === 'arrange') return { type: 'arrange', order: shuffle(range(1, 6), rng) };
  if (v.myTokens >= v.cost.guess) {
    const cs = candidates(v);
    if ((cs.length <= 3 && rng() < 0.8) || rng() < 0.1) return { type: 'guess', order: pick(rng, cs.length ? cs : PERMS) };
  }
  const kinds = ['at', 'left', 'left', 'sum'].filter(k => v.myTokens >= v.cost[k]);
  if (!kinds.length) return { type: 'guess', order: shuffle(range(1, 6), rng) };
  const q = pick(rng, kinds);
  if (q === 'at') return { type: 'ask', q, i: Math.floor(rng() * 6) };
  if (q === 'left') { const [a, b] = shuffle(range(1, 6), rng); return { type: 'ask', q, a, b }; }
  const i = Math.floor(rng() * 5), j = Math.min(5, i + 1 + Math.floor(rng() * 3));
  return { type: 'ask', q, i, j };
}
function randomLocal(v, rng) {
  const x = rng();
  if (x < 0.15) return { arr: shuffle(range(1, 6), rng).slice(0, Math.floor(rng() * 7)) };
  if (x < 0.25) return { arr: [1, 1], g: 'zz', kind: 'nope', i: 9, j: -3, a: 0, b: 'x', memo: [1, 2] };
  if (x < 0.6) {
    const memo = Array.from({ length: 36 }, () => Math.floor(rng() * 3));
    return { kind: pick(rng, ['at', 'left', 'sum', 'guess']), i: Math.floor(rng() * 7) - 1, j: Math.floor(rng() * 7), a: 1 + Math.floor(rng() * 6), b: 1 + Math.floor(rng() * 6), g: shuffle(range(1, 6), rng), memo };
  }
  if (x < 0.7) return { kind: 'sum', i: 4, j: 5, memo: Array(36).fill(5) };
  return {};
}

test('카드 순서: 무작위로 끝까지 30판(방을 거쳐, 예외·멈춤 없음, 화면도 매번 그림)', () => {
  if (!GAMES[G.id]) GAMES[G.id] = G;   // 테스트 안에서만 방에 등록(index.js는 안 고침)
  const rng = seeded(53);
  const views = [null, null];
  const room = new Room((seat, msg) => { views[seat] = msg; }, { rng });
  room.addHost('A'); room.join('B', 'tb');
  assert.ok(room.select(0, G.id).ok);
  const ends = { win: 0, draw: 0 };
  for (let game = 0; game < 30; game++) {
    assert.ok(room.start().ok);
    let steps = 0;
    while (room.phase === 'playing') {
      assert.ok(++steps < 200, '끝나지 않음');
      if (steps % 13 === 0) room.restore(room.serialize());   // 방장 새로고침 흉내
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
      assert.equal(v.over, true); assert.equal(v.oppOrder.length, 6);
      assert.ok(v.myTokens >= 0 && v.oppTokens >= 0);
      assert.match(render(v, ctx(seat)), /상대 배치/);
    }
  }
  assert.equal(ends.win + ends.draw, 30);
  assert.ok(ends.win > 0, '후보를 좁혀 맞히니 이기는 판이 있어야');
});

// ---------- 화면 ----------
test('카드 순서 화면: 카드 놓기(순서대로 눌러 채우기 → 놓기), 기다리기', () => {
  const s = G.create(seeded(5), 0);
  let html = render(G.view(s, 0), ctx(0));
  assert.match(html, /카드 1~6을 왼쪽부터/);
  assert.equal(attrs(html, 'data-local').filter(o => Array.isArray(o.arr) && o.arr.length === 1).length, 6);
  assert.equal(sendLocals(html).length, 0);
  html = render(G.view(s, 0), ctx(0, { arr: [4, 2] }));
  assert.equal(attrs(html, 'data-local').filter(o => Array.isArray(o.arr) && o.arr.length === 3).length, 4, '고른 카드는 막힘');
  html = render(G.view(s, 0), ctx(0, { arr: [4, 2, 6, 1, 3, 5] }));
  const [a] = sendLocals(html);
  assert.deepEqual(a, { type: 'arrange', order: '$arr' });
  ok(s, 0, fill(a, { arr: [4, 2, 6, 1, 3, 5] }));
  assert.match(render(G.view(s, 0), ctx(0)), /상대가 카드를 놓는 중/);
  assert.match(render(G.view(s, 1), ctx(1, { arr: [1, 1, 9] })), /상대는 카드를 다 놓았어요/, '잘못된 local은 무시');
});

test('카드 순서 화면: 질문 종류별 고르기 → 묻기, 맞히기, 메모판, 끝', () => {
  const s = started(0);
  const v = G.view(s, 0);
  let html = render(v, ctx(0));
  assert.match(html, /질문 종류나 맞히기를 고르세요/);
  assert.deepEqual(attrs(html, 'data-local').filter(o => o.kind).map(o => o.kind), ['at', 'left', 'sum', 'guess']);
  assert.equal(attrs(html, 'data-local').filter(o => Array.isArray(o.memo)).length, 36, '메모판 36칸');
  assert.doesNotMatch(render(G.view(s, 1), ctx(1, { kind: 'at', i: 0 })), /data-send/, '내 차례 아니면 보낼 버튼 없음');
  // 자리 카드
  html = render(v, ctx(0, { kind: 'at', i: 4 }));
  assert.match(html, /5번째 자리 카드는\?/);
  assert.deepEqual(sendLocals(html), [{ type: 'ask', q: 'at', i: '$i' }]);
  // 왼쪽: b가 a와 같으면 무시
  assert.equal(sendLocals(render(v, ctx(0, { kind: 'left', a: 3, b: 3 }))).length, 0);
  html = render(v, ctx(0, { kind: 'left', a: 3, b: 5 }));
  assert.match(html, /카드 3이 카드 5보다 왼쪽\?/);
  assert.deepEqual(sendLocals(html), [{ type: 'ask', q: 'left', a: '$a', b: '$b' }]);
  // 합: 끝 자리는 처음+1 ~ 처음+3만
  html = render(v, ctx(0, { kind: 'sum', i: 1 }));
  assert.deepEqual(attrs(html, 'data-local').filter(o => 'j' in o && !('i' in o)).map(o => o.j), [2, 3, 4]);
  assert.equal(sendLocals(render(v, ctx(0, { kind: 'sum', i: 1, j: 5 }))).length, 0, '5칸은 안 됨');
  html = render(v, ctx(0, { kind: 'sum', i: 1, j: 4 }));
  assert.match(html, /2~5번째 자리 합은\?/);
  const [a] = sendLocals(html);
  assert.deepEqual(a, { type: 'ask', q: 'sum', i: '$i', j: '$j' });
  ok(s, 0, fill(a, { i: 1, j: 4 }));       // B 5+4+3+2 = 14
  html = render(G.view(s, 0), ctx(0));
  assert.match(html, /<td>2~5번째 자리 합은\?<\/td><td><b>14<\/b><\/td>/);
  assert.match(render(G.view(s, 1), ctx(1)), /상대가 나에게 한 질문/);
  // 메모판: 누를 때마다 다음 값
  const memo = Array(36).fill(0); memo[0] = 2; memo[7] = 1;
  html = render(G.view(s, 1), ctx(1, { memo }));
  const cells = attrs(html, 'data-local').filter(o => Array.isArray(o.memo));
  assert.equal(cells[0].memo[0], 0, '○ 다음은 빈칸'); assert.equal(cells[7].memo[7], 2, '✕ 다음은 ○'); assert.equal(cells[1].memo[1], 1);
  assert.match(html, /메모 지우기/);
  // 맞히기
  html = render(G.view(s, 1), ctx(1, { kind: 'guess', g: [3, 1, 4] }));
  assert.equal(sendLocals(html).length, 0, '6장 전엔 맞히기 버튼 없음');
  html = render(G.view(s, 1), ctx(1, { kind: 'guess', g: A }));
  const [g] = sendLocals(html);
  assert.deepEqual(g, { type: 'guess', order: '$g' });
  ok(s, 1, fill(g, { g: A }));
  // 끝난 화면
  html = render(G.view(s, 0), ctx(0, { kind: 'at', i: 1, memo }));
  assert.match(html, /상대 배치/); assert.match(html, /truth-opp/);
  assert.equal(sends(html).length + sendLocals(html).length, 0, '끝나면 누를 행동 없음');
  assert.doesNotMatch(html, /메모판/);
});
