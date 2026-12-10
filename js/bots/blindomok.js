// 기억 오목 컴퓨터(보통): 누구 돌인지 가려지는 게임이라 화면 데이터와 기억(mem)만 쓴다(perfect: false).
// 차례마다 화면에 표시되는 "방금 놓은 자리"(내 것·상대 것)를 기억에 적되, 15%는 잊는다(누구 돌인지 모르는 돌이 됨).
// 엿보기를 쓰면 내 돌이 다 보이므로 나머지 찬 칸은 상대 돌로 다시 정리한다. 모르는 돌이 쌓이면 엿보기를 쓴다.
// 둘 곳은 보통 오목 요령: 5칸 창마다 내 돌·상대 돌 수로 공격·수비 점수를 매기고(모르는 돌이 낀 창은 죽은 창), 가장 높은 칸.
const FORGET = 0.15;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const ATK = [0.5, 2, 9, 60, 100000];     // 그 창에 내 돌이 k개일 때 여기 두면(4개면 오목 완성)
const DEF = [0, 1, 6, 30, 8000];         // 그 창에 상대 돌이 k개일 때 여기 두면(4개면 꼭 막기)
const key = (r, c) => `${r},${c}`;

/** 기억 정리: mem.owner = { 'r,c': 'm' | 'o' | '?' } */
function remember(v, mem, rnd) {
  if (!mem.owner) mem.owner = {};
  const own = mem.owner, N = v.board.length;
  const isAt = (p, r, c) => p && p[0] === r && p[1] === c;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const k = key(r, c);
    if (!v.board[r][c]) { delete own[k]; continue; }
    if (own[k]) continue;
    const who = isAt(v.myLast, r, c) ? 'm' : isAt(v.oppLast, r, c) ? 'o' : '?';
    own[k] = who !== '?' && rnd() < FORGET ? '?' : who;     // 가끔 잊음
  }
  if (v.peeking && Array.isArray(v.mine)) {                   // 엿보는 중: 내 돌이 다 보임 → 나머지는 상대 돌
    const mine = new Set(v.mine.map(p => key(p[0], p[1])));
    for (const k of Object.keys(own)) own[k] = mine.has(k) ? 'm' : 'o';
  }
}

export default {
  perfect: false,
  cands: false,          // 화면 버튼 목록 없이 스스로 수를 만든다(엔진이 화면 따라가기를 건너뜀)
  pick(v, cands, ctx) {
    if (!v.myTurn || v.over) return null;
    const rnd = ctx.rnd, mem = ctx.mem || {};
    remember(v, mem, rnd);
    const N = v.board.length;
    // 이번 차례에 아는 판: 0 빈 칸 · 'm' 내 돌 · 'o' 상대 돌 · '?' 모름(방금 놓은 두 자리는 화면에 보이므로 앎)
    const K = v.board.map((row, r) => row.map((x, c) => (x ? mem.owner[key(r, c)] || '?' : 0)));
    if (v.myLast) K[v.myLast[0]][v.myLast[1]] = 'm';
    if (v.oppLast) K[v.oppLast[0]][v.oppLast[1]] = 'o';

    // 모르는 돌이 3개 이상이면 엿보기(남아 있을 때)
    const unknown = K.flat().filter(x => x === '?').length;
    if (!v.peeking && v.peeksLeft > 0 && unknown >= 3) return { type: 'peek' };

    const scored = [];
    const mid = (N - 1) / 2;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (K[r][c] !== 0) continue;
      let sc = -0.08 * (Math.abs(r - mid) + Math.abs(c - mid));
      for (const [dr, dc] of DIRS) {
        for (let s = -4; s <= 0; s++) {        // (r,c)를 품는 5칸 창
          let m = 0, o = 0, q = 0, okw = true;
          for (let t = 0; t < 5; t++) {
            const i = r + dr * (s + t), j = c + dc * (s + t);
            if (i < 0 || i >= N || j < 0 || j >= N) { okw = false; break; }
            const x = K[i][j];
            if (x === 'm') m++; else if (x === 'o') o++; else if (x === '?') q++;
          }
          if (!okw || q) continue;
          if (!o) sc += ATK[m];
          if (!m) sc += DEF[o];
        }
      }
      scored.push({ a: { type: 'place', to: [r, c] }, sc: sc + rnd() * 0.8 });
    }
    if (!scored.length) return null;
    scored.sort((x, y) => y.sc - x.sc);
    return scored.slice(0, 20).map(x => x.a);
  },
};
