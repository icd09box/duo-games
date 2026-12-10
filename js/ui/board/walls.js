// 벽 쌓기 화면: 13×13 격자(칸과 벽 자리를 번갈아). 판 테두리 = 원래 있는 벽.
// 놓기 단계: 빈 칸 누르기. 본 단계: 말 누르기 → 갈 칸 누르기(제자리면 그 말을 한 번 더) → 벽 세울 변 누르기.
import { esc, scoreline, turnNote, sendAttr } from '../kit.js';
import { wallSlot, ownerAt } from '../../games/walls.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1];
const meta = text => `<p class="meta">${esc(text)}</p>`;
const SIDE_KO = { n: '↑ 위', s: '↓ 아래', w: '← 왼쪽', e: '→ 오른쪽' };
const pc = (who, extra = '') => `<span class="walls-pc ${who}${extra}"></span>`;

export default function render(v, c) {
  const me = c.me, op = 1 - me, N = v.n, L = c.local || {};
  // 고른 말·갈 칸(지금 상태와 맞을 때만)
  const mv = v.myTurn && v.phase === 'main' ? v.moves.find(m => same(m.from, L.pc)) : null;
  const dest = mv ? mv.to.find(d => same(d.at, L.to)) || null : null;
  const canPlace = v.myTurn && v.phase === 'place';
  const wallSend = side => sendLocal({ type: 'move', from: '$pc', to: '$to', wall: side });
  const wallBtn = {};   // 'h r-c' → 변
  if (dest) for (const side of dest.walls) { const w = wallSlot(dest.at[0], dest.at[1], side); wallBtn[`${w.k}${w.r}-${w.c}`] = side; }
  const lw = v.last && v.last.wall;

  let h = scoreline(c.meName, c.oppName, v.score[me], v.score[op], '칸');
  if (v.phase === 'place') h += meta(`말 더 놓기 · 나 ${v.placeLeft[me]}개 · 상대 ${v.placeLeft[op]}개 남음`);
  else h += meta('점수 = 내 말만 있는 구역의 칸 수');
  if (v.skipped != null && !v.over) h += `<p class="hint">${v.skipped === me ? '벽을 세울 말이 없어 내 차례를 건너뛰었어요.' : '상대가 벽을 세울 말이 없어 차례를 건너뛰었어요.'}</p>`;
  if (!v.over) {
    let note = '말을 놓을 빈 칸을 누르세요.';
    if (v.phase === 'main') note = dest ? '벽을 세울 변을 고르세요.' : mv ? '갈 칸을 누르세요. 제자리면 그 말을 한 번 더.' : '움직일 내 말을 고르세요.';
    h += turnNote(v.myTurn, note);
  }

  h += '<div class="walls-board">';
  for (let i = 0; i < 2 * N - 1; i++) for (let j = 0; j < 2 * N - 1; j++) {
    if (i % 2 === 0 && j % 2 === 0) {
      const r = i / 2, col = j / 2, at = [r, col], o = ownerAt(v, r, col), a = v.area[r][col];
      const cls = ['walls-cell'];
      if (a === me) cls.push('a-me'); else if (a === op) cls.push('a-op');
      if (v.last && same(v.last.to, at)) cls.push('last');
      let attrs = '';
      if (canPlace && o < 0) { cls.push('can'); attrs = sendAttr({ type: 'place', to: at }); }
      else if (mv && mv.to.some(d => same(d.at, at))) { cls.push('can'); attrs = localAttr({ to: at }); }
      else if (v.myTurn && o === me && v.moves.some(m => same(m.from, at))) { cls.push('pick'); attrs = localAttr({ pc: at, to: null }); }
      if (mv && same(mv.from, at)) cls.push('sel');
      if (dest && same(dest.at, at)) cls.push('dest');
      // 말: 갈 칸을 골랐으면 미리 옮겨 그린다
      let body = o >= 0 ? pc(o === me ? 'me' : 'op') : '';
      if (dest && !same(dest.at, mv.from)) {
        if (same(at, mv.from)) body = pc('me', ' vacated');
        else if (same(at, dest.at)) body = pc('me', ' moved');
      }
      h += `<div class="${cls.join(' ')}" ${attrs}>${body}</div>`;
    } else if (i % 2 === 1 && j % 2 === 1) {
      // 벽 기둥: 붙은 벽이 있으면 채워서 벽이 이어져 보이게
      const r = (i - 1) / 2, col = (j - 1) / 2;
      const on = v.hw[r][col] != null || v.hw[r][col + 1] != null || v.vw[r][col] != null || v.vw[r + 1][col] != null;
      h += `<div class="walls-post${on ? ' on' : ''}"></div>`;
    } else {
      const k = i % 2 === 0 ? 'v' : 'h';
      const r = k === 'v' ? i / 2 : (i - 1) / 2, col = k === 'v' ? (j - 1) / 2 : j / 2;
      const built = (k === 'h' ? v.hw : v.vw)[r][col] != null, side = wallBtn[`${k}${r}-${col}`];
      const cls = ['walls-w', k];
      if (built) cls.push('on');
      if (lw && lw.k === k && lw.r === r && lw.c === col) cls.push('last');
      if (side) cls.push('can');
      h += `<div class="${cls.join(' ')}" ${side ? wallSend(side) : ''}></div>`;
    }
  }
  h += '</div>';

  if (dest) h += `<div class="actions walls-sides">${dest.walls.map(sd => `<button class="primary" ${wallSend(sd)}>${SIDE_KO[sd]}에 벽</button>`).join('')}<button ${localAttr({ pc: null, to: null })}>다시 고르기</button></div>`;
  else if (mv) h += `<div class="actions walls-sides"><button ${localAttr({ pc: null, to: null })}>다시 고르기</button></div>`;
  h += '<div class="walls-legend"><span><i class="me"></i>내 말·내 땅</span><span><i class="op"></i>상대 말·상대 땅</span></div>';
  return h;
}
