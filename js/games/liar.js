// 거꾸로 대답: 둘 다 서로 다른 숫자 4개로 비밀 번호를 정하고, 번갈아 질문하거나 상대 번호를 맞힌다.
// 대답은 거짓말이 원칙이고, 한 게임에 2번까지만 몰래 참말을 할 수 있다(서버가 강제). 맞히면 바로 이기고, 둘 다 질문·맞히기를 다 쓰면 비긴다.
import { OK, err, other, isInt } from './util.js';

export const LEN = 4, ASKS = 12, GUESSES = 3, TRUTHS = 2;
const KINDS = ['has', 'gt', 'eq'];

/** 비밀 번호 검사: 0~9 서로 다른 숫자 4개면 복사본, 아니면 null */
export function asCode(c) {
  if (!Array.isArray(c) || c.length !== LEN) return null;
  if (!c.every(d => isInt(d, 0, 9)) || new Set(c).size !== LEN) return null;
  return c.slice();
}
/** 질문 검사: 올바르면 { q, i, x }(has는 i가 null), 아니면 null */
export function asQuestion(a) {
  if (!a || !KINDS.includes(a.q) || !isInt(a.x, 0, 9)) return null;
  if (a.q === 'has') return { q: 'has', i: null, x: a.x };
  if (!isInt(a.i, 0, LEN - 1)) return null;
  return { q: a.q, i: a.i, x: a.x };
}
/** 그 번호에 대한 참 대답(예 = true) */
export function truthOf(code, { q, i, x }) {
  if (q === 'has') return code.includes(x);
  if (q === 'gt') return code[i] > x;
  return code[i] === x;
}
/** 질문 문장(화면용). 숫자 뒤 조사(이/가)까지 맞춘다 */
const JOSA = ['이', '이', '가', '이', '가', '가', '이', '이', '이', '가'];
export function questionText({ q, i, x }) {
  if (q === 'has') return `숫자 ${x}${JOSA[x] || '이'} 들어 있나요?`;
  if (q === 'gt') return `${i + 1}번째 자리가 ${x}보다 큰가요?`;
  return `${i + 1}번째 자리가 ${x}인가요?`;
}

const canAct = (s, p) => s.asks[p] > 0 || s.guesses[p] > 0;
function end(s, winner, reason) { s.over = true; s.stage = 'over'; s.winner = winner; s.reason = reason; }
/** 방금 행동한 사람 다음 차례: 상대가 할 게 없으면 그대로, 둘 다 없으면 무승부 */
function nextTurn(s, seat) {
  const op = other(seat);
  if (canAct(s, op)) s.turn = op;
  else if (canAct(s, seat)) s.turn = seat;
  else end(s, -1, '둘 다 질문과 맞히기를 다 썼어요.');
}

/** 기록 한 줄을 그 자리에서 보이는 모양으로 */
function entryView(e, showHonest) {
  if (e.kind === 'guess') return { n: e.n, kind: 'guess', code: e.code, hit: e.hit };
  return { n: e.n, kind: 'ask', q: e.q, i: e.i, x: e.x, yes: e.yes, honest: showHonest ? e.honest : null };
}

export default {
  id: 'liar', title: '거꾸로 대답', icon: '🤥', tagline: '거짓말로만 대답하는 숫자 맞히기', kind: '추리',
  rules: [
    '둘 다 0~9 중 서로 다른 숫자 4개로 비밀 번호를 정해요. 순서까지 맞혀야 해요.',
    '내 차례엔 질문 하나를 하거나 상대 번호를 맞혀요. 질문은 "숫자 X가 있나요?", "N번째 자리가 X보다 큰가요?", "N번째 자리가 X인가요?" 중 하나예요.',
    `대답은 거짓말이 원칙이에요. 단, 한 게임에 ${TRUTHS}번까지는 몰래 참말을 해도 돼요. 상대는 어느 게 참말인지 몰라요.`,
    `맞히면 바로 이겨요. 틀리면 맞히기 기회가 하나 줄고 차례가 넘어가요. 질문은 ${ASKS}번, 맞히기는 ${GUESSES}번까지예요.`,
    '할 수 있는 게 없는 사람은 건너뛰어요. 둘 다 질문과 맞히기를 다 쓰면 비겨요.',
  ],
  create(rng, first) {
    return { codes: [null, null], stage: 'set', turn: first, asks: [ASKS, ASKS], guesses: [GUESSES, GUESSES], truths: [TRUTHS, TRUTHS], log: [], over: false, winner: null, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    const op = other(seat);
    if (a.type === 'set') {
      if (s.stage !== 'set' || s.codes[seat]) return err('이미 번호를 정했어요.');
      const code = asCode(a.code);
      if (!code) return err('서로 다른 숫자 4개를 골라 주세요.');
      s.codes[seat] = code;
      if (s.codes[op]) s.stage = 'ask';
      return OK;
    }
    if (a.type === 'ask' || a.type === 'guess') {
      if (s.stage === 'set') return err('아직 번호를 정하는 중이에요.');
      if (s.stage !== 'ask') return err('상대 대답을 기다리는 중이에요.');
      if (s.turn !== seat) return err('상대 차례예요.');
      if (a.type === 'ask') {
        if (s.asks[seat] <= 0) return err('질문을 다 썼어요. 맞히기만 할 수 있어요.');
        const q = asQuestion(a);
        if (!q) return err('질문을 끝까지 골라 주세요.');
        s.asks[seat]--;
        s.log.push({ n: s.log.length + 1, by: seat, kind: 'ask', q: q.q, i: q.i, x: q.x, yes: null, honest: null });
        s.stage = 'answer';
        return OK;
      }
      if (s.guesses[seat] <= 0) return err('맞히기 기회를 다 썼어요. 질문만 할 수 있어요.');
      const code = asCode(a.code);
      if (!code) return err('서로 다른 숫자 4개를 골라 주세요.');
      const hit = code.every((d, k) => d === s.codes[op][k]);
      s.guesses[seat]--;
      s.log.push({ n: s.log.length + 1, by: seat, kind: 'guess', code, hit });
      if (hit) end(s, seat, '번호를 맞혀서 끝났어요.');
      else nextTurn(s, seat);
      return OK;
    }
    if (a.type === 'answer') {
      if (s.stage !== 'answer') return err('지금은 대답할 때가 아니에요.');
      if (s.turn === seat) return err('상대가 대답할 차례예요.');
      if (typeof a.yes !== 'boolean') return err('예나 아니오로 대답해 주세요.');
      const e = s.log[s.log.length - 1];
      const honest = a.yes === truthOf(s.codes[seat], e);
      if (honest && s.truths[seat] <= 0) return err('참말 기회를 다 썼어요. 거짓말로 대답해 주세요.');
      if (honest) s.truths[seat]--;
      e.yes = a.yes; e.honest = honest;
      s.stage = 'ask';
      nextTurn(s, s.turn);
      return OK;
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat), over = s.over;
    const pend = !over && s.stage === 'answer' ? s.log[s.log.length - 1] : null;
    const iAnswer = !!pend && s.turn === op;
    const myTurn = over ? false : s.stage === 'set' ? s.codes[seat] == null : s.stage === 'ask' ? s.turn === seat : iAnswer;
    return {
      over, myTurn,
      stage: over ? 'over' : s.stage,                       // set | ask | answer | over
      myCode: s.codes[seat],                                // 정하기 전엔 null
      oppSet: s.codes[op] != null,                          // 상대가 정했는지만
      myTruths: s.truths[seat], truthMax: TRUTHS,           // 내 남은 참말 기회(상대 것은 비공개)
      myAsks: s.asks[seat], oppAsks: s.asks[op], askMax: ASKS,
      myGuesses: s.guesses[seat], oppGuesses: s.guesses[op], guessMax: GUESSES,
      // 대답 기다리는 질문. 대답하는 사람에게만 참 대답(truth)을 알려 준다(어느 버튼이 참말인지 보여 주려고)
      pending: pend ? { q: pend.q, i: pend.i, x: pend.x, iAsked: pend.by === seat, truth: iAnswer ? truthOf(s.codes[seat], pend) : null } : null,
      mine: s.log.filter(e => e.by === seat).map(e => entryView(e, over)),     // 내가 한 질문·받은 대답·내 맞히기(참말 여부는 끝나야 공개)
      theirs: s.log.filter(e => e.by === op).map(e => entryView(e, true)),     // 상대가 나에게 한 질문·내 대답·참말 여부·상대 맞히기
      oppCode: over ? s.codes[op] : null,
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: s.reason };
  },
};
