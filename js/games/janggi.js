// 장기: 9×10 정식 장기. 초(create의 first)는 아래에서 먼저 두고, 한은 위에서 후수로 둔다.
// 좌표는 [행, 열], 0행이 맨 위(한 쪽), 9행이 맨 아래(초 쪽). 말은 선이 만나는 점에 선다.
// 시작 전 '차림 고르기'(동시 행동): 각자 마·상 배치 4가지 중 하나를 몰래 고른다. 상대 것은 둘 다 고를 때까지 숨긴다.
// 말 키: gung(궁) · sa(사) · cha(차) · po(포) · ma(마) · sang(상) · jol(졸/병).
// 궁성 = 3~5열 × (0~2행 | 7~9행). 궁성 대각선 = 네 모서리와 가운데를 잇는 두 선(모서리 ↔ 가운데로만 오간다).
// 자기 궁을 장군 상태로 두는 수는 둘 수 없다(합법 수만). 차례인 쪽이 둘 수 있는 수가 없으면 그쪽이 진다.
// 빅장(두 궁이 사이에 아무것도 없이 마주 봄)은 특별 처리 없이 허용한다. 200수가 지나면 남은 말 점수로 가린다.
import { OK, err, other, isInt } from './util.js';

export const ROWS = 10, COLS = 9, MAX_PLY = 200;
/** 200수가 지났을 때 남은 말 점수(궁은 0). 한에는 덤 1.5 */
export const VALUE = { cha: 13, po: 7, ma: 5, sang: 3, sa: 3, jol: 2, gung: 0 };
export const HAN_BONUS = 1.5;
/** 차림 4가지. 글자 순서 = 그 편 사람이 자기 자리에서 볼 때 왼쪽부터 */
export const SETUPS = ['마상마상', '상마상마', '마상상마', '상마마상'];
/** 차림이 들어가는 칸(그 편 사람 기준 왼쪽부터). 한은 위에서 아래를 보므로 오른쪽 끝 열이 그 사람의 왼쪽 */
export const SLOTS = { cho: [[9, 1], [9, 2], [9, 6], [9, 7]], han: [[0, 7], [0, 6], [0, 2], [0, 1]] };

const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const LINES = [...ORTH.map(d => [...d, false]), ...DIAG.map(d => [...d, true])];   // [행, 열, 궁성 대각선인지]

const inBoard = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const cellArg = x => (Array.isArray(x) && x.length === 2 && isInt(x[0], 0, ROWS - 1) && isInt(x[1], 0, COLS - 1) ? [x[0], x[1]] : null);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** 자리 → 편('cho' 아래 | 'han' 위) */
export const sideOf = (cho, seat) => (seat === cho ? 'cho' : 'han');
/** 그 편이 앞으로 가는 행 방향(초는 위로 -1, 한은 아래로 +1) */
const fwdOf = side => (side === 'cho' ? -1 : 1);
/** 그 편 궁성의 맨 윗행 */
const homeTop = side => (side === 'cho' ? 7 : 0);
/** 그 점이 든 궁성의 맨 윗행(0 또는 7). 궁성 밖이면 -1 */
export function palaceTop(r, c) {
  if (!inBoard(r, c) || c < 3 || c > 5) return -1;
  return r <= 2 ? 0 : r >= 7 ? 7 : -1;
}
/** 궁성 대각선 위의 점(네 모서리 + 가운데)인지 */
const onDiag = (r, c) => { const t = palaceTop(r, c); return t >= 0 && (r - t + c - 3) % 2 === 0; };
/** (r,c)에서 (dr,dc) 대각선으로 한 칸 갈 수 있는지: 궁성 대각선 위에서, 같은 궁성 안으로만 */
const diagOk = (r, c, dr, dc) => onDiag(r, c) && palaceTop(r + dr, c + dc) === palaceTop(r, c);

/** (r,c)에서 한 방향으로 늘어선 점들(판 끝이나, 대각선이면 궁성 대각선 끝까지). 출발점은 빼고 */
function ray(r, c, dr, dc, diag) {
  const out = [];
  for (let cr = r, cc = c; ;) {
    if (diag && !diagOk(cr, cc, dr, dc)) break;
    cr += dr; cc += dc;
    if (!inBoard(cr, cc)) break;
    out.push([cr, cc]);
  }
  return out;
}

/** 처음 판(마·상 자리는 비움). 초 = cho 자리 */
function baseBoard(cho) {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const put = (r, c, o, p) => { b[r][c] = { o, p }; };
  for (const [o, back, gung, po, jol] of [[cho, 9, 8, 7, 6], [other(cho), 0, 1, 2, 3]]) {
    put(back, 0, o, 'cha'); put(back, 8, o, 'cha'); put(back, 3, o, 'sa'); put(back, 5, o, 'sa');
    put(gung, 4, o, 'gung'); put(po, 1, o, 'po'); put(po, 7, o, 'po');
    for (const c of [0, 2, 4, 6, 8]) put(jol, c, o, 'jol');
  }
  return b;
}
/** 그 편의 차림 번호대로 마·상 칸 목록: [{ r, c, p }] (화면 미리보기에도 씀) */
export function setupPieces(side, pick) {
  return SLOTS[side].map(([r, c], i) => ({ r, c, p: SETUPS[pick][i] === '마' ? 'ma' : 'sang' }));
}

/** 말 규칙만 따진 갈 수 있는 점(장군 여부는 안 봄). board[r][c]의 말 기준 */
export function pseudoTargets(board, cho, r, c) {
  const pc = board[r][c]; if (!pc) return [];
  const me = pc.o, side = sideOf(cho, me), out = [];
  const free = (nr, nc) => inBoard(nr, nc) && !(board[nr][nc] && board[nr][nc].o === me);
  const empty = (nr, nc) => inBoard(nr, nc) && !board[nr][nc];
  switch (pc.p) {
    case 'gung': case 'sa': {
      // 내 궁성 안에서 선 따라 한 칸(궁성 대각선 포함)
      const top = homeTop(side);
      for (const [dr, dc, diag] of LINES) {
        const nr = r + dr, nc = c + dc;
        if (palaceTop(nr, nc) !== top || (diag && !diagOk(r, c, dr, dc))) continue;
        if (free(nr, nc)) out.push([nr, nc]);
      }
      break;
    }
    case 'cha':
      // 곧은 줄(+궁성 대각선)로 막힐 때까지, 처음 만난 상대 말은 잡기
      for (const [dr, dc, diag] of LINES) {
        for (const [nr, nc] of ray(r, c, dr, dc, diag)) {
          const t = board[nr][nc];
          if (!t) { out.push([nr, nc]); continue; }
          if (t.o !== me) out.push([nr, nc]);
          break;
        }
      }
      break;
    case 'po':
      // 말 하나(포 아님)를 넘어야만 간다. 넘은 뒤 빈 점은 다 갈 수 있고, 처음 만난 상대 말은 포가 아니면 잡기
      for (const [dr, dc, diag] of LINES) {
        let screen = false;
        for (const [nr, nc] of ray(r, c, dr, dc, diag)) {
          const t = board[nr][nc];
          if (!screen) { if (t) { if (t.p === 'po') break; screen = true; } continue; }
          if (!t) { out.push([nr, nc]); continue; }
          if (t.o !== me && t.p !== 'po') out.push([nr, nc]);
          break;
        }
      }
      break;
    case 'ma':
      // 곧게 한 칸(비어 있어야) + 바깥쪽 비스듬히 한 칸
      for (const [dr, dc] of ORTH) {
        const mr = r + dr, mc = c + dc;
        if (!empty(mr, mc)) continue;
        for (const k of [1, -1]) {
          const nr = mr + dr + dc * k, nc = mc + dc + dr * k;
          if (free(nr, nc)) out.push([nr, nc]);
        }
      }
      break;
    case 'sang':
      // 곧게 한 칸 + 바깥쪽 비스듬히 두 칸. 지나는 두 점이 비어 있어야
      for (const [dr, dc] of ORTH) {
        const m1r = r + dr, m1c = c + dc;
        if (!empty(m1r, m1c)) continue;
        for (const k of [1, -1]) {
          const sr = dr + dc * k, sc = dc + dr * k;
          const m2r = m1r + sr, m2c = m1c + sc;
          if (!empty(m2r, m2c)) continue;
          if (free(m2r + sr, m2c + sc)) out.push([m2r + sr, m2c + sc]);
        }
      }
      break;
    case 'jol': {
      // 앞·옆 한 칸. 상대 궁성 안에서는 궁성 대각선을 따라 앞 대각선도
      const f = fwdOf(side);
      for (const [dr, dc] of [[f, 0], [0, -1], [0, 1]]) if (free(r + dr, c + dc)) out.push([r + dr, c + dc]);
      if (palaceTop(r, c) === homeTop(side === 'cho' ? 'han' : 'cho')) {
        for (const dc of [-1, 1]) if (diagOk(r, c, f, dc) && free(r + f, c + dc)) out.push([r + f, c + dc]);
      }
      break;
    }
  }
  return out;
}

/** by 자리의 말이 (r,c)를 잡을 수 있는지(그 점에서 거꾸로 훑어 본다) */
export function attacked(board, cho, r, c, by) {
  const at = (rr, cc) => (inBoard(rr, cc) ? board[rr][cc] : null);
  const is = (p, kind) => !!p && p.o === by && p.p === kind;
  const target = board[r][c];
  // 차·포: 곧은 줄과 궁성 대각선
  for (const [dr, dc, diag] of LINES) {
    let screen = false;
    for (const [rr, cc] of ray(r, c, dr, dc, diag)) {
      const p = board[rr][cc]; if (!p) continue;
      if (!screen) { if (is(p, 'cha')) return true; if (p.p === 'po') break; screen = true; continue; }
      if (is(p, 'po') && !(target && target.p === 'po')) return true;
      break;
    }
  }
  for (const [dr, dc] of ORTH) {
    for (const k of [1, -1]) {
      const sr = dr + dc * k, sc = dc + dr * k;   // 비스듬히 가는 한 칸
      // 마: H → H+(dr,dc) → +(sr,sc) = (r,c)
      const hr = r - dr - sr, hc = c - dc - sc;
      if (is(at(hr, hc), 'ma') && !at(hr + dr, hc + dc)) return true;
      // 상: H → +(dr,dc) → +(sr,sc) → +(sr,sc) = (r,c)
      const er = r - dr - 2 * sr, ec = c - dc - 2 * sc;
      if (is(at(er, ec), 'sang') && !at(er + dr, ec + dc) && !at(er + dr + sr, ec + dc + sc)) return true;
    }
  }
  // 졸·병
  const bySide = sideOf(cho, by), f = fwdOf(bySide);
  if (is(at(r - f, c), 'jol') || is(at(r, c - 1), 'jol') || is(at(r, c + 1), 'jol')) return true;
  for (const dc of [-1, 1]) {
    const jr = r - f, jc = c - dc;
    if (is(at(jr, jc), 'jol') && palaceTop(jr, jc) === homeTop(bySide === 'cho' ? 'han' : 'cho') && diagOk(jr, jc, f, dc)) return true;
  }
  // 궁·사: 자기 궁성 안에서만
  if (palaceTop(r, c) === homeTop(bySide)) {
    for (const [dr, dc, diag] of LINES) {
      const nr = r - dr, nc = c - dc;
      const p = at(nr, nc);
      if (!(is(p, 'gung') || is(p, 'sa'))) continue;
      if (!diag || diagOk(nr, nc, dr, dc)) return true;
    }
  }
  return false;
}

export function kingAt(board, seat) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const p = board[r][c]; if (p && p.o === seat && p.p === 'gung') return [r, c]; }
  return null;
}
/** seat의 궁이 지금 장군 상태인지 */
export function inCheck(board, cho, seat) {
  const k = kingAt(board, seat);
  return !!k && attacked(board, cho, k[0], k[1], other(seat));
}
/** (r,c) 말의 합법 목적지(두고 나서 내 궁이 장군이 아닌 곳만) */
function legalTargets(s, r, c) {
  const b = s.board, pc = b[r][c];
  return pseudoTargets(b, s.cho, r, c).filter(([nr, nc]) => {
    const cap = b[nr][nc];
    b[nr][nc] = pc; b[r][c] = null;
    const bad = inCheck(b, s.cho, pc.o);
    b[r][c] = pc; b[nr][nc] = cap;
    return !bad;
  });
}
/** 그 자리가 지금 둘 수 있는 수: [{ from:[r,c], to:[[r,c],…] }] */
export function legalMoves(s, seat) {
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (s.board[r][c]?.o !== seat) continue;
    const to = legalTargets(s, r, c);
    if (to.length) out.push({ from: [r, c], to });
  }
  return out;
}
/** 남은 말 점수(한은 덤 포함) */
export function points(s, seat) {
  let n = sideOf(s.cho, seat) === 'han' ? HAN_BONUS : 0;
  for (const row of s.board) for (const p of row) if (p && p.o === seat) n += VALUE[p.p];
  return n;
}

function end(s, winner, reason) { s.over = true; s.winner = winner; s.reason = reason; s.turn = null; }

export default {
  id: 'janggi', title: '장기', icon: '🏯', tagline: '초와 한이 궁을 지키며 겨루는 9×10 장기', kind: '전략',
  rules: [
    '9×10 판 장기예요. 초가 아래에서 먼저 두고, 한은 위에서 둬요. 시작 전에 둘이 동시에 마·상 차림을 골라요(상대 것은 둘 다 고른 뒤 보여요).',
    '궁·사는 궁성 안에서 선 따라 한 칸, 차는 곧게 멀리 가요. 궁성 안에서는 대각선 선도 길이에요.',
    '포는 말 하나를 넘어서만 가고 잡아요. 포는 넘지도 잡지도 못해요.',
    '마는 곧게 한 칸 + 비스듬히 한 칸, 상은 곧게 한 칸 + 비스듬히 두 칸이에요. 가는 길이 막히면 못 가요. 졸·병은 앞이나 옆으로 한 칸(상대 궁성에선 앞 대각선도)이에요.',
    '내 궁이 잡힐 수 있게 되는 수는 둘 수 없어요. 차례인데 둘 수 있는 수가 없으면(외통) 져요.',
    `두 사람 합쳐 ${MAX_PLY}수가 지나면 남은 말 점수로 가려요(차13·포7·마5·상3·사3·졸2, 한은 덤 1.5).`,
  ],
  create(rng, first) {
    return {
      cho: first, stage: 'setup', picks: [null, null],
      board: baseBoard(first), turn: null, ply: 0, caps: [[], []],
      last: null, over: false, winner: null, reason: null, score: null,
    };
  },
  act(s, seat, a) {
    if (s.over) return err('게임이 끝났어요.');
    if (!a || typeof a !== 'object') return err('잘못된 요청');
    if (s.stage === 'setup') {
      if (a.type !== 'setup') return err('먼저 마·상 차림을 골라 주세요.');
      if (!isInt(a.pick, 0, SETUPS.length - 1)) return err('차림을 골라 주세요.');
      if (s.picks[seat] !== null) return err('이미 차림을 골랐어요.');
      s.picks[seat] = a.pick;
      if (s.picks[0] !== null && s.picks[1] !== null) {
        for (const o of [0, 1]) for (const { r, c, p } of setupPieces(sideOf(s.cho, o), s.picks[o])) s.board[r][c] = { o, p };
        s.stage = 'play'; s.turn = s.cho;
      }
      return OK;
    }
    if (a.type !== 'move') return err('말을 움직여 주세요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    const f = cellArg(a.from), t = cellArg(a.to);
    if (!f || !t) return err('움직일 말과 갈 곳을 골라 주세요.');
    const pc = s.board[f[0]][f[1]];
    if (!pc || pc.o !== seat) return err('내 말을 골라 주세요.');
    if (!pseudoTargets(s.board, s.cho, f[0], f[1]).some(x => same(x, t))) return err('그 말은 거기로 못 가요.');
    if (!legalTargets(s, f[0], f[1]).some(x => same(x, t))) return err('그렇게 두면 내 궁이 잡혀요(장군).');
    const cap = s.board[t[0]][t[1]];
    s.board[t[0]][t[1]] = pc; s.board[f[0]][f[1]] = null;
    if (cap) s.caps[seat].push(cap.p);
    s.ply++;
    const op = other(seat), check = inCheck(s.board, s.cho, op);
    s.last = { seat, from: f, to: t, p: pc.p, cap: cap ? cap.p : null, check };
    s.turn = op;
    if (!legalMoves(s, op).length) end(s, seat, check ? '외통이에요. 궁이 피할 곳이 없어요.' : '둘 수 있는 수가 없어서 끝났어요.');
    else if (s.ply >= MAX_PLY) {
      s.score = [points(s, 0), points(s, 1)];
      end(s, s.score[0] === s.score[1] ? -1 : s.score[0] > s.score[1] ? 0 : 1, `${MAX_PLY}수가 지나 남은 말 점수로 가렸어요(한 덤 ${HAN_BONUS}).`);
    }
    return OK;
  },
  view(s, seat) {
    const op = other(seat), side = sideOf(s.cho, seat), play = s.stage === 'play';
    const my = !s.over && (play ? s.turn === seat : s.picks[seat] === null);
    const both = s.picks[0] !== null && s.picks[1] !== null;
    return {
      over: s.over, myTurn: my, stage: s.stage,
      side, flip: side === 'han',                        // 한이면 판을 180도 돌려 내 쪽이 아래로
      myPick: s.picks[seat], oppPicked: s.picks[op] !== null,
      oppPick: both ? s.picks[op] : null,                // 둘 다 고르기 전엔 숨김
      board: s.board.map(row => row.map(p => p && { p: p.p, mine: p.o === seat })),
      moves: my && play ? legalMoves(s, seat) : [],      // 지금 움직일 수 있는 말과 갈 곳
      myCheck: play && inCheck(s.board, s.cho, seat), oppCheck: play && inCheck(s.board, s.cho, op),
      last: s.last && { from: s.last.from, to: s.last.to, p: s.last.p, cap: s.last.cap, check: s.last.check, mine: s.last.seat === seat },
      myCaps: s.caps[seat].slice(), oppCaps: s.caps[op].slice(),   // 내가 잡은 말 / 상대가 잡은 말
      points: { me: points(s, seat), opp: points(s, op) },
      ply: s.ply, maxPly: MAX_PLY,
      winner: s.over ? s.winner : null, reason: s.over ? s.reason : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return s.score ? { winner: s.winner, score: s.score, unit: '점', reason: s.reason } : { winner: s.winner, reason: s.reason };
  },
};
