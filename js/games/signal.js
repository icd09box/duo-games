// 수식 신호등: 둘 다 몰래 "숫자 기호 숫자 기호 숫자" 수식을 만들고, 상대 수식의 계산 값을 목표로 번갈아 맞힌다.
// 칸마다 초록(그 자리에 그 글자)·노랑(다른 자리에 있음)·회색(없음). 먼저 맞히면 이기고, 먼저 하는 쪽이 맞히면 상대에게 같은 라운드 마지막 기회.
import { OK, err, other } from './util.js';

export const LEN = 5, MAX_GUESSES = 8;
export const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
export const OPS = ['+', '−', '×'];              // 빼기는 '−'(U+2212), 곱하기는 '×'(U+00D7)로 통일
const ALIAS = { '-': '−', '–': '−', '*': '×', x: '×', X: '×' };   // 들어올 때만 받아 주는 다른 글자

/** 들어온 수식을 표준 모양(글자 5개 배열)으로. 모양이 틀리면 null */
export function normExpr(e) {
  if (!Array.isArray(e) || e.length !== LEN) return null;
  const out = [];
  for (let i = 0; i < LEN; i++) {
    let ch = e[i];
    if (Number.isInteger(ch)) ch = String(ch);
    if (typeof ch !== 'string') return null;
    if (Object.hasOwn(ALIAS, ch)) ch = ALIAS[ch];
    if (!(i % 2 === 0 ? DIGITS : OPS).includes(ch)) return null;
    out.push(ch);
  }
  return out;
}

/** 곱셈 먼저 계산 */
export function evalExpr(e) {
  const nums = [Number(e[0])], ops = [];
  for (let i = 1; i < e.length; i += 2) {
    const n = Number(e[i + 1]);
    if (e[i] === '×') nums[nums.length - 1] *= n;
    else { ops.push(e[i]); nums.push(n); }
  }
  return ops.reduce((v, op, i) => (op === '+' ? v + nums[i + 1] : v - nums[i + 1]), nums[0]);
}

/** 워들 방식 색: 초록 먼저 세고, 남은 개수만큼 노랑 */
export function colorize(guess, secret) {
  const res = Array(LEN).fill('gray'), left = {};
  for (let i = 0; i < LEN; i++) {
    if (guess[i] === secret[i]) res[i] = 'green';
    else left[secret[i]] = (left[secret[i]] || 0) + 1;
  }
  for (let i = 0; i < LEN; i++) {
    if (res[i] !== 'green' && left[guess[i]] > 0) { res[i] = 'yellow'; left[guess[i]]--; }
  }
  return res;
}

let ALL = null, COUNTS = null;
/** 만들 수 있는 수식 전부(9×3×9×3×9 = 6,561개) */
export function allExprs() {
  if (!ALL) {
    ALL = [];
    for (const a of DIGITS) for (const p of OPS) for (const b of DIGITS) for (const q of OPS) for (const c of DIGITS) ALL.push([a, p, b, q, c]);
  }
  return ALL;
}
/** 계산 값이 v인 수식 개수 */
export function countWithValue(v) {
  if (!COUNTS) { COUNTS = new Map(); for (const e of allExprs()) { const x = evalExpr(e); COUNTS.set(x, (COUNTS.get(x) || 0) + 1); } }
  return COUNTS.get(v) || 0;
}

function finish(s, winner, reason) { s.over = true; s.winner = winner; s.reason = reason; }

export default {
  id: 'signal', title: '수식 신호등', icon: '🚦', tagline: '색 힌트로 상대 수식을 먼저 맞히기', kind: '추리',
  rules: [
    '둘 다 몰래 "숫자 기호 숫자 기호 숫자" 모양 수식을 하나 만들어요. 숫자는 1~9, 기호는 + − × 예요.',
    '계산은 곱셈 먼저예요. 상대 수식의 계산 값이 내 목표로 보여요.',
    '번갈아 상대 수식을 맞혀요. 맞히는 수식도 같은 모양이고, 계산하면 목표 값이 나와야 해요.',
    '칸마다 색이 나와요. 초록은 그 자리에 그 글자, 노랑은 다른 자리에 있어요, 회색은 없어요. 같은 글자가 여러 번이면 개수까지 따져요.',
    '먼저 맞히면 이겨요. 먼저 하는 사람이 맞히면 상대에게 같은 라운드 마지막 기회가 한 번 있고, 상대도 맞히면 비겨요.',
    `각자 ${MAX_GUESSES}번까지예요. 둘 다 못 맞히면 비겨요.`,
  ],
  create(rng, first) {
    return { first, turn: first, stage: 'set', secrets: [null, null], guesses: [[], []], solved: [false, false], over: false, winner: null, reason: '' };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object') return err('잘못된 요청이에요.');
    if (s.over) return err('게임이 끝났어요.');
    const op = other(seat);
    if (a.type === 'set') {
      if (s.stage !== 'set') return err('이미 맞히기가 시작됐어요.');
      if (s.secrets[seat]) return err('이미 수식을 정했어요.');
      const e = normExpr(a.expr);
      if (!e) return err('숫자 기호 숫자 기호 숫자 모양으로 만들어 주세요.');
      s.secrets[seat] = e;
      if (s.secrets[op]) { s.stage = 'guess'; s.turn = s.first; }
      return OK;
    }
    if (a.type === 'guess') {
      if (s.stage !== 'guess') return err('둘 다 수식을 정하면 시작해요.');
      if (s.turn !== seat) return err('상대 차례예요.');
      const e = normExpr(a.expr);
      if (!e) return err('숫자 기호 숫자 기호 숫자 모양으로 만들어 주세요.');
      const target = evalExpr(s.secrets[op]), val = evalExpr(e);
      if (val !== target) return err(`계산 값이 목표와 달라요. (${val} ≠ ${target})`);
      const colors = colorize(e, s.secrets[op]);
      s.guesses[seat].push({ expr: e, colors });
      if (colors.every(x => x === 'green')) s.solved[seat] = true;
      const fst = s.first, snd = other(fst), n = s.guesses[seat].length;
      // 먼저 하는 쪽은 맞혔든 아니든 같은 라운드의 상대에게 넘긴다(맞혔으면 상대의 마지막 기회)
      if (seat === fst) { s.turn = snd; return OK; }
      if (s.solved[fst]) finish(s, s.solved[snd] ? -1 : fst, s.solved[snd] ? `둘 다 ${n}번째에 맞혀서 비겼어요.` : `${n}번째에 먼저 맞혔어요.`);
      else if (s.solved[snd]) finish(s, snd, `${n}번째에 먼저 맞혔어요.`);
      else if (n >= MAX_GUESSES) finish(s, -1, `둘 다 ${MAX_GUESSES}번 안에 못 맞혔어요.`);
      else s.turn = fst;
      return OK;
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat), started = s.stage !== 'set';
    return {
      over: s.over,
      myTurn: !s.over && (s.stage === 'set' ? s.secrets[seat] == null : s.turn === seat),
      stage: s.over ? 'over' : s.stage,                // set | guess | over
      iFirst: s.first === seat,
      mySecret: s.secrets[seat] ? s.secrets[seat].slice() : null,
      myValue: s.secrets[seat] ? evalExpr(s.secrets[seat]) : null,   // 상대가 보는 목표 값
      oppReady: s.secrets[op] != null,                 // 상대가 수식을 정했는지만
      target: started ? evalExpr(s.secrets[op]) : null,
      myGuesses: s.guesses[seat].map(g => ({ expr: g.expr.slice(), colors: g.colors.slice() })),
      oppGuesses: s.guesses[op].map(g => ({ colors: g.colors.slice() })),   // 상대가 넣은 글자는 숨기고 색만
      maxGuesses: MAX_GUESSES,
      mySolved: s.solved[seat], oppSolved: s.solved[op],
      lastChance: !s.over && s.stage === 'guess' && s.solved[s.first],   // 먼저 하는 쪽이 맞혀서 상대의 마지막 기회 중
      oppSecret: s.over ? s.secrets[op].slice() : null,
      reason: s.over ? s.reason : '',
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: s.reason };
  },
};
