// 육각 숫자 화면: 육각 칸 19개(뾰족한 꼭짓점이 위). 외우기(숫자 전체 + 남은 시간) → 맞히기(세 칸을 차례로 눌러 "고르기" 또는 "없어요").
// 고른 칸은 c.local.hx(칸 번호 배열)·c.local.hxT(고른 때의 차례 수)에 둔다. 차례가 바뀌면 무시한다.
import { esc, sendAttr, scoreline, turnNote } from '../kit.js';
import { CELLS, LINES } from '../../games/hexagon.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const keyOf = cells => cells.slice().sort((x, y) => x - y).join(',');

// 칸 중심(판 너비·높이에 대한 %): 가로 = (q + r/2 + 2.5) × 20, 세로 = (1.5r + 4) × 12.5
const AT = CELLS.map(([q, r]) => [+((q + r / 2 + 2.5) * 20).toFixed(3), +((1.5 * r + 4) * 12.5).toFixed(3)]);

/** 지금 차례에 고른 칸. 지난 차례 선택·이상한 값은 버린다 */
function cleanSel(L, v) {
  if (v.stage !== 'play' || !v.myTurn || L.hxT !== v.turns || !Array.isArray(L.hx)) return [];
  const out = [];
  for (const i of L.hx) if (Number.isInteger(i) && i >= 0 && i < CELLS.length && !out.includes(i) && out.length < 3) out.push(i);
  return out;
}

/** 지난 행동 띠 */
function lastBanner(l, nums) {
  if (!l) return '';
  const who = l.who === 'me' ? '내가' : '상대가';
  let head, body = '';
  if (l.kind === 'pick') {
    head = l.ok ? `${who} 맞혔어요 +1` : `${who} 고른 세 칸은 틀렸어요`;
    body = l.ok && l.cells.every(i => nums[i] != null) ? `<b>${l.cells.map(i => esc(nums[i])).join(' + ')} = ${esc(l.target)}</b>` : '빨간 테두리 칸이 고른 세 칸이에요. 목표는 그대로예요.';
  } else {
    head = l.ok ? `${who} "없어요" 정답 +1` : `${who} "없어요"라고 했지만 있었어요${l.delta < 0 ? ' −1' : ''}`;
    body = l.ok ? `목표 ${esc(l.target)}을(를) 만드는 줄이 없었어요.` : '목표는 그대로예요.';
  }
  const tone = l.ok === (l.who === 'me') ? 'good' : 'bad';
  return `<div class="last ${tone}"><b>목표 ${esc(l.target)} · ${head}</b><div class="last-body">${body}</div></div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const sel = cleanSel(L, v);
  const playing = v.stage === 'play' && v.myTurn;
  const used = new Set(v.used.map(u => keyOf(u.cells)));
  const open = LINES.filter(l => !used.has(keyOf(l)));                       // 아직 안 쓴 세 칸 묶음
  const inOpen = new Set(open.flat());
  const fits = open.filter(l => sel.every(i => l.includes(i)));              // 지금 고른 칸을 다 품는 묶음
  const cand = new Set(sel.length < 3 ? fits.flat().filter(i => !sel.includes(i)) : []);
  const done = sel.length === 3 && fits.length === 1;
  const wrong = v.last && v.last.kind === 'pick' && !v.last.ok && v.stage !== 'memorize' ? new Set(v.last.cells) : new Set();

  let h = scoreline(c.meName, c.oppName, v.myPts, v.oppPts, '점');
  h += meta(`${Math.min(v.turns + 1, v.maxTurns)} / ${v.maxTurns}차례 · ${v.goal}점 먼저 내면 승리`);

  if (v.stage === 'memorize') {
    if (!v.iReady) {
      h += `<p class="turn mine">숫자를 외우세요! 남은 시간 <span class="countdown hexagon-count" data-auto-send='${esc(JSON.stringify({ type: 'ready' }))}' data-after-ms="${Number(v.memoMs) || 30000}" data-auto-key="hexagon-memo">${Math.round((Number(v.memoMs) || 30000) / 1000)}</span>초</p>`;
    } else h += turnNote(false, '', '다 외웠어요. 상대가 외우는 중…');
    h += meta(v.oppReady ? '상대는 다 외웠어요.' : '상대는 아직 외우는 중이에요.');
  } else if (v.stage === 'play') {
    h += lastBanner(v.last, v.nums);
    h += `<div class="hexagon-target"><small>목표</small><b>${esc(v.target)}</b></div>`;
    const tip = sel.length === 0 ? '합이 목표인 한 줄 세 칸을 고르세요.' : done ? '"고르기"를 누르세요.' : `같은 줄에서 ${3 - sel.length}칸 더 고르세요.`;
    h += turnNote(v.myTurn, tip, '상대가 고르는 중…');
  } else {
    h += lastBanner(v.last, v.nums);
    h += meta('숫자를 모두 공개해요.');
  }

  // 맞힌 줄: 중심을 잇는 선(내 줄 = 강조색, 상대 줄 = 파랑)
  const lines = v.used.map(u => {
    const [a, , b] = u.cells.slice().sort((x, y) => x - y).map(i => AT[i]);
    return `<line class="hexagon-line-${u.who === 'me' ? 'me' : 'opp'}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
  }).join('');
  const shown = new Set(v.used.flatMap(u => u.cells));

  const cells = CELLS.map((_, i) => {
    const n = v.nums[i], k = sel.indexOf(i);
    const cls = ['hexagon-cell'];
    let attrs = '';
    if (n == null) cls.push('hexagon-hidden');
    if (shown.has(i)) cls.push('hexagon-shown');
    if (wrong.has(i)) cls.push('hexagon-wrong');
    if (k >= 0) cls.push('hexagon-sel');
    if (playing) {
      if (k >= 0) attrs = localAttr({ hx: sel.filter(j => j !== i), hxT: v.turns });             // 다시 누르면 취소
      else if (cand.has(i)) { attrs = localAttr({ hx: [...sel, i], hxT: v.turns }); cls.push('hexagon-can'); }
      else if (inOpen.has(i)) attrs = localAttr({ hx: [i], hxT: v.turns });                      // 다른 줄이면 새로 시작
    }
    const [x, y] = AT[i];
    const badge = k >= 0 ? `<i class="hexagon-order">${k + 1}</i>` : '';
    return `<div class="${cls.join(' ')}" style="left:${x}%;top:${y}%"${attrs ? ` role="button" ${attrs}` : ''}><span class="hexagon-face">${n == null ? '' : esc(n)}</span>${badge}</div>`;
  }).join('');
  h += `<div class="hexagon-board${playing ? ' hexagon-active' : ''}${v.stage === 'memorize' ? ' hexagon-memo' : ''}">`
    + `<svg class="hexagon-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${cells}</div>`;

  if (v.stage === 'memorize' && !v.iReady) h += `<button class="primary big" ${sendAttr({ type: 'ready' })}>다 외웠어요</button>`;
  if (playing) {
    const ready = done && Array.isArray(L.hx) && L.hx.length === 3;
    h += '<div class="actions hexagon-actions">';
    h += ready ? `<button class="primary" ${sendLocal({ type: 'pick', cells: '$hx' })}>고르기</button>` : '<button class="primary" disabled>고르기</button>';
    h += `<button ${sendAttr({ type: 'none' })}>이 목표는 없어요</button>`;
    if (sel.length) h += `<button ${localAttr({ hx: [], hxT: v.turns })}>다시 고르기</button>`;
    h += '</div>';
    h += '<p class="hint">"없어요"가 틀리면 1점을 잃어요. 맞힌 줄은 다시 못 골라요.</p>';
  }
  if (v.used.length) h += '<p class="hint"><span class="hexagon-key hexagon-key-me"></span> 내가 맞힌 줄 · <span class="hexagon-key hexagon-key-opp"></span> 상대가 맞힌 줄</p>';
  return h;
}
