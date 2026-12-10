// 숫자 야구: 각자 0~9 중 서로 다른 숫자 4개로 비밀 수를 정하고(둘이 동시에), 번갈아 상대 수를 불러
// 스트라이크(숫자·자리 다 맞음)·볼(숫자만 맞음)로 좁혀 간다. 부른 수와 결과는 둘 다 본다.
// 4스트라이크를 먼저 내면 이긴다. 먼저 부른 쪽이 맞히면 나중 쪽에게 같은 횟수가 되도록 한 번 더 → 그것도 맞히면 비김.
// 각자 12번 안에 못 맞히면 비김.
import { OK, err, other, isSeat, isInt } from './util.js';

export const LEN = 4, MAX_GUESSES = 12;

/** 0~9 서로 다른 숫자 4개인지(빈칸 있는 배열·문자열·소수는 안 됨) */
export function isCode(d) {
  if (!Array.isArray(d) || d.length !== LEN) return false;
  for (let i = 0; i < LEN; i++) if (!isInt(d[i], 0, 9) || d.indexOf(d[i]) !== i) return false;
  return true;
}
/** 부른 수 g를 비밀 수 secret에 대 보기 → { s: 스트라이크, b: 볼 } */
export function judge(secret, g) {
  let s = 0, b = 0;
  g.forEach((x, i) => { if (secret[i] === x) s++; else if (secret.includes(x)) b++; });
  return { s, b };
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function reasonOf(s) {
  if (!s.over) return null;
  const n = s.winner >= 0 ? s.guesses[s.winner].length : s.guesses[s.first].length;
  if (s.why === 'hit') return `${n}번째 부름에서 먼저 맞혔어요.`;
  if (s.why === 'first') return `${n}번째에 먼저 맞혔고, 마지막 한 번으로도 따라잡지 못했어요.`;
  if (s.why === 'both') return `둘 다 ${n}번째에 맞혀서 비겼어요.`;
  return `둘 다 ${MAX_GUESSES}번 안에 못 맞혀서 비겼어요.`;
}
function finish(s, winner, why) {
  s.over = true; s.stage = 'over'; s.winner = winner; s.why = why; s.lastChance = false;
  return OK;
}

export default {
  id: 'baseball', title: '숫자 야구', icon: '⚾', tagline: '스트라이크·볼로 상대 비밀 숫자 4개 맞히기', kind: '추리',
  rules: [
    '각자 0~9 중 서로 다른 숫자 4개로 비밀 수를 정해요(맨 앞 0도 돼요). 둘 다 정하면 시작해요.',
    '번갈아 상대 비밀 수를 불러요. 숫자와 자리가 다 맞으면 스트라이크(S), 숫자만 맞으면 볼(B), 하나도 없으면 아웃이에요.',
    '부른 수와 결과는 둘 다 볼 수 있어요. 숫자 메모(없음·있음)는 나만 보여요.',
    '4스트라이크를 먼저 내면 이겨요. 먼저 부른 쪽이 맞혔으면 나중 쪽에게 한 번 더 기회가 있고, 그것도 맞히면 비겨요.',
    `각자 ${MAX_GUESSES}번 안에 못 맞히면 비겨요. 같은 수를 두 번 부를 수는 없어요.`,
  ],
  create(rng, first) {
    return {
      secrets: [null, null],  // 비밀 수(정하기 전 null) — 끝나기 전엔 주인만 본다
      stage: 'setup',         // setup(둘 다 비밀 수 정하기) | play(번갈아 부르기) | over
      first, turn: first,     // first = 먼저 부르는 자리
      guesses: [[], []],      // guesses[자리] = 그 자리가 상대 수에 부른 것 [{ d, s, b }]
      lastChance: false,      // 먼저 부른 쪽이 맞혀서 나중 쪽의 마지막 한 번
      last: null,             // 마지막으로 부른 것 { by, n }
      over: false, winner: null, why: null,
    };
  },
  act(s, seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청이에요.');
    if (!isSeat(seat)) return err('자리가 없어요.');
    if (s.over) return err('끝난 게임이에요.');
    if (a.type === 'set') {
      if (s.stage !== 'setup') return err('비밀 수는 이미 정했어요.');
      if (s.secrets[seat]) return err('이미 정했어요. 상대를 기다려 주세요.');
      if (!isCode(a.digits)) return err('0~9 중 서로 다른 숫자 4개를 골라 주세요.');
      s.secrets[seat] = a.digits.slice();
      if (s.secrets[other(seat)]) s.stage = 'play';
      return OK;
    }
    if (a.type === 'guess') {
      if (s.stage !== 'play') return err('둘 다 비밀 수를 정하면 시작해요.');
      if (seat !== s.turn) return err('상대 차례예요.');
      if (!isCode(a.digits)) return err('0~9 중 서로 다른 숫자 4개를 불러 주세요.');
      const mine = s.guesses[seat];
      if (mine.some(g => same(g.d, a.digits))) return err('이미 부른 수예요.');
      const r = judge(s.secrets[other(seat)], a.digits);
      mine.push({ d: a.digits.slice(), s: r.s, b: r.b });
      s.last = { by: seat, n: mine.length };
      if (r.s === LEN) {
        if (s.lastChance) return finish(s, -1, 'both');
        if (seat === s.first) { s.lastChance = true; s.turn = other(seat); return OK; }   // 나중 쪽에게 한 번 더
        return finish(s, seat, 'hit');
      }
      if (s.lastChance) return finish(s, other(seat), 'first');
      if (s.guesses[0].length >= MAX_GUESSES && s.guesses[1].length >= MAX_GUESSES) return finish(s, -1, 'none');
      s.turn = other(seat);
      return OK;
    }
    return err('알 수 없는 행동이에요.');
  },
  view(s, seat) {
    const op = other(seat), over = s.over;
    const list = g => g.map((x, i) => ({ n: i + 1, d: x.d.slice(), s: x.s, b: x.b }));
    return {
      over, stage: s.stage,
      myTurn: !over && (s.stage === 'setup' ? !s.secrets[seat] : s.turn === seat),
      iFirst: s.first === seat,
      mySecret: s.secrets[seat] ? s.secrets[seat].slice() : null,
      oppSet: !!s.secrets[op],
      oppSecret: over && s.secrets[op] ? s.secrets[op].slice() : null,
      myGuesses: list(s.guesses[seat]), oppGuesses: list(s.guesses[op]),
      len: LEN, maxGuesses: MAX_GUESSES,
      lastChance: !over && s.lastChance,
      last: s.last ? { by: s.last.by === seat ? 'me' : 'opp', n: s.last.n } : null,
      final: over ? { winner: s.winner === -1 ? 'draw' : s.winner === seat ? 'me' : 'opp', why: s.why } : null,
      reason: reasonOf(s),
    };
  },
  result(s) {
    if (!s.over) return null;
    return { winner: s.winner, reason: reasonOf(s) };
  },
};
