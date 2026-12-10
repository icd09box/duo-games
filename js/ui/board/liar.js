// 거꾸로 대답 화면: 남은 횟수 → 내 번호(끝나면 상대 번호) → 단계별 조작(번호 정하기 / 질문 만들기·맞히기 / 대답하기) → 기록 표 두 개.
// 화면 상태(c.local): draft(정하는 번호) · kind(has|gt|eq|guess) · pos(자리 0~3) · dig(숫자 0~9) · g(맞혀 볼 번호). 지금 상태와 안 맞는 값은 무시한다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { questionText, LEN } from '../../games/liar.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const isDigit = d => Number.isInteger(d) && d >= 0 && d <= 9;
/** 고르는 중인 번호: 서로 다른 0~9 숫자 4개 이하만 인정, 아니면 빈 배열 */
const cleanDraft = d => (Array.isArray(d) && d.length <= LEN && d.every(isDigit) && new Set(d).size === d.length ? d : []);
const yesNo = y => (y ? '예' : '아니오');
const KINDS = ['has', 'gt', 'eq', 'guess'];
const KIND_LABEL = { has: '숫자 X가 있나요?', gt: 'N번째가 X보다 큰가요?', eq: 'N번째가 X인가요?', guess: '번호 맞히기' };

/** 숫자 칸 4개(빈 칸은 점선) */
function digits(code, cls = '') {
  let h = '';
  for (let k = 0; k < LEN; k++) {
    const d = code && isDigit(code[k]) ? code[k] : null;
    h += `<span class="liar-d${d == null ? ' liar-empty' : ''}">${d == null ? '' : d}</span>`;
  }
  return `<span class="liar-code ${cls}">${h}</span>`;
}

/** 숫자 4개를 순서대로 고르는 판. key = 이 번호를 담는 local 키 */
function codePad(key, draft) {
  const full = draft.length >= LEN;
  let h = `<div class="liar-center">${digits(draft, 'liar-big')}</div>`;
  h += `<div class="liar-pad">${Array.from({ length: 10 }, (_, d) => {
    if (draft.includes(d)) return `<button class="liar-key liar-used" disabled>${d}</button>`;
    return full ? `<button class="liar-key" disabled>${d}</button>` : `<button class="liar-key liar-can" ${localAttr({ [key]: [...draft, d] })}>${d}</button>`;
  }).join('')}</div>`;
  const off = draft.length ? '' : ' disabled';
  h += `<div class="actions liar-center"><button${off} ${draft.length ? localAttr({ [key]: draft.slice(0, -1) }) : ''}>하나 지우기</button><button${off} ${draft.length ? localAttr({ [key]: [] }) : ''}>다시</button></div>`;
  return h;
}

/** 남은 질문·맞히기·참말 기회 */
function stats(v) {
  const box = (label, mine, sub) => `<div class="liar-stat"><small>${label}</small><b>${mine}</b><span>${sub}</span></div>`;
  return `<div class="liar-stats">${box('남은 질문', v.myAsks, `상대 ${v.oppAsks}`)}${box('남은 맞히기', v.myGuesses, `상대 ${v.oppGuesses}`)}${box('내 참말 기회', v.myTruths, '상대 것은 비밀')}</div>`;
}

/** 가장 최근에 끝난 일(대답이 나온 질문·맞히기) 한 줄 */
function lastEvent(v) {
  const done = e => e.kind === 'guess' || e.yes != null;
  const all = [...v.mine.filter(done).map(e => ({ ...e, me: true })), ...v.theirs.filter(done).map(e => ({ ...e, me: false }))];
  if (!all.length) return '';
  const e = all.reduce((x, y) => (y.n > x.n ? y : x));
  if (e.kind === 'guess') {
    const tone = e.hit ? (e.me ? 'good' : 'bad') : '';
    return `<div class="last ${tone}"><b>${e.me ? '내가' : '상대가'} ${e.code.join('')}(으)로 맞혀 봤어요</b><div class="last-body">${e.hit ? '정답이에요!' : '틀렸어요.'}</div></div>`;
  }
  if (e.me) return `<div class="last"><b>상대 대답: ${yesNo(e.yes)}</b><div class="last-body">내 질문 "${esc(questionText(e))}"</div></div>`;
  return `<div class="last"><b>내 대답: ${yesNo(e.yes)} <span class="${e.honest ? 'liar-tag-truth' : 'liar-tag-lie'}">${e.honest ? '참말' : '거짓말'}</span></b><div class="last-body">상대 질문 "${esc(questionText(e))}"</div></div>`;
}

/** 질문 만들기·맞히기(내 차례) */
function builder(v, L) {
  const allowed = k => (k === 'guess' ? v.myGuesses > 0 : v.myAsks > 0);
  const kind = KINDS.includes(L.kind) && allowed(L.kind) ? L.kind : null;
  let h = `<div class="liar-kinds">${KINDS.map(k => {
    const cls = `liar-kind${k === 'guess' ? ' liar-kind-guess' : ''}${kind === k ? ' on' : ''}`;
    return allowed(k) ? `<button class="${cls}" ${localAttr({ kind: k })}>${KIND_LABEL[k]}</button>` : `<button class="${cls}" disabled>${KIND_LABEL[k]}</button>`;
  }).join('')}</div>`;
  if (!kind) {
    const why = !v.myAsks ? ' 질문을 다 써서 맞히기만 할 수 있어요.' : !v.myGuesses ? ' 맞히기 기회를 다 써서 질문만 할 수 있어요.' : '';
    return h + `<p class="hint">질문 종류나 맞히기를 고르세요.${why}</p>`;
  }
  if (kind === 'guess') {
    const g = cleanDraft(L.g);
    h += `<p class="hint">상대 번호 4자리를 순서대로 누르세요. 틀리면 맞히기 기회가 하나 줄어요.</p>` + codePad('g', g);
    if (g.length === LEN) h += `<button class="primary big" ${sendLocal({ type: 'guess', code: '$g' })}>${g.join('')}(으)로 맞히기</button>`;
    return h;
  }
  const pos = kind !== 'has' && Number.isInteger(L.pos) && L.pos >= 0 && L.pos < LEN ? L.pos : null;
  const dig = isDigit(L.dig) ? L.dig : null;
  if (kind !== 'has') {
    h += `<div class="liar-row"><small>자리</small><div class="liar-pos">${Array.from({ length: LEN }, (_, i) =>
      `<button class="liar-key liar-can${pos === i ? ' on' : ''}" ${localAttr({ pos: i })}>${i + 1}번째</button>`).join('')}</div></div>`;
  }
  h += `<div class="liar-row"><small>숫자</small><div class="liar-pad">${Array.from({ length: 10 }, (_, d) =>
    `<button class="liar-key liar-can${dig === d ? ' on' : ''}" ${localAttr({ dig: d })}>${d}</button>`).join('')}</div></div>`;
  if (dig != null && (kind === 'has' || pos != null)) {
    h += `<div class="liar-preview">"${esc(questionText({ q: kind, i: pos, x: dig }))}"</div>`;
    const a = kind === 'has' ? { type: 'ask', q: 'has', x: '$dig' } : { type: 'ask', q: kind, i: pos, x: '$dig' };
    h += `<button class="primary big" ${sendLocal(a)}>이렇게 묻기</button>`;
  } else h += `<p class="hint">${kind === 'has' ? '숫자를 고르세요.' : '자리와 숫자를 고르세요.'}</p>`;
  return h;
}

/** 대답하기(상대가 물었을 때): 어느 버튼이 참말·거짓말인지 보여 주고, 참말 기회가 없으면 참말 쪽을 막는다 */
function answerPanel(v) {
  const p = v.pending;
  let h = `<div class="liar-asked"><small>상대 질문</small><b>"${esc(questionText(p))}"</b></div>`;
  if (typeof p.truth !== 'boolean') return h;
  h += turnNote(true, v.myTruths > 0 ? `거짓말로 대답하세요. 참말은 ${v.myTruths}번 더 쓸 수 있어요.` : '참말 기회를 다 썼어요. 거짓말로만 대답할 수 있어요.');
  const btn = yes => {
    const honest = yes === p.truth;
    if (honest && v.myTruths <= 0) return `<button class="liar-ans liar-ans-truth" disabled><b>${yesNo(yes)}</b><small>참말 · 기회 없음</small></button>`;
    const sub = honest ? `참말 · 기회 ${v.myTruths}번 남음` : '거짓말';
    return `<button class="liar-ans ${honest ? 'liar-ans-truth' : 'liar-ans-lie'}" ${sendAttr({ type: 'answer', yes })}><b>${yesNo(yes)}</b><small>${sub}</small></button>`;
  };
  return h + `<div class="liar-answers">${btn(true)}${btn(false)}</div>`;
}

/** 기록 표. rows = [[칸...]] */
function logTable(title, head, rows, empty) {
  const body = rows.length
    ? `<table><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`
    : `<p class="hint">${empty}</p>`;
  return `<details class="history liar-log" open><summary>${title}</summary>${body}</details>`;
}
const honestTag = h => (h == null ? '' : `<span class="${h ? 'liar-tag-truth' : 'liar-tag-lie'}">${h ? '참말' : '거짓말'}</span>`);
const guessCell = e => `맞히기 <b class="liar-mono">${e.code.join('')}</b>`;
const guessResult = e => (e.hit ? '<span class="win">정답</span>' : '<span class="lose">틀림</span>');
const waiting = '<span class="liar-wait">…</span>';

export default function render(v, c) {
  const L = (c && c.local) || {};
  let h = stats(v);
  h += `<div class="liar-codes"><div><small>내 번호</small>${digits(v.myCode)}</div>${v.over ? `<div><small>상대 번호</small>${digits(v.oppCode, 'liar-opp')}</div>` : ''}</div>`;
  h += lastEvent(v);

  if (v.stage === 'set') {
    if (v.myTurn) {
      h += turnNote(true, '비밀 번호 4자리를 정하세요. 숫자는 겹치면 안 돼요.');
      const draft = cleanDraft(L.draft);
      h += codePad('draft', draft);
      if (draft.length === LEN) h += `<button class="primary big" ${sendLocal({ type: 'set', code: '$draft' })}>${draft.join('')}(으)로 정하기</button>`;
      h += `<p class="meta">${v.oppSet ? '상대는 번호를 정했어요.' : '상대도 번호를 정하는 중이에요.'}</p>`;
    } else h += turnNote(false, '', '상대가 번호를 정하는 중…');
  } else if (v.stage === 'ask') {
    if (v.myTurn) {
      h += turnNote(true, '질문하거나 상대 번호를 맞혀 보세요.');
      h += `<p class="hint">상대 대답은 거짓말이 원칙이에요. 참말은 한 게임에 ${v.truthMax}번까지 몰래 섞일 수 있어요.</p>`;
      h += builder(v, L);
    } else h += turnNote(false, '', '상대가 질문을 고르는 중…');
  } else if (v.stage === 'answer' && v.pending) {
    if (v.myTurn) h += answerPanel(v);
    else h += `<div class="liar-asked"><small>내 질문</small><b>"${esc(questionText(v.pending))}"</b></div>` + turnNote(false, '', '상대가 대답하는 중…');
  } else if (v.over) {
    h += '<p class="hint">모든 대답의 참말·거짓말을 공개했어요.</p>';
  }

  const mineRows = v.mine.map((e, k) => (e.kind === 'guess'
    ? [k + 1, guessCell(e), guessResult(e), ...(v.over ? [''] : [])]
    : [k + 1, esc(questionText(e)), e.yes == null ? waiting : `<b>${yesNo(e.yes)}</b>`, ...(v.over ? [honestTag(e.honest)] : [])]));
  h += logTable(`내 질문 (${v.askMax - v.myAsks}/${v.askMax})`, ['#', '질문', '상대 대답', ...(v.over ? ['참/거짓'] : [])], mineRows, '아직 한 질문이 없어요.');
  const theirRows = v.theirs.map((e, k) => (e.kind === 'guess'
    ? [k + 1, guessCell(e), guessResult(e), '']
    : [k + 1, esc(questionText(e)), e.yes == null ? waiting : `<b>${yesNo(e.yes)}</b>`, e.yes == null ? '' : honestTag(e.honest)]));
  h += logTable(`상대가 나에게 한 질문 (${v.askMax - v.oppAsks}/${v.askMax})`, ['#', '질문', '내 대답', '참/거짓'], theirRows, '아직 받은 질문이 없어요.');
  return h;
}
