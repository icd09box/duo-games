// 큰 틱택토 화면: 큰 3×3 안에 작은 3×3 판 9개. 지금 둘 수 있는 작은 판은 밝게(테두리), 나머지는 흐리게.
// 내 차례면 둘 수 있는 빈 칸에 점이 찍히고, 누르면 바로 보낸다(화면 상태 c.local은 쓰지 않음).
// 차지한 작은 판은 큰 ✕/○, 꽉 차서 비긴 판은 회색. 마지막 수는 고리, 이긴 큰 줄은 강조.
// 넓은 화면에서는 .ttt9-board(판)만 왼쪽에 남고 나머지(편·차례·안내)는 오른쪽으로 간다.
import { esc, sendAttr, turnNote } from '../kit.js';

/** 판·칸 자리 이름(0~8, 왼쪽 위부터 가로로) */
export const POS = ['왼쪽 위', '위', '오른쪽 위', '왼쪽', '가운데', '오른쪽', '왼쪽 아래', '아래', '오른쪽 아래'];
const mark = (m, who, extra = '') => `<span class="ttt9-mark ${m === 'X' ? 'x' : 'o'} ${who}${extra}"></span>`;

function side(name, m, who, n, active) {
  return `<div class="ttt9-side${active ? ' active' : ''}">${mark(m, who, ' mini')}<b>${esc(name)}</b><small>${n}판</small></div>`;
}

export default function render(v, c) {
  const markOf = who => (who === 'me' ? v.myMark : v.oppMark);
  const allowed = new Set(v.allowed || []);
  const line = new Set(v.line || []);
  const last = v.last;

  let h = `<div class="ttt9-sides">${side(c?.meName || '나', v.myMark, 'me', v.counts?.me ?? 0, !v.over && v.myTurn)}`
    + `${side(c?.oppName || '상대', v.oppMark, 'opp', v.counts?.opp ?? 0, !v.over && !v.myTurn)}</div>`;

  if (v.over) h += `<p class="meta">${esc(v.reason || '')}</p>`;
  else {
    const where = v.free ? '아직 안 끝난 작은 판 어디든 둘 수 있어요.' : `밝은 판(${POS[v.allowed[0]] ?? ''})에 두세요.`;
    h += turnNote(v.myTurn, where, v.free ? '상대가 생각 중… (상대는 아무 판에나 둘 수 있어요)' : '상대가 생각 중…');
    if (last) h += `<p class="meta">${last.mine ? '내가' : '상대가'} ${POS[last.b]} 판의 ${POS[last.i]} 칸에 뒀어요.</p>`;
  }

  h += `<div class="ttt9-board${!v.over && v.myTurn ? ' myturn' : ''}">`;
  for (let b = 0; b < 9; b++) {
    const st = v.boards?.[b] || 'open';
    const cls = ['ttt9-small', st];
    if (!v.over) cls.push(allowed.has(b) ? 'on' : 'off');
    if (line.has(b)) cls.push('win');
    let cells = '';
    for (let i = 0; i < 9; i++) {
      const who = v.cells?.[b]?.[i] || null;
      const can = !v.over && v.myTurn && allowed.has(b) && !who;
      const cc = ['ttt9-cell'];
      if (can) cc.push('can');
      if (last && last.b === b && last.i === i) cc.push('last');
      const attrs = can ? ` role="button" aria-label="${POS[b]} 판 ${POS[i]} 칸" ${sendAttr({ type: 'place', b, i })}` : '';
      cells += `<div class="${cc.join(' ')}"${attrs}>${who ? mark(markOf(who), who) : ''}</div>`;
    }
    const cover = st === 'me' || st === 'opp' ? `<div class="ttt9-cover">${mark(markOf(st), st, ' big')}</div>` : '';
    h += `<div class="${cls.join(' ')}">${cells}${cover}</div>`;
  }
  h += '</div>';

  if (!v.over) h += '<p class="hint">내가 둔 칸의 자리 = 상대가 다음에 둘 작은 판의 자리예요.</p>';
  return h;
}
