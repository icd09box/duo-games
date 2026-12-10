// 수식 피라미드 화면: 타일 피라미드를 차례로 눌러 3장 고르기(화면 상태 c.local.pick, 고른 순서 번호 표시) → "부르기".
// 고른 순서로 계산 과정을 미리 보여 주고, 지난 라운드 정답은 접는 상자로 공개한다.
import { esc, sendAttr, scoreline, turnNote, historyTable } from '../kit.js';
import { ROWS, apply } from '../../games/pyramid.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const who = by => (by === 'me' ? '내가' : '상대가');
const whoShort = by => (by === 'me' ? '나' : by === 'opp' ? '상대' : '못 찾음');

/** 지금 판과 맞는 고르기만 받는다(다른 라운드에서 고른 것·이상한 값은 무시) */
function cleanPick(local, v) {
  const p = local.pick;
  if (local.pr !== v.round || !Array.isArray(p) || p.length > 3) return [];
  if (!p.every(i => Number.isInteger(i) && i >= 0 && i < v.tiles.length) || new Set(p).size !== p.length) return [];
  return p;
}
/** 식 글자: "7 × 3 − 4" (첫 타일 기호는 안 씀) */
export function exprText(tiles, idx) {
  return idx.map((i, k) => (k === 0 ? `${tiles[i].n}` : `${tiles[i].op} ${tiles[i].n}`)).join(' ');
}
/** 계산 과정: ["7 × 3 = 21", "21 − 4 = 17"], 나누어떨어지지 않으면 value null */
function stepsOf(tiles, idx) {
  if (!idx.length) return { steps: [], value: null, bad: false };
  let v = tiles[idx[0]].n;
  const steps = [];
  for (const i of idx.slice(1)) {
    const { op, n } = tiles[i], next = apply(v, op, n);
    if (next == null) { steps.push(`${v} ${op} ${n} → 나누어떨어지지 않아요`); return { steps, value: null, bad: true }; }
    steps.push(`${v} ${op} ${n} = ${next}`); v = next;
  }
  return { steps, value: v, bad: false };
}
/** 답 칩: 식 + 누가 · 타일 번호(같은 숫자 타일이 여러 장이라 번호로 구분) */
const chip = (tiles, t, by) => `<span class="pyramid-chip pyramid-${by || 'none'}">${esc(exprText(tiles, t))} <small>${whoShort(by)} · ${t.map(i => i + 1).join('→')}번</small></span>`;
const sameTriple = (a, b) => a.length === 3 && b.length === 3 && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

function tileHtml(t, i, order, attrs, cls) {
  const badge = order >= 0 ? `<i class="pyramid-order">${order + 1}</i>` : '';
  const op = `<span class="pyramid-op${order === 0 ? ' pyramid-op-off' : ''}">${esc(t.op)}</span>`;
  return `<div class="pyramid-tile ${cls}" ${attrs} aria-label="${esc(`${i + 1}번 타일 ${t.op} ${t.n}`)}">${op}<b class="pyramid-n">${esc(t.n)}</b><small class="pyramid-pos">${i + 1}</small>${badge}</div>`;
}

function lastLine(l, tiles) {
  const pen = l.gain < 0 ? ' −1점' : l.gain === 0 ? ' (0점이라 그대로)' : ` +${l.gain}점`;
  if (l.type === 'done') return { tone: l.why === 'clear' ? 'good' : 'bad', text: `${who(l.by)} "다 찾았어요" → ${l.why === 'clear' ? '정말 다 찾았어요!' : '아직 남아 있어요.'}${pen}` };
  const e = exprText(tiles, l.tiles);
  const body = l.why === 'new' ? `${e} = ${l.value} → 새 답!` : l.why === 'dup' ? `${e} → 이미 나온 답이에요.` : l.why === 'div' ? `${e} → 나누어떨어지지 않아요.` : `${e} = ${l.value} → 목표가 아니에요.`;
  return { tone: l.why === 'new' ? 'good' : 'bad', text: `${who(l.by)} ${body}${pen}` };
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const me = c && c.me === 1 ? 1 : 0;
  let h = scoreline(c.meName, c.oppName, v.pts[me], v.pts[1 - me], '점');
  h += meta(v.over ? `${v.rounds}라운드 끝` : `${v.round} / ${v.rounds}라운드 · 이번 라운드 남은 행동 ${v.movesLeft}번`);

  // 이번 라운드 지난 행동
  if (v.last && !v.over && v.last.round === v.round) {
    const l = lastLine(v.last, v.tiles);
    h += `<div class="last ${l.tone}"><div class="last-body">${esc(l.text)}</div></div>`;
  }

  const pick = v.over ? [] : cleanPick(L, v);
  const order = new Map(pick.map((i, k) => [i, k]));
  if (!v.over) {
    h += `<div class="pyramid-target">목표 <b>${esc(v.target)}</b></div>`;
    h += turnNote(true, pick.length < 3 ? `목표 수가 나오게 타일 3장을 순서대로 누르세요 (${pick.length}/3).` : '"부르기"를 누르세요. 먼저 부른 사람이 점수!');
  }

  // 피라미드
  h += `<div class="pyramid-board">${ROWS.map(row => `<div class="pyramid-row">${row.map(i => {
    const t = v.tiles[i], k = order.has(i) ? order.get(i) : -1;
    let attrs = '', cls = '';
    if (!v.over) {
      if (k >= 0) { cls = 'pyramid-sel'; attrs = localAttr({ pick: pick.filter(x => x !== i), pr: v.round }); }
      else if (pick.length < 3) { cls = 'pyramid-can'; attrs = localAttr({ pick: [...pick, i], pr: v.round }); }
      else cls = 'pyramid-off';
    }
    return tileHtml(t, i, k, attrs, cls);
  }).join('')}</div>`).join('')}</div>`;

  if (!v.over) {
    // 계산 미리보기
    const st = stepsOf(v.tiles, pick);
    const found = pick.length === 3 && v.found.find(f => sameTriple(f.tiles, pick));
    let pv = pick.length ? `<b>${esc(exprText(v.tiles, pick))}</b>` : '<span class="muted">고른 타일이 없어요</span>';
    if (st.steps.length) pv += `<div class="pyramid-steps">${st.steps.map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
    if (pick.length === 3 && !st.bad) pv += `<div class="pyramid-eq ${st.value === v.target ? 'pyramid-hit' : ''}">= ${esc(st.value)}${st.value === v.target ? ' · 목표와 같아요' : ''}</div>`;
    if (found) pv += `<div class="pyramid-warn">이미 ${found.by === 'me' ? '내가' : '상대가'} 찾은 답이에요.</div>`;
    h += `<div class="pyramid-preview">${pv}</div>`;
    h += '<div class="actions pyramid-actions">';
    h += pick.length === 3 ? `<button class="primary" ${sendLocal({ type: 'claim', tiles: '$pick' })}>부르기</button>` : '<button class="primary" disabled>부르기</button>';
    h += `<button ${localAttr({ pick: [], pr: v.round })}${pick.length ? '' : ' disabled'}>다시 고르기</button>`;
    h += `<button class="pyramid-done" ${sendAttr({ type: 'done' })}>다 찾았어요</button></div>`;

    // 이번 라운드에 나온 답
    h += `<div class="pyramid-found"><div class="pyramid-found-head">이번 라운드에 나온 답 <b>${v.found.length}</b>개</div>`;
    h += v.found.length
      ? `<div class="pyramid-chips">${v.found.map(f => chip(v.tiles, f.tiles, f.by)).join('')}</div>`
      : '<p class="hint">아직 없어요.</p>';
    h += '</div>';
  }

  // 지난 라운드 정답 공개
  const lr = v.lastRound;
  if (lr) {
    const fresh = v.over || (v.movesLeft === v.limit && !v.found.length);
    const head = lr.end === 'done' ? `${who(lr.by)} "다 찾았어요"로 끝냈어요 (+3점)` : `행동 ${v.limit}번을 다 써서 정답을 공개해요`;
    h += `<details class="pyramid-reveal"${fresh ? ' open' : ''}><summary>${lr.round}라운드 정답 (목표 ${esc(lr.target)}) · ${esc(head)}</summary><div class="pyramid-chips">${lr.sols.map(x => chip(v.tiles, x.tiles, x.by)).join('')}</div></details>`;
  }

  h += historyTable(['라운드', '목표', '정답', '나', '상대', '끝'], v.history.slice().reverse().map(x => ({
    cells: [x.round, esc(x.target), x.total, x.mine, x.opp, x.end === 'done' ? `${whoShort(x.by)} 다 찾음` : '행동 다 씀'],
  })));
  return h;
}
