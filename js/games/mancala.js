// 만칼라: 각자 구멍 6개 + 창고 1개, 구멍마다 씨앗 4개(모두 48개).
// 판은 길이 14 배열: 0~5 자리0 구멍(자리0 기준 왼→오), 6 자리0 창고, 7~12 자리1 구멍(자리1 기준 왼→오), 13 자리1 창고.
// 뿌리기는 번호가 커지는 쪽(시계 반대 방향)으로 한 칸에 하나씩, 상대 창고는 건너뛴다. i 구멍의 맞은편은 12 - i.
import { OK, err, other, isInt } from './util.js';

export const PITS = 6, SEEDS = 4, MAX_MOVES = 200;
export const storeOf = seat => seat * 7 + 6;
const baseOf = seat => seat * 7;
const sideSum = (b, seat) => b.slice(baseOf(seat), baseOf(seat) + PITS).reduce((x, y) => x + y, 0);

/**
 * seat가 자기 pit(0~5, 자기 기준 왼쪽부터) 구멍을 뿌린 결과(원래 판은 안 바꾼다).
 * 돌린 판(내 구멍 0~5·내 창고 6·상대 구멍 7~12·상대 창고 13)에 seat 0으로 부르면 화면 미리보기에도 쓸 수 있다.
 * → { board, from, path(씨앗이 떨어진 칸 순서), last, again(창고에 끝나 한 번 더), capture: { at, opp, n(가져온 상대 씨앗) } | null }
 */
export function sow(board, seat, pit) {
  const b = board.slice(), base = baseOf(seat), store = storeOf(seat), oppStore = storeOf(other(seat));
  const from = base + pit, path = [];
  let n = b[from], pos = from;
  b[from] = 0;
  while (n > 0) {
    pos = (pos + 1) % 14;
    if (pos === oppStore) continue;
    b[pos]++; n--; path.push(pos);
  }
  const again = pos === store;
  let capture = null;
  // 내 쪽 빈 구멍에 끝남(떨어진 뒤 1개) + 맞은편에 씨앗이 있으면 둘 다 내 창고로
  if (!again && pos >= base && pos < base + PITS && b[pos] === 1 && b[12 - pos] > 0) {
    capture = { at: pos, opp: 12 - pos, n: b[12 - pos] };
    b[store] += b[12 - pos] + 1; b[pos] = 0; b[12 - pos] = 0;
  }
  return { board: b, from, path, last: pos, again, capture };
}

function finish(s, reason, winner) {
  s.over = true; s.reason = reason;
  // 창고에 끝났어도 게임이 끝났으면 한 번 더는 없던 일
  if (s.last) s.last.again = false;
  if (s.log.length) s.log[s.log.length - 1].again = false;
  s.winner = winner !== undefined ? winner : s.board[6] === s.board[13] ? -1 : s.board[6] > s.board[13] ? 0 : 1;
}

export default {
  id: 'mancala', title: '만칼라', icon: '🫘', tagline: '씨앗을 뿌려 내 창고에 더 많이 모으기', kind: '전략',
  rules: [
    `각자 아래 줄 구멍 ${PITS}개와 오른쪽 끝 창고 1개를 가져요. 구멍마다 씨앗 ${SEEDS}개로 시작해요.`,
    '내 구멍 하나를 골라 씨앗을 모두 들고, 시계 반대 방향으로 한 칸에 하나씩 뿌려요. 내 창고엔 넣고 상대 창고는 건너뛰어요.',
    '마지막 씨앗이 내 창고에 들어가면 한 번 더 해요.',
    '마지막 씨앗이 내 쪽 빈 구멍에 떨어지고 맞은편 상대 구멍에 씨앗이 있으면, 둘 다 내 창고로 가져와요.',
    '어느 한쪽 구멍 6개가 모두 비면 끝나요. 남은 씨앗은 그 구멍 주인의 창고로 가요. 창고에 많이 모은 쪽이 이기고, 같으면 비겨요.',
    `둘이 합쳐 ${MAX_MOVES}번 뿌려도 안 끝나면 비겨요.`,
  ],
  create(rng, first) {
    const board = Array(14).fill(SEEDS);
    board[6] = 0; board[13] = 0;
    return { board, turn: first === 1 ? 1 : 0, moves: 0, last: null, log: [], sweep: null, over: false, winner: null, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (a.type !== 'sow') return err('알 수 없는 행동이에요.');
    if (seat !== s.turn) return err('상대 차례예요.');
    if (!isInt(a.pit, 0, PITS - 1)) return err('내 구멍을 골라 주세요.');
    if (!s.board[baseOf(seat) + a.pit]) return err('씨앗이 있는 구멍을 골라 주세요.');
    const seeds = s.board[baseOf(seat) + a.pit];
    const r = sow(s.board, seat, a.pit);
    s.board = r.board; s.moves++;
    s.last = { seat, from: r.from, path: r.path, again: r.again, capture: r.capture };
    s.log.push({ n: s.moves, seat, pit: a.pit, seeds, again: r.again, captured: r.capture ? r.capture.n : 0 });
    // 한쪽 구멍이 다 비면 끝: 남은 씨앗은 그 구멍 주인 창고로
    const left = [sideSum(s.board, 0), sideSum(s.board, 1)];
    if (!left[0] || !left[1]) {
      for (const p of [0, 1]) {
        for (let i = baseOf(p); i < baseOf(p) + PITS; i++) s.board[i] = 0;
        s.board[storeOf(p)] += left[p];
      }
      s.sweep = left;
      finish(s, left[0] + left[1] ? `한쪽 구멍이 다 비었어요. 남은 씨앗 ${left[0] + left[1]}개는 주인 창고로 갔어요.` : '한쪽 구멍이 다 비었어요.');
      return OK;
    }
    if (s.moves >= MAX_MOVES) { finish(s, `${MAX_MOVES}번 뿌려도 끝나지 않았어요.`, -1); return OK; }
    if (!r.again) s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), base = baseOf(seat), my = !s.over && s.turn === seat;
    const rel = i => (i - base + 14) % 14;                 // 절대 칸 → 내 기준 칸
    const board = Array.from({ length: 14 }, (_, i) => s.board[(i + base) % 14]);
    const L = s.last;
    return {
      over: s.over, myTurn: my,
      board,                                     // 내 기준: 0~5 내 구멍(왼→오) · 6 내 창고 · 7~12 상대 구멍(상대 기준 왼→오) · 13 상대 창고
      myStore: board[6], oppStore: board[13],
      can: my ? [0, 1, 2, 3, 4, 5].filter(i => board[i] > 0) : [],   // 지금 고를 수 있는 내 구멍
      moves: s.moves, maxMoves: MAX_MOVES,
      last: L && {
        mine: L.seat === seat, from: rel(L.from), path: L.path.map(rel), again: L.again,
        capture: L.capture && { at: rel(L.capture.at), opp: rel(L.capture.opp), n: L.capture.n },
      },
      log: s.log.map(e => ({ n: e.n, mine: e.seat === seat, pit: e.pit, seeds: e.seeds, again: e.again, captured: e.captured })),
      sweep: s.sweep && { mine: s.sweep[seat], opp: s.sweep[op] },   // 끝날 때 주인 창고로 간 남은 씨앗
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, score: [s.board[6], s.board[13]], unit: '개', reason: s.reason };
  },
};
