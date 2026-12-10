// 컵 쟁탈 컴퓨터(보통): 상대 큐브 숫자는 모르니(perfect: false) 몬테카를로로 본다.
// 둘 수 있는 (큐브, 컵)마다, 상대가 이미 넣은 큐브와 남은 큐브를 1~9에서 무작위로 정해 끝까지 대충 둬 보고(반은 아무 데나,
// 반은 "질 것 같은 컵에 이길 만큼만 넣기"), 이긴 비율이 가장 높은 수를 고른다. 비슷한 수끼리는 조금 섞는다.
const CUPS = 5, PER_CUP = 2;
const sum = a => { let t = 0; for (const x of a) t += x; return t; };

/** 끝난 판에서 seat 0(나) 기준 1 승 · 0.5 무 · 0 패 */
function score(mine, opp) {
  let a = 0, b = 0, ta = 0, tb = 0;
  for (let i = 0; i < CUPS; i++) {
    const x = sum(mine[i]), y = sum(opp[i]);
    if (x > y) { a++; ta += x; } else if (y > x) { b++; tb += y; }
  }
  if (a !== b) return a > b ? 1 : 0;
  return ta === tb ? 0.5 : ta > tb ? 1 : 0;
}

/** 한 수: 반은 무작위, 반은 지고 있는(또는 비긴) 컵 중 가장 작은 큐브로 이길 수 있는 곳(못 하면 큰 큐브로 빈 컵) */
function rollMove(hand, mine, opp, rnd, guessOpp) {
  const open = [];
  for (let i = 0; i < CUPS; i++) if (mine[i].length < PER_CUP) open.push(i);
  if (!open.length || !hand.length) return null;
  if (rnd() < 0.5) return { n: hand[Math.floor(rnd() * hand.length)], cup: open[Math.floor(rnd() * open.length)] };
  const sorted = hand.slice().sort((x, y) => x - y);
  let best = null;
  for (const i of open) {
    const gap = guessOpp(i) - sum(mine[i]);
    if (gap < 0) continue;
    const n = sorted.find(x => x > gap);
    if (n != null && (!best || n < best.n)) best = { n, cup: i };
  }
  return best || { n: sorted[sorted.length - 1], cup: open[Math.floor(rnd() * open.length)] };
}

/** 지금 판에서 내가 (n, cup)을 둔 뒤 끝까지 한 번 둬 보기 */
function rollout(v, n, cup, rnd) {
  const mine = v.cups.map(c => c.mine.slice()), opp = v.cups.map(() => []);
  // 상대 큐브: 1~9를 섞어 이미 넣은 개수만큼 컵에, 나머지는 손에
  const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  let k = 0;
  v.cups.forEach((c, i) => { for (let t = 0; t < c.oppCount; t++) opp[i].push(pool[k++]); });
  const oppHand = pool.slice(k);
  const myHand = v.myCubes.filter(x => x !== n);
  mine[cup].push(n);
  let myLeft = v.left - 1, oppLeft = v.oppLeft, turn = 1;   // 1 = 상대 차례
  while (myLeft > 0 || oppLeft > 0) {
    if (turn === 1 && oppLeft > 0) {
      const m = rollMove(oppHand, opp, mine, rnd, i => sum(mine[i]));
      if (!m) break;
      oppHand.splice(oppHand.indexOf(m.n), 1); opp[m.cup].push(m.n); oppLeft--;
    } else if (turn === 0 && myLeft > 0) {
      // 내가 둘 땐 상대 큐브 숫자를 모르는 척: 상대 큐브 하나를 5로 본다
      const m = rollMove(myHand, mine, opp, rnd, i => 5 * opp[i].length);
      if (!m) break;
      myHand.splice(myHand.indexOf(m.n), 1); mine[m.cup].push(m.n); myLeft--;
    }
    turn = 1 - turn;
  }
  return score(mine, opp);
}

export default {
  perfect: false,
  cands: false,   // 수를 스스로 만들므로 화면 따라가기(후보 목록)를 건너뛴다
  pick(v, cands, { rnd }) {
    if (!v || v.over || !v.myTurn || !v.myCubes.length) return null;
    // 처지가 같은 컵(내 큐브·상대 큐브 수가 같음)은 한 번만 본다: 첫 수라면 45가지가 9가지로 준다
    const moves = [], same = new Map();   // 대표 컵 → 같은 처지의 컵들
    for (let i = 0; i < CUPS; i++) {
      const c = v.cups[i];
      if (c.mine.length >= v.perCup) continue;
      const k = `${c.mine.slice().sort((a, b) => a - b).join('.')}|${c.oppCount}`;
      const rep = [...same.keys()].find(j => same.get(j).k === k);
      if (rep != null) { same.get(rep).cups.push(i); continue; }
      same.set(i, { k, cups: [i] });
      for (const n of v.myCubes) moves.push({ n, cup: i });
    }
    if (!moves.length) return null;
    const R = Math.max(16, Math.min(80, Math.floor(1400 / moves.length)));   // 한 번에 1400판 안팎만 둬 본다(빠르게)
    const scored = moves.map(m => {
      let t = 0;
      for (let r = 0; r < R; r++) t += rollout(v, m.n, m.cup, rnd);
      return { m, s: t / R };
    });
    scored.sort((a, b) => b.s - a.s);
    // 1등과 거의 같은(0.03 이내) 수 중에서 고르기: 매번 같은 수만 내지 않게
    const close = scored.filter(x => x.s >= scored[0].s - 0.03);
    const first = close[Math.floor(rnd() * close.length)];
    // 같은 처지의 컵 중 아무 데나(늘 왼쪽 컵에만 넣지 않게)
    const anyOf = cup => { const list = same.get(cup).cups; return list[Math.floor(rnd() * list.length)]; };
    return [first, ...scored.filter(x => x !== first).slice(0, 4)].map(x => ({ type: 'place', n: x.m.n, cup: anyOf(x.m.cup) }));
  },
};
