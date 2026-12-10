// 오목 컴퓨터(보통): 숨긴 정보가 없어 perfect: true. 다만 15×15 판은 sim(상태 복사 + 금지 자리 전부 다시 계산)이 무거워서
// view의 판(1 내 돌 · 2 상대 돌)을 그대로 읽고 빈 칸마다 '내가 두면 / 상대가 두면' 생기는 모양을 직접 따진다.
// 순서: 5 만들기 > 상대 5 막기 > 열린 4·4-4·4-3 만들기 > 상대 열린 4 자리 막기(= 열린 3 막기) > 열린 3·4 만들기 > 모양 점수.
// 흑이면 3·3 금지 자리(view.ban)는 안 두고, 상대가 흑이면 그 자리는 상대가 못 두니 막을 필요가 없다.
const N = 15;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

// 한 방향 모양 등급
const FIVE = 6, OPEN4 = 5, FOUR = 4, OPEN3 = 3, THREE = 2, TWO = 1, NONE = 0;

/** 길이 11 줄(가운데 5 = 놓아 볼 칸)에서 가운데를 품은 5칸 창이 모두 P인지 */
function fiveThrough(L, P, extra = -1) {
  const at = k => (k === 5 || k === extra ? P : L[k]);
  for (let s = 1; s <= 5; s++) {
    let ok = true;
    for (let k = s; k < s + 5; k++) if (at(k) !== P) { ok = false; break; }
    if (ok && (extra < 0 || (extra >= s && extra < s + 5))) return true;
  }
  return false;
}
/** 가운데에 P를 둔 뒤, 빈 칸 하나를 더 채워 5가 되는 자리 수(같은 줄) */
function fiveSpots(L, P) {
  let n = 0;
  for (let e = 1; e <= 9; e++) if (e !== 5 && L[e] === 0 && fiveThrough(L, P, e)) n++;
  return n;
}
/** 가운데 P + 빈 칸 e를 채우면 ·PPPP·(양 끝 빈 칸, 가운데와 e 포함)가 되는지 */
function openFourWith(L, P, e) {
  const at = k => (k === 5 || k === e ? P : L[k]);
  for (let t = 1; t <= 6; t++) {
    // 4칸 [t .. t+3](가운데와 e를 품음), 양 끝 t-1, t+4가 빈 칸
    if (5 < t || 5 > t + 3 || e < t || e > t + 3) continue;
    if (L[t - 1] !== 0 || L[t + 4] !== 0) continue;
    let all = true;
    for (let k = t; k <= t + 3; k++) if (at(k) !== P) { all = false; break; }
    if (all) return true;
  }
  return false;
}

/** 빈 칸 (r, c)에 P가 둔다고 보고 한 방향의 모양 등급과 잔점수 */
function lineShape(b, r, c, dr, dc, P) {
  const L = new Array(11);
  let mine = 0;
  for (let k = -5; k <= 5; k++) {
    const i = r + dr * k, j = c + dc * k;
    L[k + 5] = inside(i, j) ? b[i][j] : -1;   // -1 판 밖
    if (k && Math.abs(k) <= 4 && L[k + 5] === P) mine++;
  }
  L[5] = P;
  if (fiveThrough(L, P)) return { g: FIVE, w: 0 };
  // 5칸 창 점수(상대 돌·판 밖이 없는 창만): 열린 모양일수록 창이 많다
  let w = 0;
  for (let s = 1; s <= 5; s++) {
    let n = 0, dead = false;
    for (let k = s; k < s + 5; k++) { if (L[k] === P) n++; else if (L[k] !== 0) { dead = true; break; } }
    if (!dead) w += [0, 1, 4, 12, 40, 0][n];
  }
  if (mine === 0) return { g: NONE, w };
  const spots = fiveSpots(L, P);
  if (spots >= 2) return { g: OPEN4, w };
  if (spots === 1) return { g: FOUR, w };
  if (mine >= 2) {
    let three = NONE;
    for (let e = 2; e <= 8; e++) {
      if (e === 5 || L[e] !== 0) continue;
      if (openFourWith(L, P, e)) return { g: OPEN3, w };
      if (three < THREE) { L[e] = P; if (fiveSpots(L, P) >= 1) three = THREE; L[e] = 0; }
    }
    if (three) return { g: three, w };
  }
  return { g: mine >= 1 ? TWO : NONE, w };
}

/** (r, c)에 P가 두면 얼마나 좋은지(P 기준 공격 점수) */
function cellValue(b, r, c, P) {
  let fours = 0, open4 = 0, open3 = 0, three = 0, two = 0, w = 0;
  for (const [dr, dc] of DIRS) {
    const s = lineShape(b, r, c, dr, dc, P);
    if (s.g === FIVE) return 1e7;
    if (s.g === OPEN4) open4++;
    else if (s.g === FOUR) fours++;
    else if (s.g === OPEN3) open3++;
    else if (s.g === THREE) three++;
    else if (s.g === TWO) two++;
    w += s.w;
  }
  if (open4 || fours >= 2) return 1e6 + w;
  if (fours && open3) return 5e5 + w;
  if (open3 >= 2) return 1e5 + w;
  return fours * 3000 + open3 * 2500 + three * 300 + two * 30 + w;
}

export default {
  perfect: true,
  cands: false,   // 후보 목록을 안 쓰고 판에서 직접 수를 만든다(15×15 화면 따라가기 생략)
  pick(v, cands, { rnd }) {
    if (!v || !v.myTurn || v.over) return null;
    const b = v.board;
    const iBlack = v.myColor === 'black';
    const ban = new Set((v.ban || []).map(([r, c]) => r * N + c));
    // 첫 수: 가운데 근처
    if (!v.placed) return { type: 'place', r: 7, c: 7 };
    // 후보: 돌에서 두 칸 안쪽 빈 칸
    const near = new Uint8Array(N * N);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (!b[r][c]) continue;
      for (let i = Math.max(0, r - 2); i <= Math.min(N - 1, r + 2); i++) for (let j = Math.max(0, c - 2); j <= Math.min(N - 1, c + 2); j++) if (!b[i][j]) near[i * N + j] = 1;
    }
    const scored = [];
    for (let k = 0; k < N * N; k++) {
      if (!near[k]) continue;
      const r = Math.floor(k / N), c = k % N;
      if (iBlack && ban.has(k)) continue;
      const atk = cellValue(b, r, c, 1);
      // 상대가 흑이면 3·3 금지 자리는 상대가 못 둔다(5가 되는 자리는 금지가 아니라 막아야 한다)
      let def = cellValue(b, r, c, 2);
      if (!iBlack && ban.has(k) && def < 1e7) def = 0;
      // 공격과 수비를 같은 저울에: 내 것이 조금 더 무겁다(같은 급이면 내 수가 먼저 끝난다)
      scored.push({ r, c, s: atk * 1.1 + def + rnd() * 2 });
    }
    if (!scored.length) return null;
    scored.sort((x, y) => y.s - x.s);
    // 급한 수(4·열린 3 관련)가 없으면 비슷한 점수끼리는 조금 섞는다
    const best = scored[0].s;
    let top = scored.slice(0, 6);
    if (best < 2000) {
      const close = scored.filter(x => x.s >= best * 0.85).slice(0, 4);
      const i = Math.floor(rnd() * close.length);
      top = [close[i], ...scored.filter(x => x !== close[i]).slice(0, 5)];
    }
    return top.map(x => ({ type: 'place', r: x.r, c: x.c }));
  },
};
