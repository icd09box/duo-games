// 장기 화면: 내 쪽이 아래로 오게 판을 그린다(한이면 180도 돌려서). 말은 팔각형, 초는 초록·한은 빨강.
// 차림 고르기: 4가지 중 하나를 누르면 내 쪽에 마·상이 옅게 미리 보이고, "이 차림으로"를 누르면 보낸다.
// 두기: 말 고르기 → 갈 곳에 점(잡을 수 있는 곳은 고리) → 누르면 보낸다. 마지막 수는 파란 표시, 장군 받은 궁은 빨갛게.
// 넓은 화면에서는 .janggi-board(판)만 왼쪽에 남고 나머지(편·차례·차림·잡은 말)는 오른쪽으로 간다.
import { esc, turnNote } from '../kit.js';
import { ROWS, COLS, SETUPS, VALUE, HAN_BONUS, setupPieces } from '../../games/janggi.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1];
const has = (list, p) => list.some(x => same(x, p));
const NAME = { cha: '차', po: '포', ma: '마', sang: '상', sa: '사' };
const SIDE_KO = { cho: '초', han: '한' };
const SIZE = { gung: 'lg', cha: 'md', po: 'md', ma: 'md', sang: 'md', sa: 'sm', jol: 'sm' };
const otherSide = sd => (sd === 'cho' ? 'han' : 'cho');
/** 말 한 글자: 궁은 초/한, 졸은 초 편이면 졸·한 편이면 병 */
export const pieceName = (p, side) => (p === 'gung' ? SIDE_KO[side] : p === 'jol' ? (side === 'cho' ? '졸' : '병') : NAME[p] || '?');
/** 받침 있으면 '을', 없으면 '를' */
const eul = w => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '을' : '를');
const num = n => String(Math.round(n * 10) / 10);

// 판 선: 가로 10줄·세로 9줄 + 궁성 대각선(판이 점대칭이라 뒤집어도 같은 그림)
const LINES_SVG = (() => {
  let d = '';
  for (let r = 0; r < ROWS; r++) d += `M.5 ${r + 0.5}H${COLS - 0.5}`;
  for (let c = 0; c < COLS; c++) d += `M${c + 0.5} .5V${ROWS - 0.5}`;
  d += 'M3.5 .5L5.5 2.5M5.5 .5L3.5 2.5M3.5 7.5L5.5 9.5M5.5 7.5L3.5 9.5';
  return `<svg class="janggi-lines" viewBox="0 0 ${COLS} ${ROWS}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
})();

function piece(p, side, extra = '') {
  return `<span class="janggi-pc ${side} ${SIZE[p] || 'md'}${extra}"><b>${esc(pieceName(p, side))}</b></span>`;
}

function lastText(l, me) {
  if (!l) return '';
  const side = l.mine ? me : otherSide(me), n = pieceName(l.p, side);
  let t = `${l.mine ? '내가' : '상대가'} ${n}${eul(n)} 움직였어요`;
  if (l.cap) { const cn = pieceName(l.cap, otherSide(side)); t += ` · ${cn}${eul(cn)} 잡았어요`; }
  return t + (l.check ? '. 장군!' : '.');
}

function sideBox(name, side, pts, active, mine) {
  const sub = `${SIDE_KO[side]} · ${side === 'cho' ? '먼저' : `덤 ${HAN_BONUS}`} · ${num(pts)}점`;
  return `<div class="janggi-side ${mine ? 'me' : 'opp'}${active ? ' active' : ''}">${piece('gung', side, ' mini')}`
    + `<span class="janggi-who"><b>${esc(name)}</b><small>${esc(sub)}</small></span></div>`;
}

const byValue = list => list.slice().sort((a, b) => (VALUE[b] || 0) - (VALUE[a] || 0));
function capRow(label, list, side) {
  const body = list.length ? byValue(list).map(p => piece(p, side, ' mini')).join('') : '<span class="janggi-none">없음</span>';
  return `<div class="janggi-caprow"><small>${esc(label)}</small>${body}</div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const me = v.side === 'han' ? 'han' : 'cho', op = otherSide(me);
  const setup = v.stage === 'setup', play = !setup && !v.over;
  const moves = play && v.myTurn ? v.moves || [] : [];
  // 고른 말(지금 상태와 맞을 때만)
  const mv = moves.find(m => same(m.from, L.from)) || null;
  const targets = mv ? mv.to : [];
  // 차림 미리보기: 이미 보낸 것, 아니면 화면에서 고른 것
  const okPick = x => Number.isInteger(x) && x >= 0 && x < SETUPS.length;
  const preview = !setup ? null : okPick(v.myPick) ? v.myPick : v.myTurn && okPick(L.setup) ? L.setup : null;
  const ghosts = {};
  if (preview !== null) for (const g of setupPieces(me, preview)) ghosts[`${g.r},${g.c}`] = g.p;

  // 편·점수
  const turnMe = !v.over && v.myTurn, turnOpp = !v.over && !setup && !v.myTurn;
  let h = `<div class="janggi-sides">${sideBox(c?.meName || '나', me, v.points?.me ?? 0, turnMe, true)}${sideBox(c?.oppName || '상대', op, v.points?.opp ?? 0, turnOpp, false)}</div>`;

  // 차례·장군·마지막 수
  if (v.over) h += `<p class="meta">${esc(v.reason || '')}</p>`;
  else if (setup) {
    h += turnNote(v.myTurn, '마·상 차림을 골라 주세요.', '상대가 차림을 고르는 중…');
  } else {
    h += turnNote(v.myTurn, mv ? '갈 곳을 누르세요.' : '움직일 말을 고르세요.');
    if (v.myCheck) h += '<p class="janggi-check">장군! 궁을 피하거나 막아야 해요.</p>';
    else if (v.oppCheck) h += '<p class="janggi-check">장군!</p>';
  }
  if (!setup) h += `<p class="meta">${esc(lastText(v.last, me))}${v.last ? ' · ' : ''}${v.ply} / ${v.maxPly}수</p>`;

  // 판
  h += `<div class="janggi-board${play && v.myTurn ? ' myturn' : ''}"><div class="janggi-grid">${LINES_SVG}`;
  for (let dr = 0; dr < ROWS; dr++) for (let dc = 0; dc < COLS; dc++) {
    const r = v.flip ? ROWS - 1 - dr : dr, col = v.flip ? COLS - 1 - dc : dc, at = [r, col];
    const p = v.board?.[r]?.[col] || null;
    const cls = ['janggi-cell'];
    let attrs = '', inner = '';
    if (p) inner = piece(p.p, p.mine ? me : op);
    else if (ghosts[`${r},${col}`]) inner = piece(ghosts[`${r},${col}`], me, ' ghost');
    if (v.last) { if (same(v.last.from, at)) cls.push('from'); if (same(v.last.to, at)) cls.push('to'); }
    if (p && p.p === 'gung' && (p.mine ? v.myCheck : v.oppCheck)) cls.push('check');
    if (has(targets, at)) {
      cls.push('can'); if (p) cls.push('cap');
      attrs = sendLocal({ type: 'move', from: '$from', to: at });
    } else if (p && p.mine && moves.some(m => same(m.from, at))) {
      const on = !!mv && same(mv.from, at);
      cls.push('pick'); if (on) cls.push('sel');
      attrs = localAttr(on ? { from: null } : { from: at });
    }
    h += `<div class="${cls.join(' ')}" ${attrs}>${inner}</div>`;
  }
  h += '</div></div>';

  // 차림 고르기
  if (setup && !v.over) {
    h += '<div class="janggi-setup">';
    if (v.myTurn) {
      h += '<div class="janggi-opts">' + SETUPS.map((name, i) => `<button class="janggi-opt${preview === i ? ' sel' : ''}" ${localAttr({ setup: i })}>`
        + [...name].map(ch => piece(ch === '마' ? 'ma' : 'sang', me, ' mini')).join('') + '</button>').join('') + '</div>';
      h += `<div class="actions janggi-acts"><button class="primary" ${preview !== null ? sendLocal({ type: 'setup', pick: '$setup' }) : 'disabled'}>이 차림으로</button></div>`;
      h += `<p class="hint">글자는 내 쪽에서 볼 때 왼쪽부터예요. ${v.oppPicked ? '상대는 이미 골랐어요.' : '상대도 지금 고르는 중이에요.'}</p>`;
    } else if (okPick(v.myPick)) {
      h += `<p class="hint">내 차림: ${esc(SETUPS[v.myPick])} · 상대가 고르면 바로 시작해요. 상대 차림은 그때 보여요.</p>`;
    }
    h += '</div>';
  } else {
    h += `<div class="janggi-caps">${capRow('내가 잡은 말', v.myCaps || [], op)}${capRow('상대가 잡은 말', v.oppCaps || [], me)}</div>`;
  }
  return h;
}
