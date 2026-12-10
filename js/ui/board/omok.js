// 오목 화면: 15줄 나무 판(선 교차점에 돌). 판은 두 사람 모두 같은 방향으로 보여 준다(오목 판은 위아래 구분이 없어서).
// 칸이 작아서 두 번 눌러 둔다: 빈 칸을 한 번 누르면 반투명 돌로 고르고(local.pick), 그 칸을 한 번 더 누르거나 "여기 두기"를 누르면 놓는다.
// 흑의 3·3 금지 자리는 ×(두 사람 다 봄, 흑에게는 못 누르는 칸), 마지막 수는 빨간 점, 이긴 줄은 노란 테두리.
import { esc, sendAttr, turnNote } from '../kit.js';

const COLS = 'abcdefghijklmno';
const STARS = new Set(['3,3', '3,11', '11,3', '11,11', '7,7']);   // 화점
const COLOR_KO = { black: '흑', white: '백' };
const keyOf = p => `${p[0]},${p[1]}`;
const coord = p => `${COLS[p[1]]}${p[0] + 1}`;
const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;

function side(name, color, active, mine) {
  return `<div class="omok-side${active ? ' omok-active' : ''}"><span class="omok-stone omok-${color} omok-mini"></span>`
    + `<b>${esc(name)}${mine ? ' <small>(나)</small>' : ''}</b><span class="omok-color">${COLOR_KO[color]}</span></div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const N = v.board.length;
  const ban = new Set(v.ban.map(keyOf)), line = new Set((v.line || []).map(keyOf));
  const lastAt = v.last ? keyOf(v.last.at) : '';
  const iBlack = v.myColor === 'black';
  const can = (r, col) => !v.over && v.myTurn && v.board[r]?.[col] === 0 && !(iBlack && ban.has(`${r},${col}`));
  // 고른 칸: 지금 수(placed)에서 고른 것이고 아직 둘 수 있는 칸일 때만 인정(상대가 두었거나 막힌 칸이면 무시)
  const pick = Array.isArray(L.pick) && L.pick.length === 2 && Number.isInteger(L.pick[0]) && Number.isInteger(L.pick[1])
    && L.at === v.placed && can(L.pick[0], L.pick[1]) ? L.pick : null;
  const pickKey = pick ? keyOf(pick) : '';
  const tone = x => (x === 1 ? v.myColor : v.oppColor);

  let h = `<div class="omok-sides">${side(c.meName, v.myColor, !v.over && v.myTurn, true)}${side(c.oppName, v.oppColor, !v.over && !v.myTurn, false)}</div>`;
  if (!v.over) {
    h += turnNote(v.myTurn,
      pick ? `${coord(pick)}에 둘까요? 한 번 더 누르거나 "여기 두기"를 누르세요.` : `내 차례예요(${COLOR_KO[v.myColor]}). 놓을 곳을 눌러 고르세요.`,
      '상대가 생각 중…');
  }

  let cells = '';
  for (let r = 0; r < N; r++) for (let col = 0; col < N; col++) {
    const k = `${r},${col}`, val = v.board[r][col];
    const cls = ['omok-cell'];
    if (r === 0) cls.push('omok-t'); if (r === N - 1) cls.push('omok-b');
    if (col === 0) cls.push('omok-l'); if (col === N - 1) cls.push('omok-r');
    let attrs = '', inner = STARS.has(k) ? '<i class="omok-star"></i>' : '';
    if (val) {
      if (k === lastAt) cls.push('omok-last');
      if (line.has(k)) cls.push('omok-win');
      inner += `<span class="omok-stone omok-${tone(val)}"></span>`;
    } else {
      if (ban.has(k)) { cls.push('omok-ban'); inner += '<i class="omok-x" title="흑 금지(3·3)">×</i>'; }
      if (k === pickKey) {
        cls.push('omok-pick');
        attrs = ` role="button" ${sendAttr({ type: 'place', r, c: col })}`;
        inner += `<span class="omok-stone omok-${v.myColor} omok-ghost"></span>`;
      } else if (can(r, col)) {
        cls.push('omok-can');
        attrs = ` role="button" ${localAttr({ pick: [r, col], at: v.placed })}`;
        if (!ban.has(k)) inner += '<i class="omok-dot"></i>';
      }
    }
    cells += `<div class="${cls.join(' ')}"${attrs}>${inner}</div>`;
  }
  const legend = `<span class="omok-key omok-xkey">×</span> 흑 금지(3·3) · <span class="omok-key omok-lastkey"></span> 마지막 수${v.over && v.line ? ' · 노란 테두리 = 이긴 줄' : ''}`;
  h += `<div class="omok-board"><div class="omok-grid${!v.over && v.myTurn ? ' omok-myturn' : ''}">${cells}</div><p class="omok-legend">${legend}</p></div>`;

  if (pick) {
    h += `<div class="actions omok-actions"><button class="primary" ${sendAttr({ type: 'place', r: pick[0], c: pick[1] })}>여기 두기 (${coord(pick)})</button>`
      + `<button ${localAttr({ pick: null })}>다시 고르기</button></div>`;
  }
  const lastText = v.last ? `${v.last.mine ? '내' : '상대'} 마지막 수 ${coord(v.last.at)}` : '아직 둔 수가 없어요';
  h += `<p class="hint">${v.placed}수째 · ${esc(lastText)}${v.ban.length ? ` · 흑 금지 자리 ${v.ban.length}곳` : ''}<br><small>칸 이름: a~o 왼→오 · 1~15 위→아래</small></p>`;
  return h;
}
