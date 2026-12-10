// 기억 오목 화면: 9×9 바둑판. 돌은 다 회색, 방금 놓은 자리만 표시. 엿보는 동안엔 내 돌이 검게, 끝나면 내 돌 검정·상대 돌 흰색.
// 빈 칸을 한 번 누르면 고르고(local.sel), 같은 칸을 한 번 더 누르거나 아래 버튼으로 둔다.
import { esc, sendAttr, turnNote } from '../kit.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const STARS = ['2,2', '2,6', '6,2', '6,6', '4,4'];   // 화점
const keyOf = p => `${p[0]},${p[1]}`;
const keySet = list => new Set((list || []).map(keyOf));

export default function render(v, c) {
  const L = (c && c.local) || {};
  const N = v.board.length;
  const isEmpty = p => Array.isArray(p) && p.length === 2 && Number.isInteger(p[0]) && Number.isInteger(p[1]) && v.board[p[0]]?.[p[1]] === 0;
  const sel = v.myTurn && isEmpty(L.sel) ? L.sel : null;   // 이미 찬 칸·지난 선택은 무시
  const mine = keySet(v.mine), opp = keySet(v.opp), line = keySet(v.line);
  const myLast = v.myLast ? keyOf(v.myLast) : null, oppLast = v.oppLast ? keyOf(v.oppLast) : null;
  const selKey = sel ? keyOf(sel) : null;

  let h = `<div class="chips"><span>내 엿보기 <b>${v.peeksLeft}</b>/${v.peekMax}</span><span>놓인 돌 <b>${v.moves}</b></span><span>상대 엿보기 <b>${v.oppPeeksLeft}</b>/${v.peekMax}</span></div>`;
  if (!v.over) {
    const say = v.peeking ? '검은 돌이 내 돌이에요. 둘 곳을 고르세요.' : sel ? '같은 칸을 한 번 더 누르면 놓아요.' : '돌을 놓을 빈 칸을 누르세요.';
    h += turnNote(v.myTurn, say);
  }

  let cells = '';
  for (let r = 0; r < N; r++) for (let col = 0; col < N; col++) {
    const k = `${r},${col}`, filled = v.board[r][col] !== 0;
    const cls = ['blindomok-cell'];
    if (r === 0) cls.push('blindomok-t'); if (r === N - 1) cls.push('blindomok-b');
    if (col === 0) cls.push('blindomok-l'); if (col === N - 1) cls.push('blindomok-r');
    if (k === myLast) cls.push('blindomok-lastme');
    if (k === oppLast) cls.push('blindomok-lastopp');
    if (line.has(k)) cls.push('blindomok-win');
    let attrs = '', inner = STARS.includes(k) ? '<i class="blindomok-star"></i>' : '';
    if (filled) {
      const tone = mine.has(k) ? 'mine' : opp.has(k) ? 'opp' : 'hidden';
      inner += `<span class="blindomok-stone blindomok-${tone}"></span>`;
    } else if (v.myTurn) {
      cls.push('blindomok-can');
      if (k === selKey) { cls.push('blindomok-sel'); inner += '<span class="blindomok-stone blindomok-ghost"></span>'; attrs = sendAttr({ type: 'place', to: [r, col] }); }
      else { inner += '<i class="blindomok-dot"></i>'; attrs = localAttr({ sel: [r, col] }); }
    }
    cells += `<div class="${cls.join(' ')}" ${attrs}>${inner}</div>`;
  }
  h += `<div class="blindomok-board${v.myTurn ? ' blindomok-myturn' : ''}${v.peeking ? ' blindomok-peek' : ''}">${cells}</div>`;

  if (v.over) {
    h += `<p class="hint"><span class="blindomok-key blindomok-mine"></span> 내 돌 · <span class="blindomok-key blindomok-opp"></span> 상대 돌${v.line ? ' · 노란 테두리가 이긴 줄' : ''}</p>`;
    return h;
  }
  h += `<p class="hint"><span class="blindomok-key blindomok-hidden blindomok-lastme"></span> 내가 방금 놓은 돌 · <span class="blindomok-key blindomok-hidden blindomok-lastopp"></span> 상대가 방금 놓은 돌</p>`;
  if (v.myTurn) {
    let btns = '';
    if (!v.peeking && v.peeksLeft > 0) btns += `<button ${sendAttr({ type: 'peek' })}>엿보기 (${v.peeksLeft}번 남음)</button>`;
    if (sel) btns += `<button class="primary" ${sendLocal({ type: 'place', to: '$sel' })}>여기 두기</button>`;
    if (btns) h += `<div class="actions blindomok-actions">${btns}</div>`;
    if (v.peeking) h += '<p class="hint">돌을 놓으면 다시 가려져요.</p>';
  }
  return h;
}
