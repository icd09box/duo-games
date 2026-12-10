// 장기 컴퓨터(보통): 시작 전 '차림 고르기'가 상대 몰래 동시에 고르는 단계라 perfect: false.
// 그래서 sim·state는 쓰지 않고, 사람과 같은 view(판·내 합법 수)로 판을 다시 세워 규칙 함수로 1~2수 앞을 본다.
// 수마다 점수 = 잡는 말 값 − 상대가 바로 잡아 갈 수 있는 손해(되잡기 고려) + 장군·외통 + 다음에 내가 잡을 거리 + 작은 자리 점수.
// 앞선 후보 몇 개는 '상대가 바로 외통을 둘 수 있는지'까지 보고 피한다. 내 궁이 장군이면 view의 합법 수가 이미 피하는 수뿐이다.
import { VALUE, SETUPS, pseudoTargets, attacked, inCheck, legalMoves } from '../games/janggi.js';

const ME = 0, OP = 1;
const ROWS = 10, COLS = 9;
const val = p => (p.p === 'gung' ? 100 : VALUE[p.p]);

function captures(board, cho, who) {
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const pc = board[r][c];
    if (!pc || pc.o !== who) continue;
    for (const [tr, tc] of pseudoTargets(board, cho, r, c)) {
      const t = board[tr][tc];
      if (t && t.o !== who && t.p !== 'gung') out.push({ fr: r, fc: c, tr, tc, a: pc, v: t });
    }
  }
  return out;
}

/** who가 지금 한 번 잡아서 얻을 수 있는 가장 큰 이득(되잡기를 빼고). 잡은 뒤 자기 궁이 장군이면 못 잡는 걸로 본다 */
function bestCapture(board, cho, who, list = null) {
  let best = 0;
  for (const x of list || captures(board, cho, who)) {
    if (val(x.v) <= best) continue;
    board[x.tr][x.tc] = x.a; board[x.fr][x.fc] = null;
    const illegal = inCheck(board, cho, who);
    const recap = !illegal && attacked(board, cho, x.tr, x.tc, 1 - who);
    board[x.fr][x.fc] = x.a; board[x.tr][x.tc] = x.v;
    if (illegal) continue;
    const net = val(x.v) - (recap ? val(x.a) : 0);
    if (net > best) best = net;
  }
  return best;
}

function apply(board, m) {
  const pc = board[m.fr][m.fc], cap = board[m.tr][m.tc];
  board[m.tr][m.tc] = pc; board[m.fr][m.fc] = null;
  return () => { board[m.fr][m.fc] = pc; board[m.tr][m.tc] = cap; };
}

/** who 차례에 바로 외통을 둘 수 있는 수가 있는지 */
function hasMateIn1(board, cho, who) {
  const s = { board, cho };
  for (const { from, to } of legalMoves(s, who)) for (const t of to) {
    const undo = apply(board, { fr: from[0], fc: from[1], tr: t[0], tc: t[1] });
    const mate = inCheck(board, cho, 1 - who) && !legalMoves(s, 1 - who).length;
    undo();
    if (mate) return true;
  }
  return false;
}

export default {
  perfect: false,
  pick(v, cands, { rnd }) {
    if (!v || v.over || !v.myTurn) return null;
    if (v.stage === 'setup') {
      if (v.myPick != null) return null;
      // 차림은 상대 것을 모르는 채로 고른다: 흔히 쓰는 '마상상마'(양귀마)·'상마마상'을 조금 더 자주
      const w = [1, 1, 1.6, 1.4], sum = w.reduce((a, b) => a + b, 0);
      let x = rnd() * sum, pick = 0;
      while (pick < SETUPS.length - 1 && x >= w[pick]) { x -= w[pick]; pick++; }
      return { type: 'setup', pick };
    }
    if (v.stage !== 'play' || !v.moves.length) return null;

    const cho = v.side === 'cho' ? ME : OP;
    const board = v.board.map(row => row.map(p => p && { o: p.mine ? ME : OP, p: p.p }));
    const late = v.ply > 120 && v.points.me > v.points.opp + 4;   // 많이 앞서면 궁을 몰아붙인다
    const scored = [];
    for (const { from, to } of v.moves) for (const t of to) {
      const m = { fr: from[0], fc: from[1], tr: t[0], tc: t[1] };
      const pc = board[m.fr][m.fc], cap = board[m.tr][m.tc];
      const undo = apply(board, m);
      let s = cap ? val(cap) * 10 : 0;
      const check = inCheck(board, cho, OP);
      let oppList = null;
      if (check) {
        // 장군: 상대 합법 수가 없으면 외통(이김)
        const lm = legalMoves({ board, cho }, OP);
        if (!lm.length) { undo(); return { type: 'move', from, to: t }; }
        oppList = [];
        for (const { from: f, to: ts } of lm) for (const [tr, tc] of ts) {
          const vic = board[tr][tc];
          if (vic && vic.o === ME) oppList.push({ fr: f[0], fc: f[1], tr, tc, a: board[f[0]][f[1]], v: vic });
        }
        s += late ? 4 : 2;
      }
      // 상대가 바로 잡아 갈 손해(되잡을 수 있으면 그만큼 뺌)
      s -= bestCapture(board, cho, OP, oppList) * 9;
      // 다음에 내가 잡을 거리(상대가 피할 수 있으니 조금만)
      s += bestCapture(board, cho, ME) * 1.5;
      // 자리 점수: 졸은 앞으로, 마·상·차·포는 뒷줄에서 나오기, 궁·사는 괜히 움직이지 않기
      const home = v.side === 'cho' ? 9 : 0;
      if (pc.p === 'jol' && m.tr !== m.fr) s += 0.6;
      if (['ma', 'sang', 'cha', 'po'].includes(pc.p) && m.fr === home && m.tr !== home) s += 0.8;
      if ((pc.p === 'gung' || pc.p === 'sa') && !v.myCheck) s -= 0.7;
      if (late) {
        // 상대 궁 가까이 가는 수에 가산
        const k = (() => { for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const x = board[r][c]; if (x && x.o === OP && x.p === 'gung') return [r, c]; } return null; })();
        if (k) s += (Math.abs(m.fr - k[0]) + Math.abs(m.fc - k[1]) - Math.abs(m.tr - k[0]) - Math.abs(m.tc - k[1])) * 0.3;
      }
      s += rnd() * 1.2;
      undo();
      scored.push({ m, s, from, to: t });
    }
    scored.sort((a, b) => b.s - a.s);
    // 앞선 후보 몇 개는 상대의 바로 외통을 확인하고 피한다
    for (const x of scored.slice(0, 4)) {
      const undo = apply(board, x.m);
      if (hasMateIn1(board, cho, OP)) x.s -= 1e5;
      undo();
    }
    scored.sort((a, b) => b.s - a.s);
    return scored.slice(0, 8).map(x => ({ type: 'move', from: x.from, to: x.to }));
  },
};
