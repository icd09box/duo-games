// 입찰 오목 컴퓨터(보통): 입찰 금액을 몰래 거는 게임이라 화면 데이터와 기억(mem)만 쓴다(perfect: false).
// 놓기: 오목 점수(5칸 창마다 내 돌·상대 돌 수)로 공격+수비가 큰 칸. 바로 이기는 칸·상대가 바로 이기는 칸이 먼저.
// 제안: "내가 먼저 놓을 때 얻는 것"과 "상대가 먼저 놓을 때 잃는 것"의 평균이 좋은 세 칸(위쪽 몇 개 중에서 섞음).
// 입찰: 먼저 놓는 값(내가 먼저 − 상대가 먼저)을 점수로 바꿔 걸되, 오목이 걸린 판(이기기·막기)이면 확실히 이기는 금액,
//   지난 라운드 상대 금액(공개된 기록)을 보고 살짝 웃돌게 맞추고, 가끔은 일부러 적게(섞기).
const N = 9, WIN = 100000;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const ATK = [0.5, 2, 9, 60, 3000];       // 그 창에 그 사람 돌이 k개일 때 거기 두면
const inB = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

/** (r,c)에 who(1 나 · 2 상대)가 두면 다섯이 되나 */
function wins(B, r, c, who) {
  for (const [dr, dc] of DIRS) {
    let n = 1;
    for (let i = r + dr, j = c + dc; inB(i, j) && B[i][j] === who; i += dr, j += dc) n++;
    for (let i = r - dr, j = c - dc; inB(i, j) && B[i][j] === who; i -= dr, j -= dc) n++;
    if (n >= 5) return true;
  }
  return false;
}
/** (r,c)에 who가 둘 때 공격 점수(그 칸을 품는 5칸 창 중 상대 돌 없는 창) */
function attack(B, r, c, who) {
  let sc = 0;
  for (const [dr, dc] of DIRS) for (let s = -4; s <= 0; s++) {
    let mine = 0, block = false;
    for (let t = 0; t < 5 && !block; t++) {
      const i = r + dr * (s + t), j = c + dc * (s + t);
      if (!inB(i, j)) { block = true; break; }
      const x = B[i][j];
      if (x === who) mine++; else if (x) block = true;
    }
    if (!block) sc += ATK[Math.min(mine, 4)];
  }
  return sc;
}
/** who가 (r,c)에 두는 값: 바로 이기면 WIN, 아니면 공격 + 상대 자리 뺏기 */
const value = (B, r, c, who) => (wins(B, r, c, who) ? WIN : attack(B, r, c, who) + 0.9 * attack(B, r, c, 3 - who));
const empties = (B, cells) => cells.filter(([r, c]) => !B[r][c]);
const put = (B, [r, c], who) => { const b = B.map(row => row.slice()); b[r][c] = who; return b; };

/** who가 세 칸 중 먼저 놓을 때(상대는 남은 칸 중 가장 좋은 곳) who 쪽 값과 고른 칸 */
function firstValue(B, cells, who) {
  let best = -Infinity, at = null;
  const free = empties(B, cells);
  for (const x of free) {
    if (wins(B, x[0], x[1], who)) return { v: WIN, at: x };
    const b = put(B, x, who);
    let opp = 0;
    for (const y of free) if (y !== x) opp = Math.max(opp, value(b, y[0], y[1], 3 - who));
    const v = value(B, x[0], x[1], who) - opp;
    if (v > best) { best = v; at = x; }
  }
  return { v: best === -Infinity ? 0 : best, at };
}

export default {
  perfect: false,
  cands: false,          // 화면 버튼 목록 없이 스스로 수를 만든다(엔진이 화면 따라가기를 건너뜀)
  pick(v, cands, ctx) {
    if (!v.myTurn || v.over) return null;
    const rnd = ctx.rnd, B = v.board;

    if (v.stage === 'place') {
      const free = empties(B, v.cells || []);
      if (!free.length) return null;
      let order;
      if (v.placeStep === 0) {
        // 먼저 놓기: 내가 이기는 칸 → 내 수 뒤 상대가 남은 칸으로 얻는 것까지 빼서 비교
        order = free.map(x => {
          if (wins(B, x[0], x[1], 1)) return { x, sc: 2 * WIN };
          const b = put(B, x, 1);
          const opp = Math.max(0, ...free.filter(y => y !== x).map(y => value(b, y[0], y[1], 2)));
          return { x, sc: value(B, x[0], x[1], 1) - opp + rnd() };
        });
      } else order = free.map(x => ({ x, sc: value(B, x[0], x[1], 1) + rnd() }));
      order.sort((a, b) => b.sc - a.sc);
      return order.map(o => ({ type: 'pick', to: o.x }));
    }

    if (v.stage === 'propose') {
      const triples = v.triples || [];
      if (!triples.length) return null;
      const pMe = v.myLeft > v.oppLeft + 3 ? 0.65 : v.myLeft + 3 < v.oppLeft ? 0.35 : 0.5;   // 내가 입찰에서 이길 만한 정도
      const clamp = x => Math.max(-3000, Math.min(3000, x));
      // 칸마다 값을 한 번만 매겨 대충 줄 세운 뒤, 위쪽 40개만 "먼저 놓기 → 남은 칸 응수"까지 따진다(빠르게)
      const cv = [1, 2].map(who => B.map((row, r) => row.map((x, c) => (x ? 0 : value(B, r, c, who)))));
      const rough = triples.map(t => ({ t, sc: pMe * clamp(Math.max(...t.map(([r, c]) => cv[0][r][c]))) - (1 - pMe) * clamp(Math.max(...t.map(([r, c]) => cv[1][r][c]))) }));
      rough.sort((a, b) => b.sc - a.sc);
      const scored = rough.slice(0, 40).map(({ t }) => {
        const mine = firstValue(B, t, 1).v, theirs = firstValue(B, t, 2).v;
        return { t, sc: pMe * clamp(mine) - (1 - pMe) * clamp(theirs) + rnd() * 4 };
      });
      scored.sort((a, b) => b.sc - a.sc);
      const top = scored.slice(0, 3);
      const k = Math.floor(rnd() * top.length);       // 가장 좋은 몇 개 중에서 섞기
      return [top[k], ...scored.filter(x => x !== top[k]).slice(0, 10)].map(x => ({ type: 'propose', cells: x.t }));
    }

    if (v.stage === 'bid') {
      const cells = v.cells || [];
      const me = firstValue(B, cells, 1).v, them = firstValue(B, cells, 2).v;
      // 확실히 먼저 놓으려면: 같은 금액이면 제안자가 아닌 쪽이 먼저
      const sure = Math.min(v.myLeft, v.oppLeft + (v.iPropose ? 1 : 0));
      const mustWin = me >= WIN || them >= WIN;
      if (mustWin) {
        // 오목이 걸림: 확실히 이기는 금액. 상대도 다섯이 두 칸 이상이라 막을 수 없으면 아낀다
        const b1 = cells.filter(x => !B[x[0]][x[1]] && wins(B, x[0], x[1], 2)).length;
        if (me < WIN && b1 >= 2) return { type: 'bid', n: 0 };
        return { type: 'bid', n: sure };
      }
      const gap = Math.max(0, Math.min(3000, me) - Math.max(-3000, -them));   // 먼저 놓으면 얼마나 나은가
      let n = Math.round(gap / 25);                 // 점수 → 입찰 점수(열린 넷 근처면 5~8점)
      // 지난 라운드 상대 금액 버릇: 내가 걸려던 값 근처면 한 점 위로
      const opp = v.history.slice(-5).map(h => h.opp).filter(x => Number.isInteger(x)).sort((a, b) => a - b);
      if (opp.length) {
        const med = opp[Math.floor(opp.length / 2)];
        if (n >= med - 1 && n <= med + 2 && med + 1 <= v.myLeft * 0.5) n = med + 1;
      }
      if (rnd() < 0.15) n = Math.floor(n * rnd());   // 가끔 적게(읽히지 않게)
      else n += Math.floor(rnd() * 3) - 1;
      const reserve = Math.min(v.myLeft, Math.max(0, Math.ceil(v.myLeft * 0.4)));   // 큰 판을 위해 남겨 둘 점수
      n = Math.max(0, Math.min(n, v.myLeft - reserve, sure));
      return { type: 'bid', n };
    }
    return null;
  },
};
