// 칩 걸기 공용: 참가비(1) → 번갈아 따라가기(콜·체크) / 올리기 / 포기. 비기면 판돈은 다음 판으로 넘어간다.
// 상태 필드: chips[2], put[2](이번 판에 낸 칩), pot(넘어온 판돈), turn, acted
import { OK, err, other, isInt } from './util.js';

export function newBetting(start) { return { chips: [start, start], put: [0, 0], pot: 0, turn: 0, acted: 0 }; }

/** 한 사람이 낼 수 있는 최대 총액(둘 중 적은 쪽 기준) */
export const cap = b => Math.min(b.chips[0] + b.put[0], b.chips[1] + b.put[1]);
/** 지금 차례인 사람이 더 올릴 수 있는 최대 칩 */
export const maxRaise = b => Math.max(0, cap(b) - b.put[other(b.turn)]);

/** 새 판: 참가비를 내고 first부터. 칩이 없는 사람이 있으면 false(게임 끝) */
export function startHand(b, first, ante = 1) {
  if (b.chips[0] <= 0 || b.chips[1] <= 0) return false;
  b.put = [0, 0];
  for (const i of [0, 1]) { const a = Math.min(ante, b.chips[i]); b.chips[i] -= a; b.put[i] = a; }
  b.turn = first; b.acted = 0;
  return true;
}
/** 둘 다 더 낼 칩이 없으면 걸기 없이 바로 공개 */
export const noMoreBetting = b => b.put[0] === b.put[1] && b.put[0] === cap(b);

/** 걸기 행동. 반환: { ok, end?: 'fold'|'show' } */
export function bet(b, seat, a) {
  if (b.turn !== seat) return err('상대 차례예요.');
  const op = other(seat), need = b.put[op] - b.put[seat];
  if (a.type === 'fold') return { ok: true, end: 'fold' };
  if (a.type === 'call') {
    b.chips[seat] -= need; b.put[seat] += need; b.acted++;
    if (need > 0 || b.acted >= 2) return { ok: true, end: 'show' };
    b.turn = op; return OK;
  }
  if (a.type === 'raise') {
    const mr = maxRaise(b);
    if (mr <= 0) return err('더 올릴 수 없어요. 따라가거나 포기하세요.');
    if (!isInt(a.amount, 1, mr)) return err(`1~${mr}개 사이로 올려 주세요.`);
    const total = b.put[op] + a.amount;
    b.chips[seat] -= total - b.put[seat]; b.put[seat] = total; b.acted++; b.turn = op;
    return OK;
  }
  return err('잘못된 요청');
}
/** 판돈 정산. winner -1이면 다음 판으로 넘긴다. 반환: 이번에 오간 판돈 */
export function settle(b, winner) {
  const pot = b.pot + b.put[0] + b.put[1];
  b.put = [0, 0];
  if (winner !== 0 && winner !== 1) { b.pot = pot; return 0; }
  b.chips[winner] += pot; b.pot = 0;
  return pot;
}
/** 벌칙: from이 상대에게 n개(가진 만큼만) */
export function penalty(b, from, n) { const x = Math.min(n, b.chips[from]); b.chips[from] -= x; b.chips[other(from)] += x; return x; }

/** 게임 끝: 비겨서 넘어온 판돈이 남아 있으면 반씩 돌려준다(홀수 1개는 버림) */
export function closeOut(b) { const h = Math.floor(b.pot / 2); b.chips[0] += h; b.chips[1] += h; b.pot = 0; }

/** 화면용 */
export function bettingView(b, seat) {
  const op = other(seat);
  return { chips: b.chips, put: b.put, pot: b.pot, myTurn: b.turn === seat, need: b.put[op] - b.put[seat], maxRaise: b.turn === seat ? maxRaise(b) : 0 };
}
/** 칩으로 끝난 결과(또는 판 수 제한) */
export function chipResult(b, handsLeft) {
  if (b.chips[0] > 0 && b.chips[1] > 0 && handsLeft > 0) return null;
  const [c0, c1] = b.chips;
  const winner = c0 === c1 ? -1 : c0 > c1 ? 0 : 1;
  return { winner, text: `칩 ${b.chips[0]} : ${b.chips[1]}` };
}
