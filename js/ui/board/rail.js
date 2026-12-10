// 레일 잇기 화면: 7×7 칸 위에 레일을 SVG 선으로 그린다. 끝에 붙은 칸을 눌러 이번 차례에 놓을 칸(최대 3칸)을 고르고 "놓기".
// 화면 상태 c.local.rp = { end, cells } (고르는 중인 칸). 판이 바뀌어 안 맞으면 무시한다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { startChoices, nextChoices, cleanPick, pickOutcome } from '../../games/rail.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const key = p => `${p[0]},${p[1]}`;
const U = 100;   // SVG 칸 한 변 길이(작은 글자 크기가 브라우저 최소 글자 크기에 걸리지 않게 크게 잡음)
const pt = p => `${(p[1] + 0.5) * U},${(p[0] + 0.5) * U}`;

export default function render(v, c) {
  const local = (c && c.local) || {};
  const pick = v.myTurn ? cleanPick(v, local.rp) : null;
  const cells = pick ? pick.cells : [];
  const picked = new Map(cells.map((p, i) => [key(p), i]));
  // 누를 수 있는 칸 → 누르면 바뀔 화면 상태
  const cand = new Map();
  if (v.myTurn && !pick) for (const { end, cell } of startChoices(v)) { if (!cand.has(key(cell))) cand.set(key(cell), { end, cells: [cell] }); }
  if (pick) for (const cell of nextChoices(v, pick.end, cells)) cand.set(key(cell), { end: pick.end, cells: [...cells, cell] });
  const outcome = pick ? pickOutcome(v, pick) : null;
  const station = new Set(v.station.map(key));
  const recent = new Set(v.last && !v.last.mine ? v.last.cells.map(key) : []);
  const ends = v.ends;

  let h = `<p class="meta">레일 <b>${v.path.length}</b>칸 · ${v.minLoop}칸부터 닫을 수 있어요</p>`;
  if (v.last && !v.last.mine && !v.over) h += `<p class="meta">상대가 레일을 ${v.last.cells.length}칸 이었어요.</p>`;
  if (!v.over) {
    let msg = `레일 끝에 붙은 칸을 눌러 1~${v.maxStep}칸 이어요.`;
    if (pick) msg = outcome === 'loop' ? `${cells.length}칸 — 이 칸에서 한 바퀴가 닫혀요!` : `${cells.length}칸 골랐어요.${cand.size ? ' 더 이어도 돼요.' : ''}`;
    h += turnNote(v.myTurn, msg, '상대가 레일을 잇는 중…');
  } else if (v.how) {
    h += `<p class="hint">${v.how === 'loop' ? (v.iWon ? '내가 한 바퀴를 닫았어요!' : '상대가 한 바퀴를 닫았어요.') : v.how === 'blocked' ? (v.iWon ? '상대가 레일을 막았어요.' : '내가 레일을 막아 버렸어요.') : (v.iWon ? '상대가 더 이을 곳이 없어요.' : '더 이을 곳이 없어요.')}</p>`;
  }

  // 칸
  let grid = '';
  for (let r = 0; r < v.size; r++) for (let col = 0; col < v.size; col++) {
    const k = key([r, col]), x = v.grid[r][col];
    const cls = ['rail-cell'];
    let attr = '';
    if (x === 1) cls.push('rail-rock');
    else if (x === 2) cls.push(station.has(k) ? 'rail-station' : 'rail-on');
    if (recent.has(k)) cls.push('rail-recent');
    if (picked.has(k)) {
      const i = picked.get(k);
      cls.push('rail-pick');
      attr = localAttr({ rp: i === 0 ? null : { end: pick.end, cells: cells.slice(0, i) } });
    } else if (cand.has(k)) {
      cls.push('rail-can');
      attr = localAttr({ rp: cand.get(k) });
    }
    grid += `<div class="${cls.join(' ')}" ${attr}></div>`;
  }

  // 레일 선(칸 중심을 잇는다)
  const n = v.size, shape = v.closed ? 'polygon' : 'polyline', pts = v.path.map(pt).join(' ');
  let svg = `<svg class="rail-lines" viewBox="0 0 ${n * U} ${n * U}" aria-hidden="true">`;
  svg += `<${shape} class="rail-bed" points="${pts}"/><${shape} class="rail-gap" points="${pts}"/>`;
  if (pick) svg += `<polyline class="rail-preview${outcome === 'blocked' ? ' bad' : ''}" points="${[ends[pick.end], ...cells].map(pt).join(' ')}"/>`;
  if (!v.closed) ends.forEach((p, i) => { svg += `<circle class="rail-endpt${pick && pick.end === i ? ' on' : ''}" cx="${(p[1] + 0.5) * U}" cy="${(p[0] + 0.5) * U}" r="17"/>`; });
  const mid = v.station[Math.floor(v.station.length / 2)];
  svg += `<text class="rail-label" x="${(mid[1] + 0.5) * U}" y="${(mid[0] + 0.2) * U}">역</text></svg>`;
  h += `<div class="rail-board${v.closed ? ' closed' : ''}">${grid}${svg}</div>`;

  if (v.myTurn) {
    if (outcome === 'blocked') h += '<p class="hint rail-warn">이대로 놓으면 더 닫을 수 없게 돼서 져요.</p>';
    h += `<div class="actions rail-actions"><button class="primary" ${pick ? sendAttr({ type: 'extend', end: pick.end, cells }) : 'disabled'}>놓기${pick ? `(${cells.length}칸)` : ''}</button>`;
    h += `<button ${pick ? localAttr({ rp: null }) : 'disabled'}>다시</button></div>`;
    h += '<p class="hint">고른 칸을 다시 누르면 그 칸부터 취소돼요.</p>';
  }
  return h;
}
