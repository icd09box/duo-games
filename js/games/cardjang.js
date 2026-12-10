// 이동 카드 장기: 5×5 판, 각자 왕 1 + 졸 3. 말은 종류와 상관없이 모두 같은 이동 카드로 움직인다.
// 좌표는 [행, 열], 0행이 맨 위. 자리 0은 아래(4행)에서 위로, 자리 1은 위(0행)에서 아래로 둔다.
// 카드 이동은 [앞, 오른쪽] — 그 카드를 낸 사람 기준(앞 = 상대 쪽). 자리 1에게는 판에서 뒤집혀 적용된다.
// 각자 같은 구성의 카드 10장(모양 10가지 한 장씩)을 섞어 덱으로 쓰고, 손패 3장은 상대에게 숨긴다(장수만 보임).
// 낸 카드는 공개된 버린 더미로 간다. 덱이 빈 채로 뽑아야 하면 그때 버린 더미를 섞어 덱으로 만든다.
import { OK, err, other, isInt, shuffle } from './util.js';

export const N = 5, HAND = 3, MAX_PLY = 80;
export const PIECE_NAMES = { king: '왕', pawn: '졸' };
/**
 * 카드 10종. moves = [앞, 오른쪽] 칸 수(낸 사람 기준). 모두 좌우 대칭, 최대 2칸.
 * 앞으로만 가는 카드는 뛰어넘기 하나, 뒤로만 가는 카드는 뒷걸음 하나, 옆으로만 가는 카드는 옆걸음 하나.
 * 어느 카드도 다른 카드의 이동을 통째로 품지 않게(부분집합 없음) 짰다.
 */
export const CARDS = {
  updown: { name: '앞뒤', moves: [[1, 0], [-1, 0]] },
  slant: { name: '비스듬', moves: [[1, -1], [1, 1], [-1, 0]] },
  cross: { name: '가위표', moves: [[1, -1], [1, 1], [-1, -1], [-1, 1]] },
  fork: { name: '세 갈래', moves: [[1, 0], [0, -1], [0, 1]] },
  side: { name: '옆걸음', moves: [[0, -2], [0, -1], [0, 1], [0, 2]] },
  hat: { name: '삿갓', moves: [[1, 0], [-1, -1], [-1, 1]] },
  leap: { name: '뛰어넘기', moves: [[2, -1], [2, 1]] },
  far: { name: '큰 비스듬', moves: [[2, -2], [2, 2], [-1, 0]] },
  back: { name: '뒷걸음', moves: [[-1, -1], [-1, 0], [-1, 1]] },
  wing: { name: '날개', moves: [[1, -2], [1, 2], [-1, 0]] },
};
export const CARD_IDS = Object.keys(CARDS);

const fwd = seat => (seat === 0 ? -1 : 1);
/** 그 자리 왕이 처음 서는 칸(상대 왕이 여기 들어오면 상대가 이김) */
export const homeCell = seat => (seat === 0 ? [N - 1, 2] : [0, 2]);
const inBoard = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
const cellArg = x => (Array.isArray(x) && x.length === 2 && isInt(x[0], 0, N - 1) && isInt(x[1], 0, N - 1) ? [x[0], x[1]] : null);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** seat가 카드 id로 [r,c]의 말을 옮길 수 있는 칸(판 밖·내 말 칸 제외, 가는 길의 말은 건너뜀) */
export function cardTargets(board, seat, id, [r, c]) {
  const f = fwd(seat), out = [];
  for (const [a, b] of CARDS[id].moves) {
    const nr = r + a * f, nc = c - b * f;
    if (!inBoard(nr, nc)) continue;
    const t = board[nr][nc];
    if (t && t.o === seat) continue;
    out.push([nr, nc]);
  }
  return out;
}
/** 그 자리가 지금 둘 수 있는 수: [{ card, from:[r,c], to:[[r,c],…] }] (손패 순서 → 말 순서) */
export function legalMoves(s, seat) {
  const out = [];
  for (const id of s.hands[seat]) {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (s.board[r][c]?.o !== seat) continue;
      const to = cardTargets(s.board, seat, id, [r, c]);
      if (to.length) out.push({ card: id, from: [r, c], to });
    }
  }
  return out;
}

function end(s, winner, reason) { s.over = true; s.winner = winner; s.reason = reason; s.turn = null; }

/** 손패에서 카드를 내 버린 더미로 보내고 한 장 뽑는다. 덱이 비어 있으면 버린 더미를 섞어 덱으로. 섞었으면 true */
function playCard(s, seat, id, rng) {
  const hand = s.hands[seat];
  hand.splice(hand.indexOf(id), 1);
  s.discards[seat].push(id);
  let shuffled = false;
  if (!s.decks[seat].length) {
    // 무작위는 받은 rng만 쓴다(없으면 섞지 않고 그대로)
    s.decks[seat] = typeof rng === 'function' ? shuffle(s.discards[seat], rng) : s.discards[seat].slice();
    s.discards[seat] = [];
    shuffled = true;
  }
  const drawn = s.decks[seat].pop();
  hand.push(drawn);
  s.drew[seat] = drawn;
  return shuffled;
}

export default {
  id: 'cardjang', title: '이동 카드 장기', icon: '♟️', tagline: '카드를 내서 말을 옮기는 5×5 장기. 상대 손패를 세어 보세요', kind: '전략',
  rules: [
    '5×5 판에서 각자 왕 1·졸 3으로 해요. 왕과 졸은 똑같이 움직이고, 왕만 잡히면 안 돼요.',
    '둘 다 같은 이동 카드 10장(모양 10가지)을 각자 섞어 3장씩 들어요. 손패는 상대에게 장수만 보여요.',
    '내 차례엔 카드 한 장을 내고 그 그림대로 내 말 하나를 옮겨요(가운데 = 말, 점 = 갈 곳, 위 = 앞). 가는 길의 말은 건너뛰고, 상대 말 칸이면 잡아요.',
    '낸 카드는 모두가 보는 버린 더미로 가고 덱에서 한 장 뽑아요. 덱이 비면 버린 더미를 섞어 다시 써요.',
    '어떤 카드로도 못 움직일 때만, 카드 한 장을 버리고 한 장 뽑는 것으로 차례를 넘겨요.',
    `상대 왕을 잡거나 내 왕이 상대 왕의 처음 칸(★)에 들어가면 이겨요. 두 사람 합쳐 ${MAX_PLY}수가 지나면 비겨요.`,
  ],
  create(rng, first) {
    const board = Array.from({ length: N }, () => Array(N).fill(null));
    for (const seat of [0, 1]) {
      const [back, mid] = homeCell(seat), front = back + fwd(seat);
      board[back][mid] = { o: seat, k: 'king' };
      board[back][mid - 1] = { o: seat, k: 'pawn' };
      board[back][mid + 1] = { o: seat, k: 'pawn' };
      board[front][mid] = { o: seat, k: 'pawn' };
    }
    const decks = [0, 1].map(() => shuffle(CARD_IDS, rng));
    const hands = decks.map(d => d.splice(d.length - HAND, HAND));
    return {
      board, hands, decks, discards: [[], []],
      drew: [null, null],          // 자리마다 마지막으로 뽑은 카드(자기 화면에만)
      played: [[], []],            // 자리마다 낸 카드 기록 { card, pass, shuffled }
      turn: first, ply: 0, over: false, winner: null, reason: null, last: null,
    };
  },
  act(s, seat, a, rng) {
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (!a || typeof a !== 'object') return err('잘못된 요청');
    if (a.type !== 'move' && a.type !== 'pass') return err('카드를 내서 말을 움직여 주세요.');
    if (typeof a.card !== 'string' || !Object.hasOwn(CARDS, a.card)) return err('낼 카드를 골라 주세요.');
    if (!s.hands[seat].includes(a.card)) return err('손에 없는 카드예요.');
    const op = other(seat);
    if (a.type === 'pass') {
      if (legalMoves(s, seat).length) return err('움직일 수 있는 카드가 있으면 버릴 수 없어요.');
      const shuffled = playCard(s, seat, a.card, rng);
      s.played[seat].push({ card: a.card, pass: true, shuffled });
      s.last = { seat, card: a.card, pass: true, from: null, to: null, piece: null, cap: null };
      s.ply++;
      if (s.ply >= MAX_PLY) end(s, -1, `${MAX_PLY}수가 지나 비겼어요.`);
      else s.turn = op;
      return OK;
    }
    const f = cellArg(a.from), t = cellArg(a.to);
    if (!f || !t) return err('움직일 말과 갈 칸을 골라 주세요.');
    const pc = s.board[f[0]][f[1]];
    if (!pc || pc.o !== seat) return err('내 말을 골라 주세요.');
    if (!cardTargets(s.board, seat, a.card, f).some(x => same(x, t))) return err('그 카드로는 그 칸에 못 가요.');
    const cap = s.board[t[0]][t[1]];
    s.board[t[0]][t[1]] = pc; s.board[f[0]][f[1]] = null;
    const shuffled = playCard(s, seat, a.card, rng);
    s.played[seat].push({ card: a.card, pass: false, shuffled });
    s.last = { seat, card: a.card, pass: false, from: f, to: t, piece: pc.k, cap: cap ? cap.k : null };
    s.ply++;
    if (cap && cap.k === 'king') end(s, seat, '왕을 잡아서 끝났어요.');
    else if (pc.k === 'king' && same(t, homeCell(op))) end(s, seat, '왕이 상대 왕의 처음 칸에 들어가서 끝났어요.');
    else if (s.ply >= MAX_PLY) end(s, -1, `${MAX_PLY}수가 지나 비겼어요.`);
    else s.turn = op;
    return OK;
  },
  view(s, seat) {
    const op = other(seat), my = !s.over && s.turn === seat;
    const moves = my ? legalMoves(s, seat) : [];
    const rec = list => list.map(p => ({ card: p.card, pass: p.pass, shuffled: p.shuffled }));
    return {
      over: s.over, myTurn: my,
      flip: seat === 1,                                  // 화면에서 판을 180도 돌려 내 쪽이 아래로
      board: s.board.map(row => row.map(p => p && { k: p.k, mine: p.o === seat })),
      hand: s.hands[seat].slice(),                       // 내 손패(카드 id, 모양은 CARDS)
      myDrew: s.drew[seat],                              // 내가 마지막으로 뽑은 카드
      oppHandCount: s.hands[op].length,
      oppHand: s.over ? s.hands[op].slice() : null,      // 끝나면 공개
      myDeck: s.decks[seat].length, oppDeck: s.decks[op].length,
      myDiscard: s.discards[seat].slice(), oppDiscard: s.discards[op].slice(),
      oppPool: CARD_IDS.filter(id => !s.discards[op].includes(id)),   // 상대 손패·덱에 있는 카드(= 10종 − 상대 버린 더미)
      myPlayed: rec(s.played[seat]), oppPlayed: rec(s.played[op]),
      moves,                                             // 지금 둘 수 있는 수 [{ card, from, to:[…] }]
      canPass: my && !moves.length,                      // 어떤 카드로도 못 움직임 → 한 장 버리고 넘기기
      goal: homeCell(op), oppGoal: homeCell(seat),       // 내 왕이 들어가면 이기는 칸 / 상대 왕이 노리는 칸
      last: s.last && { card: s.last.card, pass: s.last.pass, from: s.last.from, to: s.last.to, piece: s.last.piece, cap: s.last.cap, mine: s.last.seat === seat },
      ply: s.ply, maxPly: MAX_PLY,
      winner: s.over ? s.winner : null, reason: s.over ? s.reason : null,
    };
  },
  result(s) { return s.over ? { winner: s.winner, reason: s.reason } : null; },
};
