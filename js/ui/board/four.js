// 사목 화면: 세운 판 7열. 내 차례엔 열 전체가 버튼(위에 ▼)이고, 누르면 그 열에 바로 넣는다.
// 돌이 멈출 칸은 옅게 미리 보여 준다. 마지막 돌은 테두리, 이긴 넷은 강조. 화면 상태(c.local)는 쓰지 않는다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { landRow } from '../../games/four.js';

const meta = text => `<p class="meta">${esc(text)}</p>`;

function side(name, tone, stones, active, first) {
  return `<div class="four-side${active ? ' active' : ''}"><span class="four-stone ${tone} mini"></span><b>${esc(name)}</b>`
    + `<small>돌 ${stones}개${first ? ' · 먼저' : ''}</small></div>`;
}

export default function render(v, c) {
  const me = c && c.me === 1 ? 1 : 0;
  const open = new Set(v.myTurn ? v.open : []);
  const win = new Set((v.win || []).map(p => `${p[0]},${p[1]}`));
  const last = v.last;

  let h = `<div class="four-sides">${side(c.meName, 'me', v.myStones, !v.over && v.myTurn, v.iFirst)}${side(c.oppName, 'opp', v.oppStones, !v.over && !v.myTurn, !v.iFirst)}</div>`;
  if (!v.over) {
    if (last && !last.mine) h += meta(`상대가 ${last.c + 1}번째 열에 넣었어요.`);
    h += turnNote(v.myTurn, '돌을 넣을 열을 누르세요.');
  } else {
    h += `<p class="hint">${v.win ? (v.iWon ? `내 돌 ${v.need}개를 이었어요!` : `상대가 돌 ${v.need}개를 이었어요.`) : '판이 다 찼어요. 비겼어요.'}</p>`;
  }

  let cols = '';
  for (let col = 0; col < v.cols; col++) {
    const can = open.has(col), land = can ? landRow(v.grid, col) : -1;
    let cells = `<div class="four-arrow">${can ? '▼' : ''}</div>`;
    for (let r = 0; r < v.rows; r++) {
      const who = v.grid[r][col];
      const cls = ['four-cell'];
      if (r === land) cls.push('land');
      let stone = '';
      if (who !== -1) {
        const sc = ['four-stone', who === me ? 'me' : 'opp'];
        if (last && last.r === r && last.c === col) sc.push('last');
        if (win.has(`${r},${col}`)) sc.push('win');
        else if (v.win) sc.push('dim');
        stone = `<span class="${sc.join(' ')}"></span>`;
      }
      cells += `<div class="${cls.join(' ')}"><span class="four-hole">${stone}</span></div>`;
    }
    const attr = can ? ` role="button" aria-label="${col + 1}번째 열" ${sendAttr({ type: 'drop', col })}` : '';
    cols += `<div class="four-col${can ? ' can' : ''}"${attr}>${cells}</div>`;
  }
  h += `<div class="four-board">${cols}</div>`;
  if (v.myTurn && v.open.length < v.cols) h += '<p class="hint">▼가 없는 열은 꽉 찼어요.</p>';
  return h;
}
