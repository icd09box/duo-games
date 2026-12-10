// 같은 숫자 찾기 화면: 외우기(판 전체 + 남은 시간 + "다 외웠어요") → 맞히기(가려진 4×4 판에서 세 칸을 차례로 눌러 "부르기").
// 고른 칸은 c.local.sn(칸 번호 배열)·c.local.snR(고른 라운드)에 둔다. 라운드가 바뀌거나 막히면 무시한다.
import { esc, sendAttr, scoreline, turnNote } from '../kit.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const N = 16;
const STEP_NAME = ['숫자', '기호', '숫자'];

/** 지금 라운드에 고른 칸(순서대로). 지난 라운드 선택·이상한 값은 버린다 */
function cleanSel(L, v) {
  if (v.stage !== 'play' || !v.myTurn || L.snR !== v.round || !Array.isArray(L.sn)) return [];
  const out = [];
  for (const i of L.sn) if (Number.isInteger(i) && i >= 0 && i < N && !out.includes(i) && out.length < 3) out.push(i);
  return out;
}

const isOp = x => typeof x === 'string';
const formula = (vals, target) => `${esc(vals[0])} ${esc(vals[1])} ${esc(vals[2])} = ${esc(target)}`;

/** 지난 라운드 결과 띠 */
function lastBanner(l, over) {
  if (!l) return '';
  const head = l.who === 'me' ? '내가 맞혔어요 +1' : l.who === 'opp' ? '상대가 맞혔어요' : '둘 다 틀려서 정답을 보여 줘요';
  const miss = [l.iMissed ? '나는 틀림 −1' : '', l.oppMissed ? '상대는 틀림 −1' : ''].filter(Boolean).join(' · ');
  const tone = l.who === 'me' ? 'good' : l.who === 'opp' ? 'bad' : '';
  const note = over ? '' : ' · 노란 칸이 그 세 칸이에요(이번 라운드까지만 보여요)';
  return `<div class="last ${tone}"><b>${l.round}라운드 · 목표 ${esc(l.target)}: ${head}</b><div class="last-body"><b>${formula(l.values, l.target)}</b>${miss ? ` · ${esc(miss)}` : ''}${esc(note)}</div></div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const sel = cleanSel(L, v);
  const lastCells = v.last ? v.last.cells : [];
  let h = scoreline(c.meName, c.oppName, v.myPts, v.oppPts, '점');
  h += meta(`${v.round} / ${v.rounds}라운드 · ${v.goal}점 먼저 내면 승리`);

  if (v.stage === 'memorize') {
    if (!v.iReady) {
      h += `<p class="turn mine">판을 외우세요! 남은 시간 <span class="countdown samenum-count" data-auto-send='${esc(JSON.stringify({ type: 'ready' }))}' data-after-ms="${Number(v.memoMs) || 30000}" data-auto-key="samenum-memo">${Math.round((Number(v.memoMs) || 30000) / 1000)}</span>초</p>`;
    } else h += turnNote(false, '', '다 외웠어요. 상대가 외우는 중…');
    h += meta(v.oppReady ? '상대는 다 외웠어요.' : '상대는 아직 외우는 중이에요.');
  } else if (v.stage === 'play') {
    h += lastBanner(v.last, false);
    h += `<div class="samenum-target"><small>목표</small><b>${esc(v.target)}</b></div>`;
    const next = sel.length < 3 ? `${STEP_NAME[sel.length]} 칸을 누르세요 (${sel.length + 1}/3)` : '"부르기"를 누르세요!';
    h += turnNote(v.myTurn, `숫자 → 기호 → 숫자 · ${next}`, '이번 라운드엔 틀려서 더 못 불러요. 상대를 기다리는 중…');
    if (v.oppBlocked) h += meta('상대는 이번 라운드에 틀려서 더 못 불러요.');
  } else {
    h += lastBanner(v.last, true);
    h += meta('판 전체를 공개해요.');
  }

  const cells = v.board.map((x, i) => {
    const cls = ['samenum-cell'];
    const k = sel.indexOf(i);
    let attrs = '';
    if (x == null) cls.push('samenum-hidden');
    else cls.push(isOp(x) ? 'samenum-op' : 'samenum-num');
    if (v.stage !== 'memorize' && lastCells.includes(i)) cls.push('samenum-open');
    if (k >= 0) cls.push('samenum-sel');
    if (v.stage === 'play' && v.myTurn) {
      if (k >= 0) attrs = localAttr({ sn: sel.filter(j => j !== i), snR: v.round });   // 다시 누르면 취소
      else if (sel.length < 3) { attrs = localAttr({ sn: [...sel, i], snR: v.round }); cls.push('samenum-can'); }
    }
    const badge = k >= 0 ? `<i class="samenum-order">${k + 1}</i>` : '';
    return `<div class="${cls.join(' ')}"${attrs ? ` role="button" ${attrs}` : ''}>${x == null ? '' : esc(x)}${badge}</div>`;
  }).join('');
  const active = v.myTurn && v.stage === 'play';
  h += `<div class="samenum-board${active ? ' samenum-active' : ''}${v.stage === 'memorize' ? ' samenum-memo' : ''}">${cells}</div>`;

  if (v.stage === 'memorize' && !v.iReady) h += `<button class="primary big" ${sendAttr({ type: 'ready' })}>다 외웠어요</button>`;
  if (active) {
    const ready = sel.length === 3 && Array.isArray(L.sn) && L.sn.length === 3;
    h += '<div class="actions samenum-actions">';
    h += ready
      ? `<button class="primary" ${sendLocal({ type: 'claim', round: v.round, cells: '$sn' })}>부르기</button>`
      : '<button class="primary" disabled>부르기</button>';
    if (sel.length) h += `<button ${localAttr({ sn: [], snR: v.round })}>다시 고르기</button>`;
    h += '</div>';
    h += '<p class="hint">틀리면 1점을 잃고 이번 라운드엔 더 못 불러요.</p>';
  }
  return h;
}
