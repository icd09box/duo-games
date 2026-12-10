// 호랑이와 염소 화면: SVG로 5×5 판 선(대각선은 전통 판대로), 점 위에 🐯·🐐.
// 염소 놓기: 빈 점 누르기 · 옮기기: 내 말 고르기(c.local.sel) → 갈 곳 누르기. 빨간 점 = 호랑이가 뛰어 잡을 수 있는 곳
import { esc, sendAttr, turnNote } from '../kit.js';
import { ADJ, N } from '../../games/tiger.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;

const PAD = 10, STEP = (100 - PAD * 2) / (N - 1);
const at = p => [+(PAD + (p % N) * STEP).toFixed(2), +(PAD + Math.floor(p / N) * STEP).toFixed(2)];
const LINES = ADJ.flatMap((qs, p) => qs.filter(q => q > p).map(q => {
  const [x1, y1] = at(p), [x2, y2] = at(q);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
})).join('');
const ICON = { t: '🐯', g: '🐐' };

export default function render(v, c) {
  const L = (c && c.local) || {};
  const isTiger = v.role === 'tiger', mine = isTiger ? 't' : 'g';
  const moves = new Map(v.moves.map(m => [m.from, m]));
  const sel = moves.has(L.sel) ? L.sel : null;                // 지금 상태와 안 맞는 선택은 무시
  const sm = sel != null ? moves.get(sel) : null;
  const jumps = new Set(sm ? sm.jump : []), steps = new Set(sm ? sm.to.filter(q => !jumps.has(q)) : []);
  const places = new Set(v.places);
  const danger = new Set(v.threats.map(t => t.over)), lands = new Set(v.threats.map(t => t.to));
  const last = v.last;

  let h = `<div class="tiger-role">나는 <b>${isTiger ? '🐯 호랑이' : '🐐 염소'}</b>예요</div>`;
  h += `<div class="tiger-stats"><div><small>잡힌 염소</small><b>${v.captured} / ${v.captureGoal}</b></div>`
    + `<div><small>손에 남은 염소</small><b>${v.hand}</b></div><div><small>판 위 염소</small><b>${v.onBoard}</b></div></div>`;
  if (v.counting) h += meta(`잡기 없이 ${v.quiet} / ${v.quietLimit}수 (다 차면 비겨요)`);

  if (!v.over) {
    let text;
    if (places.size) text = '빈 점을 눌러 염소를 놓으세요.';
    else if (sel == null) text = isTiger ? '움직일 호랑이를 고르세요.' : '옮길 염소를 고르세요.';
    else text = jumps.size ? '갈 곳을 누르세요. 빨간 칸으로 가면 염소를 잡아요.' : '갈 곳을 누르세요. 같은 말을 다시 누르면 취소돼요.';
    h += turnNote(v.myTurn, text, isTiger ? '염소가 생각 중…' : '호랑이가 생각 중…');
  }

  const pts = v.board.map((who, p) => {
    const cls = ['tiger-pt'];
    let attr = '';
    if (places.has(p)) { cls.push('can'); attr = sendAttr({ type: 'place', p }); }
    else if (jumps.has(p) || steps.has(p)) { cls.push('can'); if (jumps.has(p)) cls.push('jump'); attr = sendLocal({ type: 'move', from: '$sel', to: p }); }
    else if (moves.has(p)) { cls.push(p === sel ? 'sel' : 'pick'); attr = localAttr({ sel: p === sel ? null : p }); }
    if (who === 'g' && danger.has(p)) cls.push('danger');
    if (!who && lands.has(p) && !jumps.has(p)) cls.push('land');
    if (last && last.who !== mine) {                           // 상대가 방금 둔 곳
      if (last.to === p && who) cls.push('last');
      if (last.from === p && !who) cls.push('from');
      if (last.over === p && !who) cls.push('gone');           // 방금 잡힌 염소 자리
    }
    const inner = who ? `<span class="tiger-pc ${who}${who === mine ? ' mine' : ''}">${ICON[who]}</span>` : '<span class="tiger-dot"></span>';
    const [x, y] = at(p);
    return `<div class="${cls.join(' ')}" style="left:${x}%;top:${y}%"${attr ? ` role="button" ${attr}` : ''}>${inner}</div>`;
  }).join('');
  h += `<div class="tiger-board"><svg class="tiger-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${LINES}</svg>${pts}</div>`;

  if (!v.over && v.threats.length) h += `<p class="hint">${isTiger ? '빨간 점은 염소를 뛰어넘어 잡을 수 있는 곳이에요.' : '빨간 테두리 염소는 호랑이가 뛰어넘어 잡을 수 있어요.'}</p>`;
  return h;
}
