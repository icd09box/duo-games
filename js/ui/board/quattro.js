// 네 장 모으기 화면: 위 상대 패(펼친 카드만 앞면), 가운데 보따리 4개(나·상대가 바꿨는지 표시), 내가 연 보따리 3장, 아래 내 패.
// 내 차례: 보따리 누르기 → (내 숨긴 카드 + 보따리 카드 고르고) 바꾸기 → 펼칠 카드 고르고 펼치기.
// 고르기는 c.local.q = { k: 화면 데이터 step, m: 내 카드, t: 보따리 카드, r: 펼칠 카드 } — step이 바뀌면(누가 뭘 하면) 무시한다.
import { esc, sendAttr, turnNote, historyTable } from '../kit.js';
import { COLOR_KO, check } from '../../games/quattro.js';

const SHORT = { red: '빨', yellow: '노', green: '초', blue: '파', black: '검' };
const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const okCol = c => (typeof c === 'string' && Object.hasOwn(SHORT, c) ? c : null);   // 화면 데이터의 색은 표에 있는 것만 class에 넣는다
const num = n => (Number.isInteger(n) ? n : '?');
const who = by => (by === 'me' ? '나' : '상대');

/** 카드 한 장(색이 없으면 뒷면) */
function cardHtml(c, { cls = '', attrs = '', label = '' } = {}) {
  const col = c && okCol(c.col);
  const role = attrs ? 'button' : 'img';
  if (!col) return `<div class="quattro-card quattro-back ${cls}" ${attrs} role="${role}" aria-label="${esc(label + '엎어진 카드')}"></div>`;
  return `<div class="quattro-card quattro-${col} ${cls}" ${attrs} role="${role}" aria-label="${esc(`${label}${COLOR_KO[col]} ${num(c.n)}`)}"><small>${SHORT[col]}</small><b>${num(c.n)}</b></div>`;
}
/** 글 속 작은 카드 표시(예: 노7) */
const cardText = c => {
  const col = c && okCol(c.col);
  return col ? `<span class="quattro-chip quattro-${col}">${SHORT[col]}${num(c.n)}</span>` : '?';
};
const checkText = k => (k.zero ? '검은 0이 있어요(이대로면 져요)' : k.complete ? `완성! 합 ${k.sum}` : `숫자 ${k.nums}종 · 색 ${k.cols}종`);

/** 지금 단계에 맞는 고르기만 받는다(지난 단계 값·이상한 값은 버림) */
function cleanSel(L, v) {
  const q = L && L.q, none = { m: null, t: null, r: null };
  if (!v.myTurn || !q || typeof q !== 'object' || q.k !== v.step) return none;
  const down = i => Number.isInteger(i) && i >= 0 && i < v.hand.length && !v.hand[i].up;
  return {
    m: v.stage === 'swap' && down(q.m) ? q.m : null,
    t: v.stage === 'swap' && Array.isArray(v.openCards) && Number.isInteger(q.t) && q.t >= 0 && q.t < v.openCards.length ? q.t : null,
    r: v.stage === 'reveal' && down(q.r) ? q.r : null,
  };
}
const pickAttr = (v, sel, patch) => localAttr({ q: { k: v.step, ...sel, ...patch } });

function slot(card, state) { return `<div class="quattro-slot">${card}<span class="quattro-state">${state}</span></div>`; }

function bundleHtml(b, i, v) {
  const can = v.myTurn && v.stage === 'open' && !b.mine;
  const cls = ['quattro-bundle'];
  if (can) cls.push('quattro-can');
  if (b.open) cls.push('quattro-isopen');
  if (b.mine && !v.over) cls.push('quattro-done');
  const inside = Array.isArray(b.cards)
    ? `<div class="quattro-mini">${b.cards.map(c => cardHtml(c, { cls: 'quattro-small' })).join('')}</div>`
    : '<div class="quattro-stack"><i></i><i></i><i></i></div>';
  const tag = (on, side, text) => `<em class="quattro-tag quattro-tag-${side}${on ? ' quattro-on' : ''}">${text}</em>`;   // 바꿨으면 색을 채움
  const label = `${i + 1}번 보따리${b.mine ? ', 내가 바꿈' : ''}${b.opp ? ', 상대가 바꿈' : ''}${b.open ? ', 열려 있음' : ''}`;
  return `<div class="${cls.join(' ')}" ${can ? `${sendAttr({ type: 'open', b: i })} role="button"` : ''} aria-label="${esc(label)}"><span class="quattro-bno">${i + 1}번</span>${inside}`
    + `<span class="quattro-tags">${tag(b.mine, 'me', '나')}${tag(b.opp, 'opp', '상대')}</span></div>`;
}

function board(v, sel) {
  let h = '<div class="quattro-board">';
  h += `<div class="quattro-label">상대 패 <small>· 남은 차례 ${num(v.oppTurnsLeft)}</small></div>`;
  h += `<div class="quattro-hand">${v.oppHand.map(c => slot(cardHtml(c, { cls: c.up ? 'quattro-up' : v.over ? 'quattro-late' : '', label: '상대 ' }), c.up ? '펼침' : v.over ? '끝나고 공개' : '숨김')).join('')}</div>`;
  h += `<div class="quattro-bundles">${v.bundles.map((b, i) => bundleHtml(b, i, v)).join('')}</div>`;

  if (Array.isArray(v.openCards)) {
    const picking = v.stage === 'swap';
    h += `<div class="quattro-open"><div class="quattro-label">${num(v.openB + 1)}번 보따리 <small>· 나만 봐요${picking ? '' : ' (바꾼 뒤)'}</small></div><div class="quattro-hand">`;
    h += v.openCards.map((c, j) => {
      if (!picking) return cardHtml(c, { label: '보따리 ' });
      const on = sel.t === j;
      return cardHtml(c, { cls: `quattro-can${on ? ' quattro-sel' : ''}`, attrs: pickAttr(v, sel, { t: on ? null : j }), label: '보따리 ' });
    }).join('');
    h += '</div></div>';
  }

  h += `<div class="quattro-hand quattro-mine">${v.hand.map((c, i) => {
    const cls = [c.up ? 'quattro-up' : 'quattro-hidden'];
    let attrs = '';
    if (v.cur && v.cur.i === i) cls.push('quattro-new');
    const key = v.stage === 'swap' ? 'm' : v.stage === 'reveal' ? 'r' : null;
    if (v.myTurn && key && !c.up) {
      const on = sel[key] === i;
      cls.push('quattro-can'); if (on) cls.push('quattro-sel');
      attrs = pickAttr(v, sel, { [key]: on ? null : i });
    }
    return slot(cardHtml(c, { cls: cls.join(' '), attrs, label: '내 ' }), c.up ? '펼침' : '숨김');
  }).join('')}</div>`;
  h += `<div class="quattro-label">내 패 <small>· 남은 차례 ${num(v.turnsLeft)}</small></div>`;
  return h + '</div>';
}

/** 판 밖 행동 버튼 */
function actions(v, sel) {
  if (!v.myTurn) return '';
  if (v.stage === 'open') {
    if (!v.canRedraw) return '';
    return `<div class="actions quattro-actions"><button ${sendAttr({ type: 'redraw' })}>패 다시 받기 (한 번만)</button></div><p class="hint">지금 4장이 마음에 안 들면 남은 더미에서 4장을 새로 받아요. 원래 4장은 빠져요.</p>`;
  }
  if (v.stage === 'swap') {
    if (sel.m == null || sel.t == null) return `<button class="primary big" disabled>바꾸기</button>`;
    const after = v.hand.map((c, i) => (i === sel.m ? v.openCards[sel.t] : c));
    return `<p class="hint">바꾸면 내 패: ${after.map(cardText).join(' ')} → ${esc(checkText(check(after)))}</p>`
      + `<button class="primary big" ${sendAttr({ type: 'swap', mine: sel.m, take: sel.t })}>내 ${cardText(v.hand[sel.m])} ↔ 보따리 ${cardText(v.openCards[sel.t])} 바꾸기</button>`;
  }
  if (v.stage === 'reveal') {
    if (sel.r == null) return `<button class="primary big" disabled>펼치기</button>`;
    return `<button class="primary big" ${sendAttr({ type: 'reveal', i: sel.r })}>${cardText(v.hand[sel.r])} 펼치기</button>`;
  }
  return '';
}

function lastBanner(v) {
  if (v.over) {
    const f = v.final || {}, tone = f.winner === 'me' ? 'good' : f.winner === 'opp' ? 'bad' : '';
    const head = f.winner === 'me' ? '내가 이겼어요' : f.winner === 'opp' ? '상대가 이겼어요' : '비겼어요';
    return `<div class="last ${tone}"><b>${head}</b><div class="last-body">내 패 ${esc(checkText(v.check))} · 상대 패 ${v.oppCheck ? esc(checkText(v.oppCheck)) : '?'}</div></div>`;
  }
  const l = v.history[v.history.length - 1];
  if (!l || l.by !== 'opp') return '';
  const body = l.type === 'redraw' ? '상대가 패 4장을 새로 받았어요.' : `상대가 ${num(l.b + 1)}번 보따리와 바꾸고 ${cardText(l.shown)}을(를) 펼쳤어요.`;
  return `<div class="last"><div class="last-body">${body}</div></div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const sel = cleanSel(L, v);
  let h = '';
  if (!v.over) {
    const mine = v.stage === 'open' ? (v.canRedraw ? '열 보따리를 누르세요. 처음 한 번은 패를 다시 받을 수도 있어요.' : '열 보따리를 누르세요(이미 바꾼 보따리는 못 열어요).')
      : v.stage === 'swap' ? '바꿀 내 숨긴 카드와 보따리 카드를 하나씩 누르세요.'
      : '상대에게 펼쳐 보일 내 숨긴 카드를 고르세요.';
    const wait = v.stage === 'open' ? '상대가 열 보따리를 고르는 중…' : v.stage === 'swap' ? `상대가 ${num(v.openB + 1)}번 보따리를 보고 있어요…` : '상대가 펼칠 카드를 고르는 중…';
    h += turnNote(v.myTurn, mine, wait);
  }
  h += meta(`내 패: ${checkText(v.check)}`);
  h += lastBanner(v);
  h += board(v, sel);
  if (!v.over) h += actions(v, sel);
  let k = 0;
  const rows = v.history.map(r => {
    k++;
    if (r.type === 'redraw') {
      const gone = r.by === 'me' ? v.myGone : v.oppGone;
      return { cells: [k, who(r.by), '—', `다시 받기${Array.isArray(gone) && gone.length ? ` <small>빠짐 ${gone.map(cardText).join('')}</small>` : ''}`, '—'] };
    }
    const swap = r.gave && r.took ? `${cardText(r.gave)}→${cardText(r.took)}` : '?';
    return { cells: [k, who(r.by), `${num(r.b + 1)}번`, swap, cardText(r.shown)] };
  });
  h += historyTable(['#', '누가', '보따리', '주고→받고', '펼침'], rows.reverse());
  return h;
}
