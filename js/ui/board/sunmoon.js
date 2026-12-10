// 해달별 컵 화면: 컵 9개를 한 줄로(열린 컵·내가 본 컵은 기호, 본 사람은 컵 아래 점: 노랑 = 나, 파랑 = 상대), 그 아래 남은 기호.
// 걸기: 먼저 거는 사람은 칩 수를 정하고(c.local.smx, 고른 컵 번호 c.local.smk가 지금 컵과 다르면 무시) 기호 버튼을 누른다.
// 나중에 거는 사람은 칩 수가 정해져 있어 기호 버튼 하나로 바로 건다.
import { esc, sendAttr, scoreline, turnNote, historyTable } from '../kit.js';
import { SYMS, SYM_KO, SYM_ICON } from '../../games/sunmoon.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const icon = x => SYM_ICON[x] || '?';                    // 화면 데이터의 기호는 표에 있는 것만 쓴다
const ko = x => SYM_KO[x] || '';
const symLabel = x => `${icon(x)} ${ko(x)}`;
const num = n => (Number.isInteger(n) ? n : 0);
const gainHtml = g => (g > 0 ? `<span class="win">+${num(g)}</span>` : `<span class="lose">−${num(-g)}</span>`);
const betHtml = b => `${icon(b.sym)} ${num(b.n)}칩 ${gainHtml(b.gain)}`;

function cupHtml(cup, i, v) {
  const cls = ['sunmoon-cup'];
  if (cup.open) cls.push('sunmoon-open');
  else if (cup.sym) cls.push(v.over ? 'sunmoon-reveal' : 'sunmoon-peek');
  if (!v.over && i === v.at) cls.push('sunmoon-now');
  const marks = (cup.iSaw ? '<i class="sunmoon-dot sunmoon-dot-me"></i>' : '') + (cup.oppSaw ? '<i class="sunmoon-dot sunmoon-dot-opp"></i>' : '');
  const label = `${i + 1}번 컵${cup.open ? ` ${ko(cup.sym)}` : cup.sym ? ` ${ko(cup.sym)}${cup.iSaw ? '(내가 봄)' : ''}` : ''}${cup.oppSaw ? ', 상대가 본 컵' : ''}${!v.over && i === v.at ? ', 지금 컵' : ''}`;
  return `<div class="${cls.join(' ')}" role="img" aria-label="${esc(label)}"><span class="sunmoon-no">${i + 1}</span>`
    + `<span class="sunmoon-body"><span class="sunmoon-face">${cup.sym ? icon(cup.sym) : '?'}</span></span><span class="sunmoon-marks">${marks}</span></div>`;
}

function board(v) {
  let h = `<div class="sunmoon-board"><div class="sunmoon-row">${v.cups.map((cup, i) => cupHtml(cup, i, v)).join('')}</div>`;
  h += `<div class="sunmoon-legend"><span class="sunmoon-left">남은 기호 ${SYMS.map(x => `<b>${icon(x)} ${num(v.left[x])}</b>`).join(' ')}</span>`;
  h += '<span class="sunmoon-keys"><i class="sunmoon-dot sunmoon-dot-me"></i> 내가 본 컵 <i class="sunmoon-dot sunmoon-dot-opp"></i> 상대가 본 컵</span></div></div>';
  return h;
}

function lastBanner(l) {
  if (!l) return '';
  const tone = l.mine.gain > 0 ? 'good' : 'bad';
  return `<div class="last ${tone}"><b>${num(l.cup) + 1}번 컵은 ${symLabel(l.sym)}</b><div class="last-body">나 ${betHtml(l.mine)} · 상대 ${betHtml(l.opp)}</div></div>`;
}

/** 걸기 칸: 먼저 거는 사람(칩 수 + 기호) / 나중에 거는 사람(기호만) / 기다리기 */
function betPanel(v, c) {
  const me = c.me, oppChips = v.chips[1 - me];
  if (v.stage === 'lead') {
    if (!v.myTurn) return '';
    const L = c.local || {}, max = Math.max(1, num(v.maxLead));
    const x = L.smk === v.at && Number.isInteger(L.smx) ? Math.min(max, Math.max(1, L.smx)) : 1;
    const step = n => localAttr({ smx: Math.min(max, Math.max(1, n)), smk: v.at });
    let h = '<div class="sunmoon-bet">';
    h += `<p class="hint">먼저 거는 칩은 1~${max}개예요. 상대는 그 두 배를 걸어야 해요.</p>`;
    h += `<div class="stepper"><button ${step(x - 1)}${x <= 1 ? ' disabled' : ''}>−1</button><b class="amount">${x}</b><button ${step(x + 1)}${x >= max ? ' disabled' : ''}>+1</button><button ${step(max)}${x >= max ? ' disabled' : ''}>최대</button></div>`;
    h += `<p class="hint">상대는 <b>${Math.min(2 * x, oppChips)}칩</b>을 걸게 돼요${2 * x > oppChips ? '(가진 칩 전부)' : ''}.</p>`;
    h += `<div class="actions sunmoon-syms">${SYMS.map(sym => `<button class="primary" ${sendAttr({ type: 'bet', sym, n: x })}>${symLabel(sym)}에 ${x}칩</button>`).join('')}</div>`;
    return h + '</div>';
  }
  if (v.stage !== 'follow' || !v.lead) return '';
  const need = num(v.need);
  if (!v.myTurn) return `<div class="sunmoon-bet"><p class="hint">내가 <b>${symLabel(v.lead.sym)}</b>에 ${num(v.lead.n)}칩을 걸었어요. 상대는 ${need}칩을 걸어요.</p></div>`;
  let h = `<div class="sunmoon-bet"><p class="sunmoon-said">상대가 <b>${symLabel(v.lead.sym)}</b>에 <b>${num(v.lead.n)}칩</b>을 걸었어요.</p>`;
  h += `<p class="hint">나는 <b>${need}칩</b>을 걸어야 해요${need < 2 * num(v.lead.n) ? '(가진 칩 전부)' : ''}. 같은 기호도 돼요.</p>`;
  h += `<div class="actions sunmoon-syms">${SYMS.map(sym => `<button class="primary" ${sendAttr({ type: 'bet', sym })}>${symLabel(sym)}에 ${need}칩</button>`).join('')}</div>`;
  return h + '</div>';
}

export default function render(v, c) {
  const me = c && c.me === 1 ? 1 : 0;
  c = { ...c, me };
  let h = scoreline(c.meName, c.oppName, v.chips[me], v.chips[1 - me], '칩');
  h += meta(v.over ? (v.end === 'broke' ? '칩이 0개가 된 사람이 나와 끝났어요.' : `${v.total}컵을 다 열었어요.`) : `${num(v.at) + 1} / ${v.total}번 컵 · 먼저 거는 사람: ${v.iLead ? '나' : '상대'}`);
  h += lastBanner(v.last);
  if (!v.over) {
    const mine = v.stage === 'lead' ? `${num(v.at) + 1}번 컵, 내가 먼저 걸어요.` : `${num(v.at) + 1}번 컵, 상대 다음으로 걸어요.`;
    h += turnNote(v.myTurn, mine, v.stage === 'lead' ? '상대가 먼저 걸 기호와 칩을 고르는 중…' : '상대가 걸 기호를 고르는 중…');
  }
  h += board(v);
  if (!v.over) h += betPanel(v, c);
  const first = ' <small class="sunmoon-first">먼저</small>';
  h += historyTable(['컵', '기호', '나', '상대'], v.history.slice().reverse().map(r => ({
    cells: [num(r.cup) + 1, icon(r.sym), betHtml(r.mine) + (r.iLed ? first : ''), betHtml(r.opp) + (r.iLed ? '' : first)],
  })));
  return h;
}
