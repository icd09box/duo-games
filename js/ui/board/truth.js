// 카드 순서 맞히기 화면: 토큰 → 내 배치(끝나면 상대 배치) → 단계별 조작(카드 놓기 / 질문 만들기·맞히기) → 메모판(나만 봄) → 기록 표 두 개.
// 화면 상태(c.local): arr(놓는 중인 순서) · kind(at|left|sum|guess) · i·j(자리 0~5) · a·b(카드 1~6) · g(맞혀 볼 순서) · memo(카드×자리 36칸 메모, 서버에 안 감).
// 지금 상태와 안 맞는 값은 무시한다.
import { esc, turnNote } from '../kit.js';
import { N, questionText } from '../../games/truth.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const isPos = p => Number.isInteger(p) && p >= 0 && p < N;
const isCard = x => Number.isInteger(x) && x >= 1 && x <= N;
/** 놓는 중인 순서: 서로 다른 1~6 카드 6장 이하만 인정, 아니면 빈 배열 */
const cleanSeq = d => (Array.isArray(d) && d.length <= N && d.every(isCard) && new Set(d).size === d.length ? d : []);
const CARDS = Array.from({ length: N }, (_, k) => k + 1);
const POS = Array.from({ length: N }, (_, k) => k);
const KINDS = ['at', 'left', 'sum', 'guess'];
const KIND_LABEL = { at: 'N번째 카드는?', left: 'A가 B보다 왼쪽?', sum: '이어진 자리 합은?', guess: '순서 맞히기' };
const MEMO = ['', '✕', '○'];   // 0 빈칸 · 1 불가 · 2 확정

/** 카드 한 장(n이 없으면 빈 자리) */
const cardEl = (n, extra = '') => (isCard(n) ? `<span class="truth-card truth-c${n} ${extra}">${n}</span>` : `<span class="truth-card truth-empty ${extra}"></span>`);
/** 카드 6자리 한 줄 */
function cardRow(seq, cls = '') {
  return `<div class="truth-row ${cls}">${POS.map(p => cardEl(seq ? seq[p] : null)).join('')}</div>`;
}

/** 카드 1~6을 순서대로 눌러 채우는 판. key = 이 순서를 담는 local 키 */
function seqPad(key, seq) {
  let h = cardRow(seq, 'truth-big');
  h += `<div class="truth-pick">${CARDS.map(n => (seq.includes(n)
    ? `<button class="truth-cardbtn" disabled>${cardEl(n, 'truth-used')}</button>`
    : `<button class="truth-cardbtn truth-can" ${localAttr({ [key]: [...seq, n] })}>${cardEl(n)}</button>`)).join('')}</div>`;
  const off = seq.length ? '' : ' disabled';
  h += `<div class="actions truth-center"><button${off} ${seq.length ? localAttr({ [key]: seq.slice(0, -1) }) : ''}>하나 빼기</button><button${off} ${seq.length ? localAttr({ [key]: [] }) : ''}>다시</button></div>`;
  return h;
}

/** 대답 글 */
function answerText(e) {
  if (e.kind === 'guess') return e.hits === N ? '<span class="win">정답</span>' : `자리 맞은 카드 <b>${e.hits}</b>장`;
  if (e.q === 'at') return cardEl(e.ans, 'truth-small');
  if (e.q === 'left') return `<b>${e.ans ? '예' : '아니오'}</b>`;
  return `<b>${e.ans}</b>`;
}
const askText = e => (e.kind === 'guess' ? `맞히기 <b class="truth-mono">${e.order.join(' ')}</b>` : esc(questionText(e)));

/** 가장 최근 일 한 줄 */
function lastEvent(v) {
  const all = [...v.mine.map(e => ({ ...e, me: true })), ...v.theirs.map(e => ({ ...e, me: false }))];
  if (!all.length) return '';
  const e = all.reduce((x, y) => (y.n > x.n ? y : x));
  const who = e.me ? '내' : '상대';
  const tone = e.kind === 'guess' && e.hits === N ? (e.me ? 'good' : 'bad') : '';
  const head = e.kind === 'guess' ? `${who} 맞히기: ${e.order.join(' ')}` : `${who} 질문: ${esc(questionText(e))}`;
  const body = e.kind === 'guess' ? answerText(e) : `대답 ${answerText(e)}`;
  return `<div class="last ${tone}"><b>${head}</b><div class="last-body">${body}${e.me ? '' : ' (내 배치 기준)'}</div></div>`;
}

/** 질문 만들기·맞히기(내 차례) */
function builder(v, L) {
  const can = k => v.myTokens >= v.cost[k];
  const kind = KINDS.includes(L.kind) && can(L.kind) ? L.kind : null;
  const reset = { i: null, j: null, a: null, b: null };
  let h = `<div class="truth-kinds">${KINDS.map(k => {
    const cls = `truth-kind${k === 'guess' ? ' truth-kind-guess' : ''}${kind === k ? ' on' : ''}`;
    const label = `${KIND_LABEL[k]}<small>토큰 ${v.cost[k]}</small>`;
    return can(k) ? `<button class="${cls}" ${localAttr({ kind: k, ...reset })}>${label}</button>` : `<button class="${cls}" disabled>${label}</button>`;
  }).join('')}</div>`;
  if (!kind) return h + '<p class="hint">질문 종류나 맞히기를 고르세요.</p>';

  if (kind === 'guess') {
    const g = cleanSeq(L.g);
    h += '<p class="hint">상대 카드 순서를 왼쪽부터 누르세요. 틀리면 자리가 맞은 카드 수만 알려 줘요.</p>' + seqPad('g', g);
    if (g.length === N) h += `<button class="primary big" ${sendLocal({ type: 'guess', order: '$g' })}>이 순서로 맞히기 · 토큰 ${v.cost.guess}</button>`;
    return h;
  }
  const btn = (on, attrs, inner) => `<button class="truth-key truth-can${on ? ' on' : ''}" ${attrs}>${inner}</button>`;
  const row = (label, inner) => `<div class="truth-qrow"><small>${label}</small><div class="truth-keys">${inner}</div></div>`;
  let q = null, send = null;
  if (kind === 'at') {
    const i = isPos(L.i) ? L.i : null;
    h += row('자리', POS.map(p => btn(i === p, localAttr({ i: p }), `${p + 1}`)).join(''));
    if (i != null) { q = { q: 'at', i }; send = { type: 'ask', q: 'at', i: '$i' }; }
  } else if (kind === 'left') {
    const a = isCard(L.a) ? L.a : null, b = isCard(L.b) && L.b !== a ? L.b : null;
    h += row('카드', CARDS.map(n => btn(a === n, localAttr({ a: n, b: b === n ? null : b }), `${n}`)).join(''));
    h += row('보다 왼쪽?', CARDS.map(n => (n === a ? `<button class="truth-key" disabled>${n}</button>` : btn(b === n, localAttr({ b: n }), `${n}`))).join(''));
    if (a != null && b != null) { q = { q: 'left', a, b }; send = { type: 'ask', q: 'left', a: '$a', b: '$b' }; }
  } else {
    const i = isPos(L.i) && L.i <= N - 2 ? L.i : null;
    const j = i != null && isPos(L.j) && L.j - i >= 1 && L.j - i <= 3 ? L.j : null;
    h += row('처음', POS.map(p => (p <= N - 2 ? btn(i === p, localAttr({ i: p, j: null }), `${p + 1}`) : `<button class="truth-key" disabled>${p + 1}</button>`)).join(''));
    h += row('끝', POS.map(p => (i != null && p - i >= 1 && p - i <= 3 ? btn(j === p, localAttr({ j: p }), `${p + 1}`) : `<button class="truth-key" disabled>${p + 1}</button>`)).join(''));
    if (j != null) { q = { q: 'sum', i, j }; send = { type: 'ask', q: 'sum', i: '$i', j: '$j' }; }
  }
  if (q) h += `<div class="truth-preview">"${esc(questionText(q))}"</div><button class="primary big" ${sendLocal(send)}>묻기 · 토큰 ${v.cost[kind]}</button>`;
  else h += `<p class="hint">${kind === 'at' ? '자리를 고르세요.' : kind === 'left' ? '카드 두 장을 고르세요.' : '이어진 2~4자리의 처음과 끝을 고르세요.'}</p>`;
  return h;
}

/** 메모판: 카드(행) × 자리(열). 누를 때마다 빈칸 → ✕(불가) → ○(확정) */
function memoBoard(L) {
  const memo = Array.isArray(L.memo) && L.memo.length === N * N && L.memo.every(x => x === 0 || x === 1 || x === 2) ? L.memo : Array(N * N).fill(0);
  let h = `<div class="truth-memo"><span></span>${POS.map(p => `<span class="truth-mh">${p + 1}</span>`).join('')}`;
  for (const n of CARDS) {
    h += `<span class="truth-mh">${cardEl(n, 'truth-small')}</span>`;
    for (const p of POS) {
      const k = (n - 1) * N + p, next = memo.slice();
      next[k] = (memo[k] + 1) % 3;
      h += `<button class="truth-mc truth-m${memo[k]}" ${localAttr({ memo: next })}>${MEMO[memo[k]]}</button>`;
    }
  }
  h += '</div>';
  const used = memo.some(x => x);
  return `<details class="truth-memobox" open><summary>메모판 <small>(나만 봐요 · 칸을 누르면 ✕ → ○ → 빈칸)</small></summary>${h}${used ? `<div class="actions truth-center"><button ${localAttr({ memo: null })}>메모 지우기</button></div>` : ''}<p class="hint">가로줄은 카드, 세로줄은 상대의 1~6번째 자리예요.</p></details>`;
}

/** 기록 표 */
function logTable(title, head, rows, empty) {
  const body = rows.length
    ? `<table><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`
    : `<p class="hint">${empty}</p>`;
  return `<details class="history truth-log" open><summary>${title}</summary>${body}</details>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  let h = `<div class="chips"><span>내 토큰 <b>${v.myTokens}</b></span><span>상대 토큰 <b>${v.oppTokens}</b></span></div>`;
  if (v.myOrder) h += `<div class="truth-label">내 배치</div>${cardRow(v.myOrder)}`;
  if (v.over && v.oppOrder) h += `<div class="truth-label">상대 배치</div>${cardRow(v.oppOrder, 'truth-opp')}`;
  h += lastEvent(v);

  if (v.stage === 'arrange') {
    if (v.myTurn) {
      h += turnNote(true, '카드 1~6을 왼쪽부터 놓을 순서대로 누르세요.');
      const arr = cleanSeq(L.arr);
      h += seqPad('arr', arr);
      if (arr.length === N) h += `<button class="primary big" ${sendLocal({ type: 'arrange', order: '$arr' })}>이 순서로 놓기</button>`;
      h += `<p class="meta">${v.oppReady ? '상대는 카드를 다 놓았어요.' : '상대도 카드를 놓는 중이에요.'}</p>`;
    } else h += turnNote(false, '', '상대가 카드를 놓는 중…');
  } else if (v.stage === 'play') {
    if (v.myTurn) h += turnNote(true, '토큰을 내고 질문하거나 순서를 맞혀 보세요.') + builder(v, L);
    else h += turnNote(false, '', '상대가 질문을 고르는 중…');
    h += memoBoard(L);
  }

  const rows = list => list.map((e, k) => [k + 1, askText(e), answerText(e), e.cost]);
  h += logTable('내 질문', ['#', '질문', '대답', '토큰'], rows(v.mine), '아직 한 질문이 없어요.');
  h += logTable('상대가 나에게 한 질문', ['#', '질문', '대답', '토큰'], rows(v.theirs), '아직 받은 질문이 없어요.');
  return h;
}
