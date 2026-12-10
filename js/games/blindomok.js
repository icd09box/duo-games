// 기억 오목: 9×9 판에 번갈아 돌을 놓는데, 놓은 돌은 둘 다에게 같은 회색으로 보인다(어느 칸이 찼는지만 앎).
// 방금 놓은 자리(내 것·상대 것)만 표시. 엿보기 3번: 내 차례에 쓰면 이번 돌을 놓을 때까지 내 돌 위치가 보인다.
import { OK, err, other } from './util.js';
import { N, emptyBoard, isCell, fiveAt, lineReason, stonesOf } from './omok-util.js';

const PEEKS = 3;

export default {
  id: 'blindomok', title: '기억 오목', icon: '🙈', tagline: '놓는 순간 누구 돌인지 가려지는 오목', kind: '기억',
  rules: [
    '9×9 판에 번갈아 빈 칸을 골라 돌을 하나씩 놓아요.',
    '놓은 돌은 둘 다에게 똑같은 회색 돌로 보여요. 어느 칸이 찼는지만 알 수 있어요.',
    '내가 방금 놓은 자리와 상대가 방금 놓은 자리만 표시돼요. 나머지는 기억해야 해요.',
    '가로·세로·대각선으로 내 돌이 5개 이상 이어지면 놓는 순간 이겨요.',
    `엿보기는 한 판에 ${PEEKS}번이에요. 내 차례에 쓰면 이번 돌을 놓을 때까지 내 돌 자리가 보여요(상대 돌은 안 보여요).`,
    '판이 다 차면 비겨요. 끝나면 모든 돌을 공개해요.',
  ],
  create(rng, first) {
    return { board: emptyBoard(), turn: first, moves: 0, last: [null, null], peeks: [PEEKS, PEEKS], peeking: [false, false], over: false, winner: null, line: null };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    if (s.turn !== seat) return err('상대 차례예요.');
    if (a.type === 'peek') {
      if (s.peeking[seat]) return err('이미 엿보고 있어요.');
      if (s.peeks[seat] <= 0) return err('엿보기를 다 썼어요.');
      s.peeks[seat]--; s.peeking[seat] = true;
      return OK;
    }
    if (a.type !== 'place') return err('알 수 없는 행동이에요.');
    if (!isCell(a.to)) return err('놓을 칸을 골라 주세요.');
    const [r, c] = a.to;
    if (s.board[r][c] != null) return err('이미 돌이 있는 칸이에요.');
    s.board[r][c] = seat; s.last[seat] = [r, c]; s.peeking[seat] = false; s.moves++;
    const line = fiveAt(s.board, r, c);
    if (line) { s.over = true; s.winner = seat; s.line = line; return OK; }
    if (s.moves >= N * N) { s.over = true; s.winner = -1; return OK; }
    s.turn = other(seat);
    return OK;
  },
  view(s, seat) {
    const op = other(seat), peeking = !s.over && s.peeking[seat];
    return {
      over: s.over, myTurn: !s.over && s.turn === seat,
      board: s.board.map(row => row.map(x => (x == null ? 0 : 1))),   // 0 빈 칸 · 1 돌(누구 것인지 모름)
      moves: s.moves,
      myLast: s.last[seat], oppLast: s.last[op],
      peeksLeft: s.peeks[seat], oppPeeksLeft: s.peeks[op], peekMax: PEEKS,
      peeking,
      mine: peeking || s.over ? stonesOf(s.board, seat) : null,      // 엿보는 동안·끝난 뒤에만
      opp: s.over ? stonesOf(s.board, op) : null,                     // 끝난 뒤에만
      line: s.over ? s.line : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    if (s.winner === -1) return { winner: -1, reason: '판이 다 찼어요.' };
    return { winner: s.winner, reason: lineReason(s.line) };
  },
};
