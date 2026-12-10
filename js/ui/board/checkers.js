// 체커 화면: 내 말이 아래로 오게(자리1이면 판을 180° 돌려) 그린다.
// 움직일 수 있는 말 누르기 → 갈 칸에 점 → 점을 누르면 보냄. 잡아야 하는 차례엔 잡을 수 있는 말을 빨간 고리로 강조.
// 연속 잡기 중이거나 움직일 수 있는 말이 하나뿐이면 그 말이 저절로 골라져 갈 칸만 누르면 된다(한 칸씩 이어서).
// 마지막 수는 지나간 칸을 밝게, 잡힌 말 자리는 ×로 표시.
import { esc, sendAttr, turnNote } from '../kit.js';
import { same } from '../../games/checkers.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const COLOR_KO = { black: '검은 말', red: '빨간 말' };
const has = (list, p) => list.some(x => same(x, p));

function side(name, color, count, kings, active, mine) {
  return `<div class="checkers-side${active ? ' checkers-active' : ''}"><span class="checkers-pc checkers-${color} checkers-mini"></span>`
    + `<b>${esc(name)}${mine ? ' <small>(나)</small>' : ''}</b><span class="checkers-count">${count}</span>${kings ? `<small class="checkers-kings">왕 ${kings}</small>` : ''}</div>`;
}

function lastText(l) {
  if (!l) return '아직 둔 수가 없어요';
  const who = l.mine ? '내' : '상대';
  let t = l.caps.length ? `${who} 마지막 수 · ${l.caps.length}개 잡음` : `${who} 마지막 수 · 한 칸 이동`;
  if (l.crowned) t += ' · 왕 됨';
  if (!l.done) t += ' (이어 잡는 중)';
  return t;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  // 고른 말: 연속 잡기 중인 말 > 하나뿐인 말 > 화면 상태(지금 둘 수 있는 말일 때만)
  let sel = null, fromLocal = false;
  if (v.myTurn) {
    if (v.chain) sel = v.chain;
    else if (v.moves.length === 1) sel = v.moves[0].from;
    else if (v.moves.some(m => same(m.from, L.sel))) { sel = L.sel; fromLocal = true; }
  }
  const mv = sel ? v.moves.find(m => same(m.from, sel)) : null;
  const targets = mv ? mv.to : [];
  const last = v.last, path = last ? last.path : [], caps = last ? last.caps : [];

  let h = `<div class="checkers-sides">${side(c.meName, v.myColor, v.myCount, v.myKings, !v.over && v.myTurn, true)}${side(c.oppName, v.oppColor, v.oppCount, v.oppKings, !v.over && !v.myTurn, false)}</div>`;
  if (v.over) {
    const why = v.end === 'all' ? (v.winner === 'me' ? '상대 말을 다 잡았어요.' : '내 말이 다 잡혔어요.')
      : v.end === 'stuck' ? (v.winner === 'me' ? '상대가 더 움직일 수 없어요.' : '내가 더 움직일 수 없어요.')
        : `잡기·왕 되기 없이 ${v.quietMax}수가 지나 비겼어요.`;
    h += `<p class="meta">${esc(why)}</p>`;
  } else {
    let note = `내 차례예요(${COLOR_KO[v.myColor] || ''}). 움직일 말을 고르세요.`;
    if (v.chain) note = '이어서 잡아야 해요. 점이 찍힌 칸을 누르세요.';
    else if (mv) note = '갈 칸을 누르세요.';
    else if (v.mustJump) note = '잡을 수 있는 말이 있어요. 빨간 고리 말을 골라 꼭 잡아야 해요.';
    h += turnNote(v.myTurn, note, v.chain ? '상대가 이어서 잡는 중…' : '상대가 생각 중…');
    if (v.myTurn && v.mustJump && !v.chain && mv) h += '<p class="checkers-alert">잡기 차례예요. 다른 칸으로는 못 가요.</p>';
  }

  let cells = '';
  for (let dr = 0; dr < 8; dr++) for (let dc = 0; dc < 8; dc++) {
    const r = v.flip ? 7 - dr : dr, col = v.flip ? 7 - dc : dc, at = [r, col];
    const val = v.board[r][col];
    const isDark = (r + col) % 2 === 1;
    const cls = ['checkers-cell', isDark ? 'checkers-dark' : 'checkers-light'];
    let attrs = '', inner = '';
    if (isDark) {
      if (has(path, at)) cls.push('checkers-last');
      if (has(targets, at)) {
        cls.push('checkers-can'); if (mv.jump) cls.push('checkers-jump');
        attrs = ` role="button" ${fromLocal ? sendLocal({ type: 'move', from: '$sel', to: at }) : sendAttr({ type: 'move', from: sel, to: at })}`;
        inner = '<i class="checkers-dot"></i>';
      } else if (val > 0 && v.myTurn && v.moves.some(m => same(m.from, at))) {
        const on = same(sel, at);
        cls.push('checkers-pick'); if (v.mustJump) cls.push('checkers-must'); if (on) cls.push('checkers-sel');
        if (!v.chain && v.moves.length > 1) attrs = ` role="button" ${localAttr(on ? { sel: null } : { sel: at })}`;
      }
      if (val) {
        const color = val > 0 ? v.myColor : v.oppColor, king = Math.abs(val) === 2;
        inner += `<span class="checkers-pc checkers-${color}${king ? ' checkers-king' : ''}">${king ? '<b>왕</b>' : ''}</span>`;
      } else if (has(caps, at)) inner += '<i class="checkers-x"></i>';
    }
    cells += `<div class="${cls.join(' ')}"${attrs}>${inner}</div>`;
  }
  h += `<div class="checkers-board${!v.over && v.myTurn ? ' checkers-myturn' : ''}">${cells}</div>`;

  const quiet = !v.over && v.quiet >= v.quietMax / 2 ? ` · 잡기·왕 되기 없이 ${v.quiet}/${v.quietMax}수` : '';
  h += `<p class="hint">${esc(lastText(last))}${quiet} · <span class="checkers-key checkers-dotkey"></span> 갈 수 있는 칸 · <span class="checkers-key checkers-lastkey"></span> 마지막 수</p>`;
  h += `<p class="meta">내가 잡은 말 ${v.myTaken} · 상대가 잡은 말 ${v.oppTaken} · ${v.ply}수</p>`;

  const rows = v.log.slice(-12).reverse().map(e => `<tr class="${e.mine ? 'checkers-minerow' : ''}"><td>${e.n}</td><td>${e.mine ? '나' : '상대'}</td>`
    + `<td>${e.caps ? `${e.caps}개 잡음` : '한 칸 이동'}${e.crowned ? ' · 왕 됨' : ''}</td></tr>`).join('');
  if (rows) h += `<details class="history" open><summary>기록</summary><table><tr><th>수</th><th>누가</th><th>한 일</th></tr>${rows}</table></details>`;
  return h;
}
