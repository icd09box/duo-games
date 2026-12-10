// 이동 카드 장기 화면: 내 쪽이 아래로 오게 판을 그린다(자리 1이면 180도 돌려서).
// 카드 고르기 → 말 고르기 → 칸 누르기. 말을 먼저 골라도 된다(그 말을 옮길 수 있는 카드가 밝아짐).
// 카드 그림은 작은 5×5 격자: 가운데 = 말, 점 = 갈 수 있는 곳, 위 = 앞(그 카드를 낸 사람 기준).
// 넓은 화면에서는 .cardjang-board(판)만 왼쪽에 남고 나머지(차례·손패·카드 세기·기록)는 오른쪽으로 간다.
import { esc, turnNote, sendAttr } from '../kit.js';
import { CARDS, CARD_IDS, PIECE_NAMES } from '../../games/cardjang.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1];
const has = (list, p) => list.some(x => same(x, p));
const cname = id => (CARDS[id] ? CARDS[id].name : '?');
/** 받침 있으면 '을', 없으면 '를' */
const eul = w => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '을' : '를');

/** 카드 그림: 5×5 격자(가운데 = 말, 점 = 갈 곳, 위 = 앞) */
function mini(id) {
  const dots = new Set((CARDS[id]?.moves || []).map(([f, r]) => (2 - f) * 5 + (2 + r)));
  let g = '';
  for (let i = 0; i < 25; i++) g += i === 12 ? '<i class="o"></i>' : dots.has(i) ? '<i class="d"></i>' : '<i></i>';
  return `<span class="cardjang-mini">${g}</span>`;
}
function cardBox(id, { cls = '', attrs = '', note = '' } = {}) {
  return `<span class="cardjang-card ${cls}" ${attrs}>${mini(id)}<b>${esc(cname(id))}</b>${note ? `<small>${esc(note)}</small>` : ''}</span>`;
}
const piece = p => `<span class="cardjang-pc ${p.mine ? 'me' : 'op'} ${p.k === 'king' ? 'king' : 'pawn'}">${esc(PIECE_NAMES[p.k] || '')}</span>`;

function lastText(l) {
  if (!l) return '';
  const who = l.mine ? '내가' : '상대가';
  if (l.pass) return `${who} '${cname(l.card)}' 카드를 버리고 차례를 넘겼어요.`;
  const pn = PIECE_NAMES[l.piece] || '말';
  let t = `${who} '${cname(l.card)}' 카드로 ${pn}${eul(pn)} 움직였어요`;
  if (l.cap) { const cn = PIECE_NAMES[l.cap]; t += ` · ${cn}${eul(cn)} 잡았어요`; }
  return t + '.';
}

/** 낸 카드 줄: 섞은 자리에 ↻ 표시 */
function playedRow(label, list) {
  const body = list.length ? list.map(p => `<span class="cardjang-chip${p.pass ? ' pass' : ''}">${esc(cname(p.card))}${p.pass ? ' (버림)' : ''}</span>${p.shuffled ? '<span class="cardjang-shuffle" title="여기서 덱을 다시 섞었어요">↻ 섞음</span>' : ''}`).join('') : '<span class="cardjang-none">아직 없음</span>';
  return `<div class="cardjang-played"><small>${esc(label)}</small>${body}</div>`;
}

export default function render(v, c) {
  const L = c.local || {};
  const moves = v.myTurn ? v.moves : [];
  const find = (id, at) => moves.find(m => m.card === id && same(m.from, at)) || null;
  const usable = id => moves.some(m => m.card === id);
  // 고른 카드·말(지금 상태와 맞을 때만). 둘이 안 맞으면 말 쪽을 버린다
  const card = typeof L.card === 'string' && usable(L.card) ? L.card : null;
  let from = moves.some(m => same(m.from, L.from)) ? L.from : null;
  if (card && from && !find(card, from)) from = null;
  const mv = card && from ? find(card, from) : null;
  // 말만 골랐을 때: 손패 카드로 갈 수 있는 칸을 옅게 미리 보여 줌(누를 수는 없음)
  const peek = !card && from ? moves.filter(m => same(m.from, from)).flatMap(m => m.to) : [];

  let h = '';
  if (v.over) h += `<p class="meta">${esc(v.reason || '')}</p>`;
  else {
    let note = '낼 카드나 움직일 말을 고르세요.';
    if (v.canPass) note = '어떤 카드로도 못 움직여요. 버릴 카드 한 장을 고르세요.';
    else if (mv) note = '갈 칸을 누르세요.';
    else if (card) note = `'${cname(card)}' 카드로 움직일 말을 고르세요.`;
    else if (from) note = '이 말을 움직일 카드를 고르세요.';
    h += turnNote(v.myTurn, note);
  }
  h += `<p class="meta">${esc(lastText(v.last))}${v.last ? ' · ' : ''}${v.ply} / ${v.maxPly}수</p>`;

  // 상대 손패(끝나면 공개)
  h += `<div class="cardjang-opp"><small>${esc(c.oppName || '상대')} 손패</small>`;
  h += v.oppHand ? `<span class="cardjang-cards">${v.oppHand.map(id => cardBox(id, { cls: 'small' })).join('')}</span>`
    : `<span class="cardjang-backs">${'<i></i>'.repeat(Math.max(0, Math.min(5, v.oppHandCount | 0)))}</span>`;
  h += `<span class="cardjang-piles">덱 ${v.oppDeck} · 버림 ${v.oppDiscard.length}</span></div>`;

  // 판
  h += '<div class="cardjang-board"><div class="cardjang-grid">';
  for (let dr = 0; dr < 5; dr++) for (let dc = 0; dc < 5; dc++) {
    const r = v.flip ? 4 - dr : dr, col = v.flip ? 4 - dc : dc, at = [r, col];
    const p = v.board[r]?.[col] || null;
    const cls = ['cardjang-cell'];
    if (same(v.goal, at)) cls.push('goal'); else if (same(v.oppGoal, at)) cls.push('home');
    if (v.last && !v.last.pass && (same(v.last.from, at) || same(v.last.to, at))) cls.push('last');
    let attrs = '';
    if (mv && has(mv.to, at)) {
      cls.push('can'); if (p) cls.push('cap');
      attrs = sendLocal({ type: 'move', card: '$card', from: '$from', to: at });
    } else if (p && p.mine && moves.some(m => same(m.from, at))) {
      const on = same(from, at), fit = !card || !!find(card, at);
      cls.push(fit ? 'pick' : 'alt'); if (on) cls.push('sel');
      attrs = localAttr(on ? { from: null } : { from: at, card: fit ? card : null });
    } else if (has(peek, at)) cls.push('peek');
    h += `<div class="${cls.join(' ')}" ${attrs}>${p ? piece(p) : ''}</div>`;
  }
  h += '</div><div class="cardjang-legend"><span><b class="g">★</b> 내 왕이 들어가면 이기는 칸</span><span><b class="h">☆</b> 지켜야 할 내 왕 자리</span></div></div>';

  // 내 손패
  h += `<div class="cardjang-hand"><small>내 손패 · 덱 ${v.myDeck} · 버림 ${v.myDiscard.length}</small><span class="cardjang-cards">`;
  h += v.hand.map(id => {
    const isNew = v.myDrew === id;
    if (v.canPass) return cardBox(id, { cls: 'can pass', attrs: sendAttr({ type: 'pass', card: id }), note: '버리기' });
    if (!v.myTurn) return cardBox(id, { cls: isNew ? 'new' : '', note: isNew ? '새로 뽑음' : '' });
    const ok = usable(id), on = card === id, fit = from ? !!find(id, from) : ok;
    const cls = [on ? 'sel' : fit ? 'can' : ok ? 'alt' : 'dim'];
    if (isNew) cls.push('new');
    const attrs = ok ? localAttr(on ? { card: null } : { card: id, from: from && find(id, from) ? from : null }) : '';
    return cardBox(id, { cls: cls.join(' '), attrs, note: !ok ? '못 씀' : isNew ? '새로 뽑음' : '' });
  }).join('');
  h += '</span>';
  if (card || from) h += `<div class="actions cardjang-acts"><button ${localAttr({ card: null, from: null })}>다시 고르기</button></div>`;
  h += '</div>';

  // 카드 세기: 덱 구성이 같으니 상대 버린 더미를 빼면 상대 손패·덱이 보인다
  const pool = new Set(v.oppPool);
  h += `<details class="cardjang-count" open><summary>카드 세기 · 상대 손패 ${v.oppHandCount}장은 밝은 카드 ${v.oppPool.length}장 중에 있어요</summary><div class="cardjang-all">`;
  h += CARD_IDS.map(id => cardBox(id, { cls: `small${pool.has(id) ? '' : ' out'}`, note: pool.has(id) ? '남음' : '버림' })).join('');
  h += '</div><p class="hint">남음 = 상대 손패나 덱에 있음 · 버림 = 상대 버린 더미<br>카드 그림: 가운데 = 말, 점 = 갈 곳, 위 = 앞(낸 사람 기준)</p></details>';

  // 지금까지 낸 카드
  h += `<details class="history" open><summary>낸 카드</summary>${playedRow('나', v.myPlayed)}${playedRow('상대', v.oppPlayed)}</details>`;
  return h;
}
