// 점과 상자: 점 6×6(상자 5×5). 번갈아 아직 없는 선 하나를 긋는다.
// 선을 그어 상자의 네 변이 닫히면 그 상자를 가져가고 한 번 더 긋는다(한 선으로 두 상자도 가능).
// 상자 25개를 다 나누면 끝, 많이 가진 쪽 승(25개라 비김 없음). 숨긴 정보는 없다.
import { OK, err, other, isInt } from './util.js';

export const DOTS = 6, BOXES = DOTS - 1, LINES = 2 * DOTS * BOXES;   // 선 60개
export const NONE = -1;

// 선 자리: 가로선 hLines[r][c] = 점 (r,c)–(r,c+1) · r 0~5, c 0~4
//          세로선 vLines[r][c] = 점 (r,c)–(r+1,c) · r 0~4, c 0~5
// 값은 그은 사람 자리(0|1), 아직 없으면 -1. 상자 boxes[r][c] 값은 가져간 자리, 아직이면 -1.
const grid = (rows, cols, x) => Array.from({ length: rows }, () => Array(cols).fill(x));
const okLine = (d, r, c) => (d === 'h' ? isInt(r, 0, DOTS - 1) && isInt(c, 0, BOXES - 1)
  : d === 'v' ? isInt(r, 0, BOXES - 1) && isInt(c, 0, DOTS - 1) : false);
const lineAt = (st, d, r, c) => (d === 'h' ? st.hLines[r][c] : st.vLines[r][c]);

/** 상자 (r,c)의 네 변이 다 그어졌나. st는 상태나 view(둘 다 hLines·vLines를 가짐) */
export function closed(st, r, c) {
  return st.hLines[r][c] !== NONE && st.hLines[r + 1][c] !== NONE && st.vLines[r][c] !== NONE && st.vLines[r][c + 1] !== NONE;
}
/** 선 하나에 붙은 상자(1~2개) */
export function boxesBeside(d, r, c) {
  const out = [];
  if (d === 'h') { if (r > 0) out.push([r - 1, c]); if (r < BOXES) out.push([r, c]); }
  else { if (c > 0) out.push([r, c - 1]); if (c < BOXES) out.push([r, c]); }
  return out;
}
/** 아직 안 그은 선 목록 [{ d, r, c }] — 상태·view 둘 다 됨(화면과 테스트가 같이 쓴다) */
export function freeLines(st) {
  const out = [];
  st.hLines.forEach((row, r) => row.forEach((x, c) => { if (x === NONE) out.push({ d: 'h', r, c }); }));
  st.vLines.forEach((row, r) => row.forEach((x, c) => { if (x === NONE) out.push({ d: 'v', r, c }); }));
  return out;
}
/** 이 선을 그으면 닫히는 상자 수(0~2) — 아직 안 그은 선 기준 */
export function wouldClose(st, d, r, c) {
  return boxesBeside(d, r, c).filter(([y, x]) => {
    let sides = 0;
    for (const [dd, rr, cc] of [['h', y, x], ['h', y + 1, x], ['v', y, x], ['v', y, x + 1]]) if (lineAt(st, dd, rr, cc) !== NONE || (dd === d && rr === r && cc === c)) sides++;
    return sides === 4;
  }).length;
}

/** 맨 끝에서부터 같은 사람이 이어서 그은 선들(= 가장 최근 차례) */
function lastRun(moves) {
  if (!moves.length) return { seat: null, lines: [] };
  const seat = moves[moves.length - 1].seat, lines = [];
  for (let i = moves.length - 1; i >= 0 && moves[i].seat === seat; i--) lines.unshift(moves[i]);
  return { seat, lines };
}

export default {
  id: 'dots', title: '점과 상자', icon: '🔲', tagline: '선을 그어 네 변을 닫은 상자를 가져가는 땅따먹기', kind: '전략',
  rules: [
    `점 ${DOTS}×${DOTS}(상자 ${BOXES}×${BOXES}) 판에서 번갈아 이웃한 두 점 사이에 선을 하나씩 그어요.`,
    '선을 그어 상자의 네 변을 닫으면 그 상자를 가져가고 한 번 더 그어요. 선 하나로 상자 두 개를 한꺼번에 닫을 수도 있어요.',
    '상자를 닫지 못한 선을 그으면 차례가 상대에게 넘어가요.',
    `선 ${LINES}개를 다 그으면 끝나요. 상자를 더 많이 가진 쪽이 이겨요(${BOXES * BOXES}개라 비김이 없어요).`,
    '세 변이 그어진 상자는 다음 사람이 바로 가져가요. 상자의 셋째 변은 되도록 늦게 그으세요.',
  ],
  create(rng, first) {
    return {
      hLines: grid(DOTS, BOXES, NONE), vLines: grid(BOXES, DOTS, NONE), boxes: grid(BOXES, BOXES, NONE),
      score: [0, 0], turn: first === 1 ? 1 : 0, moves: [], over: false, winner: null,
    };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || a.type !== 'line') return err('그을 선을 골라 주세요.');
    const { d, r, c } = a;
    if (!okLine(d, r, c)) return err('판 안의 선 자리를 골라 주세요.');
    if (lineAt(s, d, r, c) !== NONE) return err('이미 그은 선이에요.');
    if (d === 'h') s.hLines[r][c] = seat; else s.vLines[r][c] = seat;
    const took = [];
    for (const [y, x] of boxesBeside(d, r, c)) {
      if (s.boxes[y][x] === NONE && closed(s, y, x)) { s.boxes[y][x] = seat; took.push([y, x]); }
    }
    const got = took.length;
    s.score[seat] += got;
    s.moves.push({ seat, d, r, c, took });
    if (s.score[0] + s.score[1] === BOXES * BOXES) {
      s.over = true; s.winner = s.score[0] > s.score[1] ? 0 : 1;   // 25개라 같을 수 없음
    } else if (!got) s.turn = other(seat);                        // 닫았으면 같은 사람이 한 번 더
    return OK;
  },
  view(s, seat) {
    const op = other(seat), last = s.moves[s.moves.length - 1] || null, run = lastRun(s.moves);
    return {
      dots: DOTS, size: BOXES,
      hLines: s.hLines.map(row => row.slice()),   // 그은 사람 자리 · -1 = 아직
      vLines: s.vLines.map(row => row.slice()),
      boxes: s.boxes.map(row => row.slice()),     // 가져간 자리 · -1 = 아직
      myBoxes: s.score[seat], oppBoxes: s.score[op],
      linesLeft: LINES - s.moves.length,
      last: last && { d: last.d, r: last.r, c: last.c, mine: last.seat === seat, got: last.took.length },
      // 가장 최근 차례에 이어서 그은 선들과 그 선으로 닫은 상자(상대가 연달아 가져간 길이 보이게)
      recent: run.lines.map(m => ({ d: m.d, r: m.r, c: m.c, took: m.took.map(b => b.slice()) })),
      recentMine: run.seat == null ? null : run.seat === seat,
      again: !s.over && !!last && last.took.length > 0,     // 차례인 사람이 방금 상자를 닫아 한 번 더 긋는 중
      myTurn: !s.over && s.turn === seat, over: s.over,
      iWon: s.over ? s.winner === seat : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: s.score.slice(), unit: '상자', reason: '상자를 다 나눴어요' };
  },
};
