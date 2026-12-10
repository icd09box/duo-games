// 모리스 화면: SVG로 판 선을 그리고, 점마다 말(내 말 = 강조색, 상대 = 밝은 회색).
// 놓기: 빈 점 누르기 · 옮기기: 내 말 고르기(c.local.sel) → 갈 곳 누르기 · 떼기: 빨간 테두리 상대 말 누르기
import { esc, sendAttr, turnNote } from '../kit.js';
import { POS, ADJ } from '../../games/morris.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;

// 판 좌표(%): 0~6 격자를 판 안쪽 여백만 남기고 편다
const PAD = 7, STEP = (100 - PAD * 2) / 6;
const at = p => POS[p].map(n => +(PAD + n * STEP).toFixed(2));
const LINES = ADJ.flatMap((qs, p) => qs.filter(q => q > p).map(q => {
  const [x1, y1] = at(p), [x2, y2] = at(q);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
})).join('');

function side(name, who, hand, on, fly, active) {
  return `<div class="morris-side${active ? ' active' : ''}"><span class="morris-stone ${who} mini"></span><b>${esc(name)}</b>`
    + `<small>손 ${hand} · 판 위 ${on}${fly ? ' · 날기' : ''}</small></div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const movable = new Map(v.movable.map(m => [m.from, m.to]));
  const sel = movable.has(L.sel) ? L.sel : null;              // 지금 상태와 안 맞는 선택은 무시
  const targets = new Set(sel != null ? movable.get(sel) : []);
  const places = new Set(v.places), hits = new Set(v.removable), mill = new Set(v.inMill);
  const last = v.last;

  let h = `<div class="morris-sides">${side(c.meName, 'me', v.myHand, v.myOn, v.fly, !v.over && v.myTurn)}${side(c.oppName, 'opp', v.oppHand, v.oppOn, v.oppFly, !v.over && !v.myTurn)}</div>`;
  h += meta(v.phase === 'place' ? '놓기 단계 · 번갈아 빈 점에 놓아요' : `옮기기 단계 · 말 안 떨어진 수 ${v.quiet} / ${v.quietLimit}`);

  if (!v.over) {
    let mine;
    if (v.removing) mine = '한 줄을 만들었어요! 떼어 낼 상대 말을 고르세요.';
    else if (v.phase === 'place') mine = '빈 점을 눌러 말을 놓으세요.';
    else if (sel == null) mine = v.fly ? '말이 3개라 아무 빈 점으로 날 수 있어요. 옮길 말을 고르세요.' : '옮길 내 말을 고르세요.';
    else mine = '갈 곳을 누르세요. 같은 말을 다시 누르면 취소돼요.';
    h += turnNote(v.myTurn, mine, v.removing ? '상대가 한 줄을 만들었어요. 내 말을 떼어 내는 중…' : '상대가 생각 중…');
  }

  const pts = v.board.map((who, p) => {
    const cls = ['morris-pt'];
    let attr = '';
    if (places.has(p)) { cls.push('can'); attr = sendAttr({ type: 'place', p }); }
    else if (hits.has(p)) { cls.push('hit'); attr = sendAttr({ type: 'remove', p }); }
    else if (targets.has(p)) { cls.push('can'); attr = sendLocal({ type: 'move', from: '$sel', to: p }); }
    else if (movable.has(p)) { cls.push(p === sel ? 'sel' : 'pick'); attr = localAttr({ sel: p === sel ? null : p }); }
    if (who && mill.has(p)) cls.push('mill');
    if (last && last.to === p && who) cls.push(last.mine ? 'last-me' : 'last');
    if (last && last.removed === p && !who) cls.push('gone');
    const inner = who ? `<span class="morris-stone ${who}"></span>` : '<span class="morris-dot"></span>';
    const [x, y] = at(p);
    return `<div class="${cls.join(' ')}" style="left:${x}%;top:${y}%"${attr ? ` role="button" ${attr}` : ''}>${inner}</div>`;
  }).join('');
  h += `<div class="morris-board"><svg class="morris-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${LINES}</svg>${pts}</div>`;

  if (!v.over && v.myTurn && v.removing && v.removable.length < v.board.filter(x => x === 'opp').length) h += '<p class="hint">한 줄에 든 상대 말은 뗄 수 없어요.</p>';
  else if (!v.over && v.inMill.length) h += '<p class="hint">테두리가 진한 말은 한 줄에 든 말이에요.</p>';
  return h;
}
