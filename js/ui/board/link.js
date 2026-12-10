// 선 긋기 화면: 7×7 칸, 그은 선은 자리별 색 + 칸 중심을 잇는 SVG 선. 칸을 차례로 눌러 선을 만들고 "긋기".
// 화면 상태 c.local.lp = [[r,c], ...] (고르는 중인 선). 판이 바뀌어 안 맞으면 무시한다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { nextCells, cleanPath } from '../../games/link.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const key = p => `${p[0]},${p[1]}`;
const U = 100;   // SVG 칸 한 변 길이
const pt = p => `${(p[1] + 0.5) * U},${(p[0] + 0.5) * U}`;

export default function render(v, c) {
  const local = (c && c.local) || {};
  const me = c && c.me === 1 ? 1 : 0;
  const path = v.myTurn ? cleanPath(v, local.lp) : [];
  const picked = new Map(path.map((p, i) => [key(p), i]));
  const cand = new Set(v.myTurn ? nextCells(v, path).map(key) : []);
  const recent = new Set(v.lastOpp ? v.lastOpp.map(key) : []);
  const n = path.length;

  let h = `<div class="chips"><span>내 선 <b>${v.myLines}</b></span><span>상대 선 <b>${v.oppLines}</b></span></div>`;
  if (v.lastOpp && !v.over) h += `<p class="meta">상대가 방금 ${v.lastOpp.length}칸 선을 그었어요.</p>`;
  if (!v.over) {
    const msg = !n ? `선을 시작할 칸을 누르세요(${v.minLen}~${v.maxLen}칸).`
      : n < v.minLen ? `${n}칸 · ${v.minLen}칸까지 이어 주세요.`
      : `${n}칸 · 그을 수 있어요.${cand.size ? ` ${v.maxLen}칸까지 더 이어도 돼요.` : ''}`;
    h += turnNote(v.myTurn, msg, '상대가 선을 긋는 중…');
  } else h += `<p class="hint">${v.iWon ? '상대가 더 그을 곳이 없어요.' : '더 그을 곳이 없어요.'}</p>`;

  let grid = '';
  for (let r = 0; r < v.size; r++) for (let col = 0; col < v.size; col++) {
    const k = key([r, col]), x = v.grid[r][col];
    const cls = ['link-cell'];
    let attr = '';
    if (x === 1) cls.push('link-rock');
    else if (x >= 2) cls.push(x - 2 === me ? 'link-me' : 'link-opp');
    if (recent.has(k)) cls.push('link-recent');
    if (picked.has(k)) { cls.push('link-pick'); attr = localAttr({ lp: path.slice(0, picked.get(k)) }); }
    else if (cand.has(k)) { cls.push(n ? 'link-can' : 'link-start'); attr = localAttr({ lp: [...path, [r, col]] }); }
    grid += `<div class="${cls.join(' ')}" ${attr}></div>`;
  }

  let svg = `<svg class="link-lines" viewBox="0 0 ${v.size * U} ${v.size * U}" aria-hidden="true">`;
  for (const l of v.lines) {
    const tone = l.seat === me ? 'me' : 'opp', a = l.cells[0], b = l.cells[l.cells.length - 1];
    svg += `<polyline class="link-stroke ${tone}" points="${l.cells.map(pt).join(' ')}"/>`;
    svg += [a, b].map(p => `<circle class="link-dot ${tone}" cx="${(p[1] + 0.5) * U}" cy="${(p[0] + 0.5) * U}" r="16"/>`).join('');
  }
  if (n) svg += `<polyline class="link-preview" points="${path.map(pt).join(' ')}"/><circle class="link-dot preview" cx="${(path[0][1] + 0.5) * U}" cy="${(path[0][0] + 0.5) * U}" r="16"/>`;
  svg += '</svg>';
  h += `<div class="link-board">${grid}${svg}</div>`;

  if (v.myTurn) {
    h += `<div class="actions link-actions"><button class="primary" ${n >= v.minLen ? sendAttr({ type: 'draw', cells: path }) : 'disabled'}>긋기${n ? `(${n}칸)` : ''}</button>`;
    h += `<button ${n ? localAttr({ lp: null }) : 'disabled'}>다시</button></div>`;
    if (n) h += '<p class="hint">고른 칸을 다시 누르면 그 칸부터 취소돼요.</p>';
  }
  return h;
}
