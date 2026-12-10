// 리버시 화면: 초록 8×8 판. 둘 수 있는 칸엔 점(누르면 바로 둠), 마지막 수엔 빨간 점, 방금 뒤집힌 돌엔 옅은 고리.
// 판은 두 사람 모두 같은 방향으로 보여 준다(리버시 판은 위아래 구분이 없어서).
import { esc, sendAttr, turnNote } from '../kit.js';

const COLOR_KO = { black: '검은 돌', white: '흰 돌' };
const COLS = 'abcdefgh';
const keyOf = p => `${p[0]},${p[1]}`;
const coord = p => `${COLS[p[1]]}${p[0] + 1}`;

function side(name, color, count, active, mine) {
  return `<div class="reversi-side${active ? ' reversi-active' : ''}"><span class="reversi-stone reversi-${color} reversi-mini"></span>`
    + `<b>${esc(name)}${mine ? ' <small>(나)</small>' : ''}</b><span class="reversi-count">${count}</span></div>`;
}

export default function render(v, c) {
  const mine = v.myColor, theirs = v.oppColor;
  const moves = new Set(v.moves.map(keyOf));
  const last = v.last, lastAt = last ? keyOf(last.at) : '', flipped = new Set(last ? last.flipped.map(keyOf) : []);
  const tone = x => (x === 1 ? mine : theirs);

  let h = `<div class="reversi-sides">${side(c.meName, mine, v.myCount, !v.over && v.myTurn, true)}${side(c.oppName, theirs, v.oppCount, !v.over && !v.myTurn, false)}</div>`;
  if (!v.over) {
    h += turnNote(v.myTurn, `내 차례예요(${COLOR_KO[mine]}). 점이 찍힌 칸을 누르면 바로 둬요.`, '상대가 생각 중…');
    if (v.passed === 'opp') h += '<p class="reversi-pass">상대가 둘 곳이 없어 넘어갔어요. 한 번 더 두세요.</p>';
    else if (v.passed === 'me') h += '<p class="reversi-pass">내가 둘 곳이 없어 차례가 넘어갔어요.</p>';
  }

  let cells = '';
  for (let r = 0; r < 8; r++) for (let col = 0; col < 8; col++) {
    const k = `${r},${col}`, val = v.board[r][col];
    const cls = ['reversi-cell'];
    let attrs = '', inner = '';
    if (val) {
      if (k === lastAt) cls.push('reversi-last');
      if (flipped.has(k)) cls.push('reversi-flip');
      inner = `<span class="reversi-stone reversi-${tone(val)}"></span>`;
    } else if (moves.has(k)) {
      cls.push('reversi-can');
      attrs = ` role="button" ${sendAttr({ type: 'place', r, c: col })}`;
      inner = '<i class="reversi-dot"></i>';
    }
    cells += `<div class="${cls.join(' ')}"${attrs}>${inner}</div>`;
  }
  h += `<div class="reversi-board${!v.over && v.myTurn ? ' reversi-myturn' : ''}">${cells}</div>`;

  const lastText = last ? `${last.mine ? '내' : '상대'} 마지막 수 ${coord(last.at)} · ${last.flipped.length}개 뒤집음` : '아직 둔 수가 없어요';
  h += `<p class="hint">${esc(lastText)} · <span class="reversi-key reversi-dotkey"></span> 둘 수 있는 곳 · <span class="reversi-key reversi-lastkey"></span> 마지막 수</p>`;

  const rows = v.log.slice(-12).reverse().map(e => `<tr class="${e.mine ? 'mine' : ''}"><td>${e.pass ? '–' : e.n}</td><td>${e.mine ? '나' : '상대'}</td>`
    + `<td>${e.pass ? '둘 곳이 없어 넘어감' : `${coord(e.at)} · ${e.flips}개 뒤집음`}</td></tr>`).join('');
  if (rows) h += `<details class="history" open><summary>기록 (칸 이름: a~h 왼→오 · 1~8 위→아래)</summary><table><tr><th>수</th><th>누가</th><th>한 일</th></tr>${rows}</table></details>`;
  return h;
}
