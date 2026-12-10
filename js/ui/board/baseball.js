// 숫자 야구 화면: 판 = 두 사람이 부른 수 기록(왼쪽 내 추리, 오른쪽 상대 추리). 판 밖에 숫자 입력(칸 4개 + 숫자 버튼)과 숫자 메모.
// 입력 중인 숫자는 c.local.entry = { k: 'set' | 'g<내가 부른 횟수>', d: [숫자…] } — k가 지금과 다르면(이미 보냄) 무시한다.
// 메모는 c.local.memo = 숫자 0~9마다 0 모름 · 1 없음 · 2 있음(누를 때마다 다음). 서버로 안 간다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { LEN } from '../../games/baseball.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const MEMO = ['모름', '없음', '있음'];
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

const isDigit = x => Number.isInteger(x) && x >= 0 && x <= 9;
const code = d => (Array.isArray(d) ? d.map(x => (isDigit(x) ? x : '?')).join(' ') : '? ? ? ?');
const resShort = g => (g.s === LEN ? '정답!' : g.s + g.b === 0 ? '아웃' : `${g.s ? `<b class="baseball-s">${g.s}S</b>` : ''}${g.s && g.b ? ' ' : ''}${g.b ? `<b class="baseball-b">${g.b}B</b>` : ''}`);
const resLong = g => (g.s === LEN ? '4스트라이크, 정답!' : g.s + g.b === 0 ? '아웃' : [g.s ? `${g.s}스트라이크` : '', g.b ? `${g.b}볼` : ''].filter(Boolean).join(' '));

/** 지금 단계의 입력만 받는다(지난 단계 값·이상한 값은 버림) */
function cleanEntry(L, key) {
  const e = L.entry;
  if (!e || typeof e !== 'object' || e.k !== key || !Array.isArray(e.d) || e.d.length > LEN) return [];
  const out = [];
  for (const x of e.d) { if (!isDigit(x) || out.includes(x)) return []; out.push(x); }
  return out;
}
function cleanMemo(L) {
  const m = Array.isArray(L.memo) ? L.memo : [];
  return Array.from({ length: 10 }, (_, i) => ([0, 1, 2].includes(m[i]) ? m[i] : 0));
}

/** 기록 한 칸(내 추리 또는 상대 추리) */
function column(title, sub, list, isLast, cls) {
  const rows = list.length
    ? list.map(g => `<li class="baseball-row${isLast(g) ? ' baseball-last' : ''}${g.s === LEN ? ' baseball-hit' : ''}"><span class="baseball-n">${g.n}</span><span class="baseball-d">${esc(code(g.d))}</span><span class="baseball-r">${resShort(g)}</span></li>`).join('')
    : '<li class="baseball-empty">아직 없어요</li>';
  return `<section class="baseball-col ${cls}"><header><b>${esc(title)}</b><small>${sub}</small></header><ol class="baseball-rows">${rows}</ol></section>`;
}

function board(v) {
  const mineLast = g => v.last && v.last.by === 'me' && v.last.n === g.n;
  const oppLast = g => v.last && v.last.by === 'opp' && v.last.n === g.n;
  const oppCode = v.oppSecret ? `<span class="baseball-code open">${esc(code(v.oppSecret))}</span>` : '<span class="baseball-code">? ? ? ?</span>';
  const myCode = v.mySecret ? `<span class="baseball-code mine">${esc(code(v.mySecret))}</span>` : '<span class="baseball-code">정하는 중</span>';
  return '<div class="baseball-board"><div class="baseball-cols">'
    + column('내가 부른 수', `상대 수 ${oppCode}`, v.myGuesses, mineLast, 'mine')
    + column('상대가 부른 수', `내 수 ${myCode}`, v.oppGuesses, oppLast, 'opp')
    + '</div></div>';
}

/** 숫자 입력: 칸 4개 + 숫자 버튼(메모 표시) + 지우기 + 보내기 */
function pad(v, key, entry, memo) {
  const setting = v.stage === 'setup';
  const slots = Array.from({ length: LEN }, (_, i) => `<span class="baseball-slot${i === entry.length ? ' baseball-next' : ''}">${i < entry.length ? entry[i] : ''}</span>`).join('');
  const keys = DIGITS.map(d => {
    const used = entry.includes(d), full = entry.length >= LEN;
    const m = setting ? 0 : memo[d];
    const attrs = used || full ? 'disabled' : localAttr({ entry: { k: key, d: [...entry, d] } });
    return `<button class="baseball-key baseball-m${m}" ${attrs} aria-label="${d}${m ? ` (메모: ${MEMO[m]})` : ''}">${d}</button>`;
  }).join('');
  const back = entry.length ? localAttr({ entry: { k: key, d: entry.slice(0, -1) } }) : 'disabled';
  const clear = entry.length ? localAttr({ entry: { k: key, d: [] } }) : 'disabled';
  let send;
  if (entry.length < LEN) send = `<button class="primary big" disabled>숫자 ${LEN - entry.length}개 더 골라요</button>`;
  else if (setting) send = `<button class="primary big" ${sendAttr({ type: 'set', digits: entry })}>이 수로 정하기 · ${esc(code(entry))}</button>`;
  else if (v.myGuesses.some(g => g.d.join() === entry.join())) send = '<button class="primary big" disabled>이미 부른 수예요</button>';
  else if (!v.myTurn) send = '<button class="primary big" disabled>상대 차례예요</button>';
  else send = `<button class="primary big" ${sendAttr({ type: 'guess', digits: entry })}>${esc(code(entry))} 부르기</button>`;
  return `<div class="baseball-pad"><div class="baseball-slots">${slots}</div><div class="baseball-keys">${keys}</div>`
    + `<div class="baseball-edit"><button ${back}>⌫ 지우기</button><button ${clear}>다 지우기</button></div>${send}</div>`;
}

/** 숫자 메모: 누를 때마다 모름 → 없음 → 있음 */
function memoRow(memo) {
  const btns = DIGITS.map(d => {
    const next = memo.slice(); next[d] = (memo[d] + 1) % 3;
    return `<button class="baseball-memo-btn baseball-m${memo[d]}" ${localAttr({ memo: next })} aria-label="${d} ${MEMO[memo[d]]}"><b>${d}</b><small>${MEMO[memo[d]]}</small></button>`;
  }).join('');
  return `<div class="baseball-memo"><div class="baseball-memo-title">숫자 메모 <small>· 나만 보여요, 누를 때마다 모름 → 없음 → 있음</small></div><div class="baseball-memo-row">${btns}</div></div>`;
}

function lastBanner(v) {
  if (v.over) {
    const f = v.final || {}, tone = f.winner === 'me' ? 'good' : f.winner === 'opp' ? 'bad' : '';
    const head = f.winner === 'me' ? '내가 이겼어요' : f.winner === 'opp' ? '상대가 이겼어요' : '비겼어요';
    return `<div class="last ${tone}"><b>${head}</b><div class="last-body">${esc(v.reason || '')} 상대 수 <b>${esc(code(v.oppSecret))}</b> · 내 수 <b>${esc(code(v.mySecret))}</b></div></div>`;
  }
  if (!v.last) return '';
  const list = v.last.by === 'me' ? v.myGuesses : v.oppGuesses, g = list[v.last.n - 1];
  if (!g) return '';
  const who = v.last.by === 'me' ? '내가' : '상대가';
  return `<div class="last ${g.s === LEN ? (v.last.by === 'me' ? 'good' : 'bad') : ''}"><div class="last-body">${who} <b>${esc(code(g.d))}</b> 불렀어요 → <b>${esc(resLong(g))}</b></div></div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const key = v.stage === 'setup' ? 'set' : `g${v.myGuesses.length}`;
  const memo = cleanMemo(L);
  let h = '';
  if (!v.over) {
    let mine, wait;
    if (v.stage === 'setup') {
      mine = '내 비밀 수를 정해요. 서로 다른 숫자 4개(맨 앞 0도 돼요).';
      wait = '정했어요. 상대가 비밀 수를 정하는 중…';
    } else {
      mine = v.lastChance ? '상대가 먼저 맞혔어요! 이번 한 번에 맞히면 비겨요.' : '상대 수를 불러요.';
      wait = v.lastChance ? '맞혔어요! 상대에게 마지막 한 번이 남았어요…' : '상대가 수를 부르는 중…';
    }
    h += turnNote(v.myTurn, mine, wait);
    if (v.stage === 'setup') h += meta(`상대: ${v.oppSet ? '정했어요' : '정하는 중'} · ${v.iFirst ? '내가 먼저 불러요' : '상대가 먼저 불러요'}`);
    else h += meta(`부른 횟수 나 ${v.myGuesses.length} · 상대 ${v.oppGuesses.length} (각자 ${v.maxGuesses}번까지)`);
  }
  h += lastBanner(v);
  h += board(v);
  if (!v.over && (v.stage === 'play' || !v.mySecret)) h += pad(v, key, cleanEntry(L, key), memo);
  if (!v.over && v.stage === 'play') h += memoRow(memo);
  h += `<details class="baseball-help"><summary>읽는 법</summary><p><b class="baseball-s">S</b> 스트라이크 = 숫자와 자리가 다 맞음, <b class="baseball-b">B</b> 볼 = 숫자는 있는데 자리가 다름, 아웃 = 하나도 없음.</p><p>예) 비밀 수 1 2 3 4에 1 3 5 6을 부르면 1은 자리까지 맞고(1S) 3은 자리만 달라서(1B) <b>1S 1B</b>예요.</p></details>`;
  return h;
}
