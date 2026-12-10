// 카드 순서 맞히기: 둘 다 카드 1~6을 몰래 한 줄로 늘어놓는다. 번갈아 토큰을 내고 질문하거나(대답은 자동·참말) 순서를 맞힌다.
// 상대 순서를 먼저 맞히면 이기고, 둘 다 토큰이 모자라 더 할 게 없으면 비긴다.
import { OK, err, other, isInt } from './util.js';

export const N = 6, TOKENS = 12;
export const COST = { at: 3, left: 1, sum: 2, guess: 2 };
const MIN_COST = Math.min(...Object.values(COST));
const SUM_SPAN = [1, 3];   // j - i 범위(2~4칸)

/** 배치 검사: 1~6이 한 번씩이면 복사본, 아니면 null */
export function asOrder(o) {
  if (!Array.isArray(o) || o.length !== N) return null;
  if (!o.every(c => isInt(c, 1, N)) || new Set(o).size !== N) return null;
  return o.slice();
}
/** 질문 검사: 올바르면 필요한 값만 담은 질문, 아니면 null */
export function asQuestion(a) {
  if (!a) return null;
  if (a.q === 'at') return isInt(a.i, 0, N - 1) ? { q: 'at', i: a.i } : null;
  if (a.q === 'left') return isInt(a.a, 1, N) && isInt(a.b, 1, N) && a.a !== a.b ? { q: 'left', a: a.a, b: a.b } : null;
  if (a.q === 'sum') return isInt(a.i, 0, N - 1) && isInt(a.j, 0, N - 1) && a.j - a.i >= SUM_SPAN[0] && a.j - a.i <= SUM_SPAN[1] ? { q: 'sum', i: a.i, j: a.j } : null;
  return null;
}
/** 그 배치에 대한 참 대답: at → 카드 번호, left → true/false, sum → 합 */
export function answerOf(order, q) {
  if (q.q === 'at') return order[q.i];
  if (q.q === 'left') return order.indexOf(q.a) < order.indexOf(q.b);
  return order.slice(q.i, q.j + 1).reduce((x, y) => x + y, 0);
}
/** 자리가 맞은 카드 수 */
export const hitsOf = (guess, order) => guess.filter((c, k) => c === order[k]).length;
/** 질문 문장(화면용). 숫자 뒤 조사(이/가)까지 맞춘다 */
const JOSA = ['이', '이', '가', '이', '가', '가', '이', '이', '이', '가'];
export function questionText(e) {
  if (e.q === 'at') return `${e.i + 1}번째 자리 카드는?`;
  if (e.q === 'left') return `카드 ${e.a}${JOSA[e.a] || '이'} 카드 ${e.b}보다 왼쪽?`;
  return `${e.i + 1}~${e.j + 1}번째 자리 합은?`;
}

const canAct = (s, p) => s.tokens[p] >= MIN_COST;
function end(s, winner, reason) { s.over = true; s.stage = 'over'; s.winner = winner; s.reason = reason; }
/** 방금 행동한 사람 다음 차례: 상대가 토큰이 모자라면 그대로, 둘 다 모자라면 무승부 */
function nextTurn(s, seat) {
  const op = other(seat);
  if (canAct(s, op)) s.turn = op;
  else if (canAct(s, seat)) s.turn = seat;
  else end(s, -1, '둘 다 토큰이 모자라 더 할 수 있는 게 없어요.');
}
/** 기록 한 줄을 화면용으로(누가 했는지는 mine/theirs로 나뉘므로 뺀다) */
function entryView(e) {
  const { by, ...v } = e;
  if (v.order) v.order = v.order.slice();
  return v;
}

export default {
  id: 'truth', title: '카드 순서 맞히기', icon: '🔀', tagline: '토큰을 써서 질문하고 상대 카드 순서를 맞히기', kind: '추리',
  rules: [
    '둘 다 카드 1~6을 몰래 한 줄로 늘어놓아요. 상대 순서를 먼저 맞히면 이겨요.',
    `각자 토큰 ${TOKENS}개로 시작해요. 내 차례엔 토큰을 내고 질문 하나를 하거나 순서를 맞혀요. 대답은 자동으로, 참말만 나와요.`,
    `질문: "N번째 자리 카드는?" 토큰 ${COST.at}개 · "카드 A가 카드 B보다 왼쪽?" ${COST.left}개 · "이어진 2~4자리 카드의 합은?" ${COST.sum}개.`,
    `맞히기는 토큰 ${COST.guess}개. 맞으면 바로 이기고, 틀리면 자리가 맞은 카드 수만 알려 줘요.`,
    '토큰이 모자라 할 게 없는 사람은 건너뛰어요. 둘 다 못 하면 비겨요.',
  ],
  create(rng, first) {
    return { orders: [null, null], stage: 'arrange', turn: first, tokens: [TOKENS, TOKENS], log: [], over: false, winner: null, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    const op = other(seat);
    if (a.type === 'arrange') {
      if (s.stage !== 'arrange' || s.orders[seat]) return err('이미 카드를 놓았어요.');
      const order = asOrder(a.order);
      if (!order) return err('카드 1~6을 한 번씩 다 놓아 주세요.');
      s.orders[seat] = order;
      if (s.orders[op]) s.stage = 'play';
      return OK;
    }
    if (a.type === 'ask' || a.type === 'guess') {
      if (s.stage !== 'play') return err('아직 카드를 놓는 중이에요.');
      if (s.turn !== seat) return err('상대 차례예요.');
      if (a.type === 'ask') {
        const q = asQuestion(a);
        if (!q) return err('질문을 끝까지 골라 주세요.');
        const cost = COST[q.q];
        if (s.tokens[seat] < cost) return err(`토큰이 모자라요(${cost}개 필요).`);
        s.tokens[seat] -= cost;
        s.log.push({ n: s.log.length + 1, by: seat, kind: 'ask', ...q, ans: answerOf(s.orders[op], q), cost });
        nextTurn(s, seat);
        return OK;
      }
      const order = asOrder(a.order);
      if (!order) return err('카드 1~6을 한 번씩 다 놓아 주세요.');
      if (s.tokens[seat] < COST.guess) return err(`토큰이 모자라요(${COST.guess}개 필요).`);
      s.tokens[seat] -= COST.guess;
      const hits = hitsOf(order, s.orders[op]);
      s.log.push({ n: s.log.length + 1, by: seat, kind: 'guess', order, hits, cost: COST.guess });
      if (hits === N) end(s, seat, '카드 순서를 맞혀서 끝났어요.');
      else nextTurn(s, seat);
      return OK;
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat), over = s.over;
    const myTurn = over ? false : s.stage === 'arrange' ? s.orders[seat] == null : s.turn === seat;
    return {
      over, myTurn,
      stage: over ? 'over' : s.stage,                       // arrange | play | over
      myOrder: s.orders[seat],                              // 놓기 전엔 null
      oppReady: s.orders[op] != null,                       // 상대가 놓았는지만
      myTokens: s.tokens[seat], oppTokens: s.tokens[op], tokenMax: TOKENS, cost: { ...COST },
      mine: s.log.filter(e => e.by === seat).map(entryView),    // 내 질문·대답, 내 맞히기·맞은 수
      theirs: s.log.filter(e => e.by === op).map(entryView),    // 상대가 나에게 한 질문(대답은 내 배치 기준)·상대 맞히기
      oppOrder: over ? s.orders[op] : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: s.reason };
  },
};
