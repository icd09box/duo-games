// 수식 신호등 화면: 위에 목표 값, 가운데 내 맞히기 기록(색 타일 줄), 아래 키패드(숫자 1~9·기호 3개).
// 입력 중인 수식은 local.input(글자 배열)에 두고, local.ik(단계:맞힌 횟수)가 지금과 다르면 버린다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { DIGITS, OPS, LEN, evalExpr, countWithValue } from '../../games/signal.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const RANK = { gray: 1, yellow: 2, green: 3 };
const COLOR_KO = { green: '초록', yellow: '노랑', gray: '회색' };
const show = e => e.join(' ');

/** 앞에서부터 모양(숫자·기호 번갈아)에 맞는 글자만 남긴다 */
function cleanInput(list) {
  const out = [];
  for (const ch of list.slice(0, LEN)) {
    if (!(out.length % 2 === 0 ? DIGITS : OPS).includes(ch)) break;
    out.push(ch);
  }
  return out;
}

/** 타일 한 줄: chars(없으면 빈 칸), colors(없으면 색 없음) */
function row(chars, colors, extra = '') {
  let h = `<div class="signal-row ${extra}">`;
  for (let i = 0; i < LEN; i++) {
    const ch = chars ? chars[i] : null, col = colors ? colors[i] : null;
    const cls = ['signal-t', col ? `signal-${col}` : ch ? 'signal-typed' : 'signal-empty', i % 2 ? 'signal-op' : ''];
    h += `<span class="${cls.join(' ')}"${col ? ` title="${COLOR_KO[col]}"` : ''}>${ch ? esc(ch) : ''}</span>`;
  }
  return h + '</div>';
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const ik = `${v.stage}:${v.myGuesses.length}`;
  const typing = v.myTurn && (v.stage === 'set' || v.stage === 'guess');
  const input = typing && L.ik === ik && Array.isArray(L.input) ? cleanInput(L.input) : [];
  const full = input.length === LEN, val = full ? evalExpr(input) : null;
  const put = next => localAttr({ input: next, ik });

  // 키패드 색: 내 기록에서 글자마다 가장 좋은 색
  const best = {};
  for (const g of v.myGuesses) g.expr.forEach((ch, i) => { const col = g.colors[i]; if (!best[ch] || RANK[col] > RANK[best[ch]]) best[ch] = col; });

  let h = '';
  if (v.stage === 'set') {
    h += `<div class="chips"><span>${v.iFirst ? '내가 먼저 맞혀요' : '상대가 먼저 맞혀요'}</span><span>상대 ${v.oppReady ? '정했어요 ✓' : '정하는 중…'}</span></div>`;
    if (v.mySecret) {
      h += `<div class="signal-secret">내 수식 <b>${esc(show(v.mySecret))} = ${esc(v.myValue)}</b></div>`;
      h += turnNote(false, '', '상대가 수식을 정하는 중…');
    } else {
      h += turnNote(true, '상대가 맞힐 수식을 몰래 만드세요.');
      h += meta('상대에게는 이 수식의 계산 값만 보여요. 곱셈 먼저 계산해요.');
    }
  } else {
    h += `<div class="chips"><span>목표 값 <b class="signal-target">${esc(v.target)}</b></span><span>나 <b>${v.myGuesses.length}</b>/${v.maxGuesses}</span><span>상대 <b>${v.oppGuesses.length}</b>/${v.maxGuesses}</span></div>`;
    h += `<div class="signal-secret">내 수식 <b>${esc(show(v.mySecret))} = ${esc(v.myValue)}</b> <small>(상대의 목표)</small></div>`;
    if (v.over) {
      h += `<div class="signal-secret signal-reveal">상대 수식 <b>${esc(show(v.oppSecret))} = ${esc(v.target)}</b></div>`;
      if (v.reason) h += meta(v.reason);
    } else {
      if (v.lastChance) h += `<p class="hint signal-alert">${v.iFirst ? '내가 맞혔어요! 상대의 마지막 기회를 기다려요.' : '상대가 맞혔어요! 이번이 마지막 기회예요. 맞히면 비겨요.'}</p>`;
      h += turnNote(v.myTurn, '계산하면 목표 값이 나오는 수식으로 맞혀 보세요.');
      h += meta(`값이 ${v.target}인 수식은 모두 ${countWithValue(v.target)}개예요.`);
    }
  }

  // 내 기록 + 입력 줄 + 남은 빈 줄
  if (v.stage !== 'set') {
    h += '<div class="signal-grid">';
    for (const g of v.myGuesses) h += row(g.expr, g.colors);
    let rows = v.myGuesses.length;
    if (typing) { h += row(input, null, 'signal-cur'); rows++; }
    for (; rows < v.maxGuesses && !v.mySolved && !v.over; rows++) h += row(null, null, 'signal-blank');
    h += '</div>';
  } else if (typing) {
    h += `<div class="signal-grid">${row(input, null, 'signal-cur')}</div>`;
  }

  // 입력 확인 줄 + 키패드(맞히기 중엔 상대 차례에도 키 색을 보이게 꺼진 채로 그린다)
  const showPad = typing || (v.stage === 'guess' && !v.mySolved);
  if (typing) {
    if (full) {
      const okVal = v.stage === 'set' || val === v.target;
      h += `<p class="hint signal-check ${okVal ? 'signal-ok' : 'signal-bad'}">= <b>${esc(val)}</b>${v.stage === 'guess' ? (okVal ? ' · 목표와 같아요' : ' · 목표와 달라요') : ` · 값이 같은 수식 ${countWithValue(val)}개`}</p>`;
      if (v.stage === 'set' && countWithValue(val) <= 3) h += '<p class="hint">값이 같은 수식이 적으면 상대가 쉽게 맞혀요.</p>';
    } else h += `<p class="hint">${input.length % 2 === 0 ? '숫자' : '기호'}를 고르세요. (${input.length}/${LEN})</p>`;
  }
  if (showPad) {
    const wantDigit = typing && !full && input.length % 2 === 0, wantOp = typing && !full && input.length % 2 === 1;
    const key = (ch, on) => {
      const cls = ['signal-key', best[ch] ? `signal-${best[ch]}` : '', OPS.includes(ch) ? 'signal-opkey' : ''].join(' ');
      return on ? `<button class="${cls}" ${put([...input, ch])}>${esc(ch)}</button>` : `<button class="${cls}" disabled>${esc(ch)}</button>`;
    };
    h += '<div class="signal-pad">';
    h += `<div class="signal-keys signal-digits">${DIGITS.map(d => key(d, wantDigit)).join('')}</div>`;
    h += `<div class="signal-keys signal-ops">${OPS.map(o => key(o, wantOp)).join('')}`;
    h += typing && input.length ? `<button class="signal-key signal-del" ${put(input.slice(0, -1))}>⌫</button><button class="signal-key signal-del" ${put([])}>지우기</button>` : '<button class="signal-key signal-del" disabled>⌫</button><button class="signal-key signal-del" disabled>지우기</button>';
    h += '</div></div>';
  }
  if (typing) {
    if (v.stage === 'set') {
      h += full ? `<button class="primary big" ${sendAttr({ type: 'set', expr: input })}>이 수식으로 정하기</button>` : '<button class="primary big" disabled>수식 5칸을 채워 주세요</button>';
    } else {
      h += full && val === v.target ? `<button class="primary big" ${sendAttr({ type: 'guess', expr: input })}>확인</button>` : `<button class="primary big" disabled>${full ? '값이 목표와 같아야 해요' : '수식 5칸을 채워 주세요'}</button>`;
    }
  }

  // 상대 기록: 색만
  if (v.stage !== 'set') {
    h += `<div class="signal-opp"><div class="signal-opp-title">${esc(c.oppName || '상대')} 기록 <small>(색만 보여요)</small></div>`;
    h += v.oppGuesses.length ? v.oppGuesses.map(g => row(null, g.colors, 'signal-small')).join('') : '<p class="hint">아직 없어요.</p>';
    h += '</div>';
  }
  h += '<p class="hint"><span class="signal-key-dot signal-green"></span> 그 자리 · <span class="signal-key-dot signal-yellow"></span> 다른 자리 · <span class="signal-key-dot signal-gray"></span> 없음</p>';
  return h;
}
