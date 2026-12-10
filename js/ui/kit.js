// 화면 공용 부품: 숫자패·카드·칩 걸기 패널·지난 판 띠. 게임 화면은 HTML 문자열을 돌려주고, 버튼은 data-send(JSON 행동)로 보낸다.
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export const sendAttr = a => `data-send='${esc(JSON.stringify(a))}'`;
export const COLOR_KO = { black: '검정', white: '흰색' };

/** 숫자패: color는 black|white, n이 null이면 뒷면 */
export function tile(n, color, { sel = false, attrs = '', small = false, dim = false } = {}) {
  return `<span class="tile ${esc(color)}${sel ? ' sel' : ''}${small ? ' small' : ''}${dim ? ' dim' : ''}" ${attrs}>${n == null ? '' : esc(n)}</span>`;
}
export const tileOf = (n, opts) => tile(n, Number(n) % 2 === 0 ? 'black' : 'white', opts);
/** 카드: n이 null이면 뒷면(?) */
export function card(n, { label = '', big = false, tone = '' } = {}) {
  const face = n == null ? '<span class="q">?</span>' : esc(n);
  return `<div class="cardwrap">${label ? `<div class="clabel">${esc(label)}</div>` : ''}<div class="card${n == null ? ' back' : ''}${big ? ' big' : ''} ${esc(tone)}">${face}</div></div>`;
}
export const signed = n => (n > 0 ? `+${n}` : `${n}`);

/** 위쪽 점수판: [나 a : b 상대] */
export function scoreline(me, opp, mine, theirs, unit = '') {
  return `<div class="scoreline"><span class="me">${esc(me)} <b>${esc(mine)}</b></span><span class="vs">:</span><span class="opp"><b>${esc(theirs)}</b> ${esc(opp)}</span>${unit ? `<span class="unit">${esc(unit)}</span>` : ''}</div>`;
}
export function turnNote(myTurn, text, waiting = '상대가 생각 중…') {
  return `<p class="turn ${myTurn ? 'mine' : ''}">${myTurn ? esc(text) : esc(waiting)}</p>`;
}

/** 칩 걸기 패널(따라가기·올리기·포기). bet = bettingView */
export function betPanel(bet, ctx) {
  const me = ctx.me, op = 1 - me;
  const pot = bet.put[0] + bet.put[1] + bet.pot;
  let html = `<div class="chips"><span>내 칩 <b>${bet.chips[me]}</b></span><span class="pot">판돈 <b>${pot}</b>${bet.pot ? ` <small>(넘어온 ${bet.pot})</small>` : ''}</span><span>상대 칩 <b>${bet.chips[op]}</b></span></div>`;
  html += `<div class="puts"><span>내가 낸 칩 ${bet.put[me]}</span><span>상대가 낸 칩 ${bet.put[op]}</span></div>`;
  if (!bet.myTurn) return html + '<p class="turn">상대가 고르는 중…</p>';
  const call = bet.need > 0 ? `따라가기 (${bet.need}개)` : '체크(그대로)';
  const raises = [1, 2, 3, 5].filter(n => n <= bet.maxRaise);
  if (bet.maxRaise > 0 && !raises.includes(bet.maxRaise)) raises.push(bet.maxRaise);
  html += `<p class="turn mine">내 차례예요. ${bet.need > 0 ? `상대가 ${bet.need}개 더 올렸어요.` : ''}</p><div class="actions">`;
  html += `<button class="primary" ${sendAttr({ type: 'call' })}>${call}</button>`;
  html += raises.map(n => `<button ${sendAttr({ type: 'raise', amount: n })}>${n === bet.maxRaise && n > 5 ? `올인 +${n}` : `+${n} 올리기`}</button>`).join('');
  html += `<button class="danger" ${sendAttr({ type: 'fold' })}>포기</button></div>`;
  return html;
}

/** 지난 판 결과 띠 */
export function lastBanner(l, body) {
  if (!l) return '';
  const head = l.iFolded ? '내가 포기' : l.oppFolded ? '상대가 포기' : l.won ? '내가 이김' : l.lost ? '상대가 이김' : '비김';
  const money = l.won ? ` · 판돈 +${l.pot}` : l.lost ? ` · 판돈 −${l.pot}` : l.carried ? ` · 판돈 ${l.carried} 다음 판으로` : '';
  const pen = l.penalty ? ` · ${esc(l.penalty.why)} ${l.penalty.mine ? '−' : '+'}${l.penalty.n}` : '';
  return `<div class="last ${l.won ? 'good' : l.lost ? 'bad' : ''}"><b>${l.hand}판 결과: ${head}</b>${money}${pen}<div class="last-body">${body || ''}</div></div>`;
}

/** 판 기록 표: rows = [{ cells: [...], tone }] */
export function historyTable(head, rows) {
  if (!rows.length) return '';
  return `<details class="history" open><summary>지난 판</summary><table><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr class="${r.tone || ''}">${r.cells.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></details>`;
}
export const resultWord = (w, me) => (w === me ? '<span class="win">승</span>' : w === -1 ? '<span class="draw">무</span>' : '<span class="lose">패</span>');
