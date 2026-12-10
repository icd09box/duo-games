// 만칼라 화면: 아래 줄 = 내 구멍(왼→오), 위 줄 = 상대 구멍(오→왼), 오른쪽 끝 내 창고 · 왼쪽 끝 상대 창고.
// 내 구멍을 누르면(c.local.sel) 뿌릴 길을 미리 보여 주고, 같은 구멍을 한 번 더 누르거나 [뿌리기]를 누르면 보낸다.
// 미리보기는 게임 모듈의 sow를 내 기준으로 돌린 판(view.board)에 자리 0으로 불러 계산한다.
import { esc, scoreline, turnNote } from '../kit.js';
import { sow } from '../../games/mancala.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const MAX_DOTS = 12;
const dots = n => `<span class="mancala-seeds">${'<i></i>'.repeat(Math.min(n, MAX_DOTS))}</span>`;

/** 마지막 수 한 줄 */
function lastText(v) {
  const e = v.log[v.log.length - 1];
  if (!e) return '';
  let t = `${e.mine ? '내가' : '상대가'} 씨앗 ${e.seeds}개를 뿌렸어요`;
  if (e.captured) t += ` · 맞은편 ${e.captured}개를 잡았어요`;
  if (e.again && !v.over) t += ' · 창고에 끝나 한 번 더';
  return t + '.';
}

/** 미리보기 설명 */
function previewText(v, sel, p) {
  const seeds = v.board[sel];
  const gain = p.board[6] - v.board[6];
  let t = `씨앗 ${seeds}개 → `;
  if (p.again) t += '마지막이 내 창고에 들어가요. 한 번 더!';
  else if (p.capture) t += `내 쪽 빈 구멍에 끝나서 맞은편 ${p.capture.n}개와 함께 ${p.capture.n + 1}개를 가져와요.`;
  else if (p.last < 6) t += '내 구멍에서 끝나요.';
  else t += '상대 구멍에서 끝나요.';
  if (gain) t += ` (내 창고 +${gain})`;
  return t;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const sel = v.myTurn && v.can.includes(L.sel) && L.selAt === v.moves ? L.sel : null;   // 지난 차례에 고른 구멍은 무시
  const pre = sel != null ? sow(v.board, 0, sel) : null;
  const can = new Set(v.can);

  // 칸마다 붙일 표시: 미리보기가 있으면 미리보기만, 없으면 마지막 수
  const marks = Array.from({ length: 14 }, () => []);
  const plus = Array(14).fill(0);
  if (pre) {
    for (const i of pre.path) plus[i]++;
    pre.path.forEach(i => marks[i].push('mancala-pre'));
    marks[pre.last].push('mancala-pre-end');
    if (pre.capture) marks[pre.capture.opp].push('mancala-pre-cap');
  } else if (v.last) {
    marks[v.last.from].push('mancala-from');
    v.last.path.forEach(i => marks[i].push('mancala-path'));
    marks[v.last.path[v.last.path.length - 1]].push('mancala-end');
    if (v.last.capture) { marks[v.last.capture.at].push('mancala-cap'); marks[v.last.capture.opp].push('mancala-cap'); }
  }
  const cls = i => [...new Set(marks[i])].join(' ');

  let h = scoreline(c.meName, c.oppName, v.myStore, v.oppStore, '창고 씨앗');
  if (!v.over) {
    const again = v.last && v.last.again;
    const mine = sel != null ? '길을 확인하고 같은 구멍을 한 번 더 누르거나 [뿌리기]를 누르세요.'
      : again && v.last.mine ? '한 번 더! 씨앗을 뿌릴 내 구멍(아래 줄)을 고르세요.' : '씨앗을 뿌릴 내 구멍(아래 줄)을 고르세요.';
    h += turnNote(v.myTurn, mine, again && !v.last.mine ? '상대가 한 번 더 하는 중…' : '상대가 생각 중…');
  }
  const lt = lastText(v);
  if (lt) h += `<div class="last"><div class="last-body">${esc(lt)}</div></div>`;

  // 판: 왼쪽 상대 창고 · 위 줄 상대 구멍(오→왼 = 12…7) · 아래 줄 내 구멍(0…5) · 오른쪽 내 창고
  let cells = `<div class="mancala-store mancala-theirs ${cls(13)}" style="grid-row:1 / 3;grid-column:1"><small>상대<br>창고</small><b>${v.oppStore}</b></div>`;
  for (let k = 0; k < 6; k++) {
    const i = 12 - k;
    cells += `<div class="mancala-pit mancala-theirs ${cls(i)}" style="grid-row:1;grid-column:${k + 2}"><b class="mancala-n">${v.board[i]}</b>${dots(v.board[i])}${plus[i] ? `<em class="mancala-plus">+${plus[i]}</em>` : ''}</div>`;
  }
  for (let i = 0; i < 6; i++) {
    const k = [cls(i)];
    let attrs = '';
    if (can.has(i)) {
      if (i === sel) { k.push('mancala-sel'); attrs = ` role="button" ${sendLocal({ type: 'sow', pit: '$sel' })}`; }
      else { k.push('mancala-can'); attrs = ` role="button" ${localAttr({ sel: i, selAt: v.moves })}`; }
    }
    cells += `<div class="mancala-pit mancala-mine ${k.join(' ')}" style="grid-row:2;grid-column:${i + 2}"${attrs}><b class="mancala-n">${v.board[i]}</b>${dots(v.board[i])}${plus[i] ? `<em class="mancala-plus">+${plus[i]}</em>` : ''}</div>`;
  }
  cells += `<div class="mancala-store mancala-mine ${cls(6)}" style="grid-row:1 / 3;grid-column:8"><small>내<br>창고</small><b>${v.myStore}</b>${plus[6] ? `<em class="mancala-plus">+${plus[6]}</em>` : ''}</div>`;
  h += `<div class="mancala-board${!v.over && v.myTurn ? ' mancala-myturn' : ''}"><div class="mancala-grid">${cells}</div>`
    + '<div class="mancala-legend">아래 줄 → 내 창고 → 위 줄 ← (상대 창고는 건너뛰어요)</div></div>';

  if (pre) {
    h += `<p class="mancala-preview">${esc(previewText(v, sel, pre))}</p>`;
    h += `<div class="actions mancala-actions"><button class="primary" ${sendLocal({ type: 'sow', pit: '$sel' })}>씨앗 ${v.board[sel]}개 뿌리기</button><button ${localAttr({ sel: null })}>다시 고르기</button></div>`;
  }
  if (v.over && v.sweep && v.sweep.mine + v.sweep.opp) h += meta(`끝날 때 남은 씨앗: 내 쪽 ${v.sweep.mine}개 → 내 창고 · 상대 쪽 ${v.sweep.opp}개 → 상대 창고`);
  else if (!v.over) h += meta(`${v.moves} / ${v.maxMoves}번 뿌림 · 내 쪽 씨앗 ${v.board.slice(0, 6).reduce((a, b) => a + b, 0)}개 · 상대 쪽 ${v.board.slice(7, 13).reduce((a, b) => a + b, 0)}개`);

  const rows = v.log.slice(-12).reverse().map(e => `<tr class="${e.mine ? 'mine' : ''}"><td>${e.n}</td><td>${e.mine ? '나' : '상대'}</td><td>${e.seeds}개</td>`
    + `<td>${[e.captured ? `${e.captured}개 잡음` : '', e.again ? '한 번 더' : ''].filter(Boolean).join(' · ') || '–'}</td></tr>`).join('');
  if (rows) h += `<details class="history" open><summary>기록</summary><table><tr><th>수</th><th>누가</th><th>뿌린 씨앗</th><th>결과</th></tr>${rows}</table></details>`;
  return h;
}
