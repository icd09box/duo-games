// 셋 맞추기 화면: 3×3 카드(도형은 SVG로 그림). 카드 3장을 눌러 고르고(화면 상태 c.local.pick) "합!", 남은 합이 없으면 "결!".
// 지난 라운드 판과 합 전체는 접는 상자로 공개한다.
import { esc, sendAttr, scoreline, turnNote, historyTable } from '../kit.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const who = by => (by === 'me' ? '내가' : '상대가');
const whoShort = by => (by === 'me' ? '나' : by === 'opp' ? '상대' : '못 찾음');
const SHAPE_KO = ['원', '세모', '네모'], COLOR_KO = ['빨강', '노랑', '파랑'], FILL_KO = ['흰색', '회색', '검정'];
const ATTR_KO = { shape: '모양', color: '색', fill: '바탕' };
const SHAPES = [
  '<circle cx="50" cy="50" r="31"/>',
  '<polygon points="50,15 87,80 13,80"/>',
  '<rect x="20" y="20" width="60" height="60" rx="5"/>',
];
const v3 = x => (x === 0 || x === 1 || x === 2 ? x : 0);
const pos = t => t.map(i => i + 1).join('·');

/** 카드 한 장(도형 SVG + 자리 번호) */
function cardHtml(c, i, { cls = '', attrs = '', small = false } = {}) {
  const s = v3(c.shape), col = v3(c.color), f = v3(c.fill);
  const label = `${i + 1}번 ${COLOR_KO[col]} ${SHAPE_KO[s]}, ${FILL_KO[f]} 바탕`;
  return `<div class="gyulhap-card gyulhap-f${f}${small ? ' gyulhap-small' : ''} ${cls}" ${attrs} role="img" aria-label="${esc(label)}">`
    + `<span class="gyulhap-no">${i + 1}</span><svg class="gyulhap-svg gyulhap-c${col}" viewBox="0 0 100 100" aria-hidden="true">${SHAPES[s]}</svg></div>`;
}

/** 지금 판과 맞는 고르기만 받는다(다른 라운드에서 고른 것·이상한 값은 무시) */
function cleanPick(local, v) {
  const p = local.pick;
  if (local.pr !== v.round || !Array.isArray(p) || p.length > 3) return [];
  if (!p.every(i => Number.isInteger(i) && i >= 0 && i < 9) || new Set(p).size !== p.length) return [];
  return p;
}
const sortedKey = t => t.slice().sort((a, b) => a - b).join();

/** 합이 아닌 까닭: 두 장만 같은 속성 */
function whyNot(cards, t) {
  if (!cards) return '';
  const bad = Object.keys(ATTR_KO).filter(k => { const x = t.map(i => cards[i][k]); return new Set(x).size === 2; });
  return bad.length ? ` (${bad.map(k => ATTR_KO[k]).join('·')}이 둘만 같아요)` : '';
}

function lastLine(l, cards) {
  const pen = l.gain < 0 ? ' −1점' : l.gain === 0 ? ' (0점이라 그대로)' : ` +${l.gain}점`;
  if (l.type === 'gyul') return { tone: l.why === 'clear' ? 'good' : 'bad', text: `${who(l.by)} "결!" → ${l.why === 'clear' ? '정말 다 나왔어요!' : '아직 합이 남아 있어요.'}${pen}` };
  const p = pos(l.cards);
  const body = l.why === 'new' ? `${p} 합!` : l.why === 'dup' ? `${p} → 이미 나온 합이에요.` : `${p} → 합이 아니에요${whyNot(cards, l.cards)}.`;
  return { tone: l.why === 'new' ? 'good' : 'bad', text: `${who(l.by)} ${body}${pen}` };
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const me = c && c.me === 1 ? 1 : 0;
  let h = scoreline(c.meName, c.oppName, v.pts[me], v.pts[1 - me], '점');
  h += meta(v.over ? `${v.rounds}라운드 끝` : `${v.round} / ${v.rounds}라운드 · 이번 라운드 남은 행동 ${v.movesLeft}번`);

  if (v.last && !v.over && v.last.round === v.round) {
    const l = lastLine(v.last, v.cards);
    h += `<div class="last ${l.tone}"><div class="last-body">${esc(l.text)}</div></div>`;
  }

  if (!v.over && Array.isArray(v.cards)) {
    const pick = cleanPick(L, v), sel = new Set(pick);
    h += turnNote(true, pick.length < 3 ? `합이 되는 카드 3장을 누르세요 (${pick.length}/3).` : '"합!"을 누르세요. 먼저 외친 사람이 점수!');
    h += `<div class="gyulhap-board">${v.cards.map((card, i) => {
      let cls = '', attrs = '';
      if (sel.has(i)) { cls = 'gyulhap-sel'; attrs = localAttr({ pick: pick.filter(x => x !== i), pr: v.round }); }
      else if (pick.length < 3) { cls = 'gyulhap-can'; attrs = localAttr({ pick: [...pick, i], pr: v.round }); }
      else cls = 'gyulhap-off';
      return cardHtml(card, i, { cls, attrs });
    }).join('')}</div>`;
    const found = pick.length === 3 && v.found.find(f => sortedKey(f.cards) === sortedKey(pick));
    if (found) h += `<p class="hint gyulhap-warn">고른 세 장은 이미 ${found.by === 'me' ? '내가' : '상대가'} 찾은 합이에요.</p>`;
    h += '<div class="actions gyulhap-actions">';
    h += pick.length === 3 ? `<button class="primary" ${sendLocal({ type: 'hap', cards: '$pick' })}>합!</button>` : '<button class="primary" disabled>합!</button>';
    h += `<button ${localAttr({ pick: [], pr: v.round })}${pick.length ? '' : ' disabled'}>다시 고르기</button>`;
    h += `<button class="gyulhap-gyul" ${sendAttr({ type: 'gyul' })}>결!</button></div>`;

    h += `<div class="gyulhap-found"><div class="gyulhap-found-head">이번 라운드에 나온 합 <b>${v.found.length}</b>개</div>`;
    h += v.found.length
      ? `<div class="gyulhap-chips">${v.found.map(f => `<span class="gyulhap-chip gyulhap-${f.by}">${pos(f.cards)} <small>${whoShort(f.by)}</small></span>`).join('')}</div>`
      : '<p class="hint">아직 없어요.</p>';
    h += '</div>';
  }

  // 지난 라운드 판과 합 공개
  const lr = v.lastRound;
  if (lr) {
    const fresh = v.over || (v.movesLeft === v.limit && !v.found.length);
    const head = lr.end === 'gyul' ? `${who(lr.by)} "결!"로 끝냈어요 (+3점)` : `행동 ${v.limit}번을 다 써서 남은 합을 공개해요`;
    h += `<details class="gyulhap-reveal"${fresh ? ' open' : ''}><summary>${lr.round}라운드 합 ${lr.haps.length}개 · ${esc(head)}</summary>`;
    h += `<div class="gyulhap-board gyulhap-mini">${lr.cards.map((card, i) => cardHtml(card, i, { small: true })).join('')}</div>`;
    h += `<div class="gyulhap-chips">${lr.haps.map(x => `<span class="gyulhap-chip gyulhap-${x.by || 'none'}">${pos(x.cards)} <small>${whoShort(x.by)}</small></span>`).join('')}</div></details>`;
  }

  h += historyTable(['라운드', '합', '나', '상대', '끝'], v.history.slice().reverse().map(x => ({
    cells: [x.round, x.total, x.mine, x.opp, x.end === 'gyul' ? `${whoShort(x.by)} 결` : '행동 다 씀'],
  })));
  return h;
}
