// 점과 상자 규칙·화면 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dots, { freeLines, wouldClose, closed, LINES } from '../js/games/dots.js';
import render from '../js/ui/board/dots.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const line = (d, r, c) => ({ type: 'line', d, r, c });
const ctx = (me = 0, local = {}) => ({ me, meName: '나', oppName: '상대', local });
// 상자 (r,c)의 네 변
const sides = (r, c) => [['h', r, c], ['h', r + 1, c], ['v', r, c], ['v', r, c + 1]];

/** 지금 차례인 사람으로 선을 차례로 긋는다(실패하면 테스트 실패) */
function draw(s, list) {
  for (const [d, r, c] of list) {
    const res = dots.act(s, s.turn, line(d, r, c));
    assert.ok(res.ok, `${d}${r},${c}: ${res.error}`);
  }
  return s;
}

test('점과 상자: 시작 판 — 선 60개 빈 자리, 상자 25개, 먼저 두는 자리, JSON 저장 가능', () => {
  for (const first of [0, 1]) {
    const s = dots.create(seeded(1), first);
    assert.equal(s.hLines.length, 6); assert.equal(s.hLines[0].length, 5);
    assert.equal(s.vLines.length, 5); assert.equal(s.vLines[0].length, 6);
    assert.equal(s.boxes.flat().length, 25);
    assert.equal(freeLines(s).length, LINES); assert.equal(LINES, 60);
    assert.equal(s.turn, first);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    const v = dots.view(s, first);
    assert.equal(v.myTurn, true); assert.equal(v.over, false); assert.equal(v.linesLeft, 60);
    assert.equal(v.last, null); assert.deepEqual(v.recent, []); assert.equal(v.recentMine, null); assert.equal(v.again, false);
    assert.equal(dots.view(s, 1 - first).myTurn, false);
  }
});

test('점과 상자: 잘못된 선은 막힌다(차례·형식·범위·이미 그은 선), 실패하면 상태 그대로', () => {
  const s = dots.create(seeded(1), 0);
  assert.ok(dots.act(s, 0, line('h', 0, 0)).ok);
  assert.equal(s.turn, 1);
  const before = JSON.stringify(s);
  assert.equal(dots.act(s, 0, line('h', 1, 0)).ok, false, '차례 아님');
  for (const bad of [
    null, {}, { type: 'draw', d: 'h', r: 1, c: 0 }, line('x', 1, 0), line('H', 1, 0), line(null, 1, 0),
    line('h', 6, 0), line('h', 0, 5), line('h', -1, 0), line('v', 5, 0), line('v', 0, 6), line('v', 0, -1),
    line('h', 1.5, 0), line('h', '1', 0), line('h', 1, null), line('v', [0], 0),
    line('h', 0, 0),                                   // 이미 그은 선
  ]) assert.equal(dots.act(s, 1, bad).ok, false, JSON.stringify(bad));
  assert.equal(JSON.stringify(s), before);
  assert.equal(dots.act(s, 1, line('h', 0, 0)).error, '이미 그은 선이에요.');
  // 판 끝 선은 됨
  assert.ok(dots.act(s, 1, line('h', 5, 4)).ok);
  assert.ok(dots.act(s, 0, line('v', 4, 5)).ok);
});

test('점과 상자: 넷째 변을 그으면 상자를 가져가고 한 번 더, 못 닫으면 차례가 넘어간다', () => {
  const s = dots.create(seeded(1), 0);
  draw(s, [['h', 0, 0], ['h', 1, 0], ['v', 0, 0]]);    // 0·1·0 순서로 세 변
  assert.equal(s.turn, 1);
  assert.equal(wouldClose(s, 'v', 0, 1), 1);
  assert.equal(wouldClose(s, 'h', 2, 2), 0);
  const v1 = dots.view(s, 1);
  assert.match(render(v1, ctx(1)), /dots-free can take/);
  assert.ok(dots.act(s, 1, line('v', 0, 1)).ok);
  assert.equal(s.boxes[0][0], 1); assert.deepEqual(s.score, [0, 1]);
  assert.equal(s.turn, 1, '닫았으니 한 번 더');
  let v = dots.view(s, 1);
  assert.equal(v.again, true); assert.equal(v.myBoxes, 1); assert.equal(v.oppBoxes, 0);
  assert.deepEqual(v.last, { d: 'v', r: 0, c: 1, mine: true, got: 1 });
  assert.match(render(v, ctx(1)), /한 번 더 그으세요/);
  assert.match(render(dots.view(s, 0), ctx(0)), /상대가 상자를 가져가고 한 번 더 긋는 중/);
  assert.ok(dots.act(s, 1, line('h', 3, 3)).ok);
  assert.equal(s.turn, 0, '못 닫았으니 넘어감');
  v = dots.view(s, 0);
  assert.equal(v.again, false); assert.equal(v.recentMine, false);
  assert.deepEqual(v.recent, [{ d: 'v', r: 0, c: 1, took: [[0, 0]] }, { d: 'h', r: 3, c: 3, took: [] }]);
  assert.match(render(v, ctx(0)), /상대가 방금 선 2개를 그어 상자 1개를 가져갔어요/);
});

test('점과 상자: 선 하나로 상자 두 개를 한꺼번에 닫는다', () => {
  const s = dots.create(seeded(1), 1);
  // 상자 (2,2)·(2,3)의 바깥 여섯 변, 가운데 세로선 (2,3)만 남김
  draw(s, [['h', 2, 2], ['h', 3, 2], ['v', 2, 2], ['h', 2, 3], ['h', 3, 3], ['v', 2, 4]]);
  assert.equal(wouldClose(s, 'v', 2, 3), 2);
  const who = s.turn;
  assert.ok(dots.act(s, who, line('v', 2, 3)).ok);
  assert.equal(s.boxes[2][2], who); assert.equal(s.boxes[2][3], who);
  assert.equal(s.score[who], 2); assert.equal(s.turn, who);
  assert.ok(closed(s, 2, 2) && closed(s, 2, 3));
  assert.equal(dots.view(s, who).last.got, 2);
});

test('점과 상자: 선 60개를 다 그으면 끝, 상자 많은 쪽 승(비김 없음)', () => {
  const s = dots.create(seeded(1), 0);
  // 줄마다 가로선 → 세로선 순서로 전부 긋기
  const all = [];
  for (let r = 0; r <= 5; r++) {
    for (let c = 0; c < 5; c++) all.push(['h', r, c]);
    if (r < 5) for (let c = 0; c <= 5; c++) all.push(['v', r, c]);
  }
  draw(s, all.slice(0, -1));
  assert.equal(dots.result(s), null, '한 줄 남음');
  draw(s, all.slice(-1));
  assert.equal(s.over, true);
  const res = dots.result(s);
  assert.equal(s.score[0] + s.score[1], 25);
  assert.deepEqual(res.score, s.score);
  assert.equal(res.unit, '상자');
  assert.equal(res.winner, s.score[0] > s.score[1] ? 0 : 1);
  assert.ok(s.boxes.flat().every(x => x === 0 || x === 1));
  assert.equal(dots.act(s, s.turn, line('h', 0, 0)).ok, false, '끝난 게임');
  const v = dots.view(s, res.winner);
  assert.equal(v.iWon, true); assert.equal(v.myTurn, false); assert.equal(v.linesLeft, 0); assert.equal(v.again, false);
  assert.match(render(v, ctx(res.winner)), /상자를 더 많이 가져왔어요/);
  assert.match(render(dots.view(s, 1 - res.winner), ctx(1 - res.winner)), /상대가 상자를 더 많이 가져갔어요/);
});

test('점과 상자: view — 숨긴 정보 없음(두 자리 판이 같음), 상태 복사본', () => {
  const s = dots.create(seeded(1), 0);
  draw(s, [['h', 0, 0], ['v', 1, 1], ['h', 5, 4]]);
  const v0 = dots.view(s, 0), v1 = dots.view(s, 1);
  for (const k of ['hLines', 'vLines', 'boxes', 'linesLeft', 'recent']) assert.deepEqual(v0[k], v1[k], k);
  assert.deepEqual(Object.keys(v0).sort(), ['again', 'boxes', 'dots', 'hLines', 'iWon', 'last', 'linesLeft', 'myBoxes', 'myTurn', 'oppBoxes', 'over', 'recent', 'recentMine', 'size', 'vLines'].sort());
  assert.equal(v0.hLines[0][0], 0); assert.equal(v0.vLines[1][1], 1); assert.equal(v0.hLines[5][4], 0);
  v0.hLines[3][3] = 7; v0.boxes[0][0] = 7; v0.recent[0].took.push([9, 9]);
  assert.equal(s.hLines[3][3], -1); assert.equal(s.boxes[0][0], -1); assert.deepEqual(s.moves[2].took, []);
});

test('점과 상자: 무작위로 끝까지 30판(화면 데이터만 보고 두기, 예외·멈춤 없음)', () => {
  const rng = seeded(77);
  const wins = [0, 0];
  for (let game = 0; game < 30; game++) {
    const s = dots.create(rng, game % 2);
    let steps = 0;
    while (!dots.result(s)) {
      assert.ok(++steps <= LINES, '끝나지 않음');
      let moved = false;
      for (const seat of [0, 1]) {
        const v = JSON.parse(JSON.stringify(dots.view(s, seat)));
        if (!v.myTurn) continue;
        // 닫을 수 있는 선이 있으면 반쯤은 닫는다(사람처럼), 아니면 아무 선
        const free = freeLines(v), take = free.filter(l => wouldClose(v, l.d, l.r, l.c) > 0);
        const l = take.length && rng() < 0.6 ? pick(rng, take) : pick(rng, free);
        const r = dots.act(s, seat, line(l.d, l.r, l.c));
        assert.ok(r.ok, `행동 실패: ${JSON.stringify(l)} → ${r.error}`);
        moved = true; break;
      }
      assert.ok(moved, `아무도 둘 수 없음: ${JSON.stringify(s)}`);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
      if (steps % 7 === 0) for (const seat of [0, 1]) assert.equal(typeof render(dots.view(s, seat), ctx(seat)), 'string');
    }
    assert.equal(steps, LINES, '선 60개를 다 그어야 끝');
    const res = dots.result(s);
    assert.equal(res.score[0] + res.score[1], 25);
    wins[res.winner]++;
    for (const seat of [0, 1]) assert.equal(typeof render(dots.view(s, seat), ctx(seat)), 'string');
  }
  assert.equal(wins[0] + wins[1], 30);
});

test('점과 상자 화면: 내 차례엔 빈 선마다 버튼, 상대 차례엔 없음, 상자 색·마지막 선, 판은 최상위 요소 하나', () => {
  const s = dots.create(seeded(1), 0);
  let h = render(dots.view(s, 0), ctx(0));
  assert.equal((h.match(/class="dots-hit /g) || []).length, 60);
  assert.equal((h.match(/class="dots-board/g) || []).length, 1);
  assert.match(h, /data-send='\{&quot;type&quot;:&quot;line&quot;,&quot;d&quot;:&quot;h&quot;,&quot;r&quot;:0,&quot;c&quot;:0\}'/);
  assert.equal((h.match(/<circle class="dots-dot"/g) || []).length, 36);
  assert.doesNotMatch(render(dots.view(s, 1), ctx(1)), /dots-hit|data-send|dots-free can/);
  // 상자 하나 가져간 뒤: 내 색 상자·최근 선·마지막 선
  draw(s, [['h', 0, 0], ['h', 1, 0], ['v', 0, 0], ['v', 0, 1]]);   // 자리1이 (0,0)을 가져감
  h = render(dots.view(s, 1), ctx(1));
  assert.match(h, /dots-box me fresh/);
  assert.match(h, /dots-line recent me last/);
  assert.equal((h.match(/class="dots-hit /g) || []).length, 56);
  h = render(dots.view(s, 0), { ...ctx(0), oppName: '<b>민</b>' });
  assert.match(h, /dots-box opp fresh/);
  assert.match(h, />&lt;</, '이름 첫 글자는 이스케이프');
  assert.doesNotMatch(h, /<b>민/);
  // 이상한 화면 상태가 와도 문제없음
  for (const local of [null, { sel: [1, 2] }, { lp: 'x' }]) assert.equal(typeof render(dots.view(s, 1), { ...ctx(1), local }), 'string');
});
