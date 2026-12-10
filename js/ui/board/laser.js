// 거울 레이저 화면: 내 쪽이 아래로 오게 판을 그린다(자리 1이면 180° 돌려서).
// 내 말 누르기 → 옮길 칸(점)·돌리기 버튼 → 하나 고르면 "이렇게 두면" 빛 미리보기 → "이렇게 두기"로 보낸다.
// 빛은 판 위에 겹친 SVG 선: 실선 = 지난 발사(고르는 중엔 미리보기), 점선 = 지금 쏘면 갈 길.
import { esc, turnNote } from '../kit.js';
import { KO, DR, DC, play, fire } from '../../games/laser.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1];
/** 받침 있으면 '을', 없으면 '를' */
const eul = w => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '을' : '를');
const ROT = { 1: '↻ 시계 방향', '-1': '↺ 반시계 방향' };
const CLEAR = { sel: null, to: null, rot: null };
const kingHit = (shot, owner) => !!(shot && shot.hit && shot.hit.cap && shot.hit.k === 'king' && shot.hit.o === owner);

/** 말 그림(SVG). 방향 0 기준: 거울은 빗면이 위·오른쪽을 봄(색칠된 쪽이 뒤), 방패는 은색 면이 위, 레이저는 위로 쏨 */
function pieceSvg(p, me, flip, extra = '') {
  const who = p.o === me ? 'laser-me' : 'laser-op';
  if (p.k === 'king') return `<svg class="laser-pc ${who} laser-k-king${extra}" viewBox="0 0 100 100"><circle class="laser-body" cx="50" cy="50" r="36"/><text x="50" y="63" text-anchor="middle">왕</text></svg>`;
  const deg = 90 * ((p.d + (flip ? 2 : 0)) % 4);
  let g;
  if (p.k === 'mirror') g = '<polygon class="laser-body" points="14,14 14,86 86,86"/><line class="laser-face" x1="10" y1="10" x2="90" y2="90"/>';
  else if (p.k === 'shield') g = '<rect class="laser-body" x="16" y="30" width="68" height="56" rx="10"/><rect class="laser-face-bar" x="10" y="9" width="80" height="14" rx="5"/>';
  else g = '<rect class="laser-body" x="20" y="38" width="60" height="50" rx="12"/><path class="laser-nozzle" d="M50 8 L70 40 H30 Z"/>';
  return `<svg class="laser-pc ${who} laser-k-${p.k}${extra}" viewBox="0 0 100 100"><g transform="rotate(${deg} 50 50)">${g}</g></svg>`;
}

/** 빛 경로 → SVG 선(칸 가운데를 잇고, 방패에서 되돌아갈 땐 은색 면에서 꺾고, 판 밖으로 나가면 가장자리까지) */
function beamSvg(shot, P, cls, flip) {
  if (!shot || !shot.cells.length) return '';
  const pts = shot.cells.map(([r, c, i, o]) => {
    const [y, x] = P(r, c);
    if (i < 0 || i !== o) return [y, x];
    const side = flip ? (i + 2) % 4 : i;
    return [y + DR[side] * 0.36, x + DC[side] * 0.36];
  });
  const lastCell = shot.cells[shot.cells.length - 1];
  if (shot.end === 'out' && lastCell[3] >= 0) {
    const t = lastCell[3], a = pts[pts.length - 1], b = P(lastCell[0] + DR[t], lastCell[1] + DC[t]);
    pts.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  return `<polyline class="laser-beam ${cls}" points="${pts.map(([r, c]) => `${c + 0.5},${r + 0.5}`).join(' ')}"/>`;
}
/** 빛이 멈춘 곳 표시: 잡힘 = ✕, 겨눔(점선) = 고리, 레이저에 막힘 = 점 */
function hitSvg(shot, P, cls, aim = false) {
  if (!shot || !shot.hit) return '';
  const [r, c] = P(shot.hit.at[0], shot.hit.at[1]), x = c + 0.5, y = r + 0.5;
  if (!shot.hit.cap) return `<circle class="laser-stop ${cls}" cx="${x}" cy="${y}" r="0.1"/>`;
  if (aim) return `<circle class="laser-aim ${cls}${shot.hit.k === 'king' ? ' laser-aim-king' : ''}" cx="${x}" cy="${y}" r="0.42"/>`;
  const d = 0.22;
  return `<path class="laser-x ${cls}" d="M${x - d} ${y - d}L${x + d} ${y + d}M${x + d} ${y - d}L${x - d} ${y + d}"/>`;
}

/** 미리보기 설명: { text, tone: 'good'|'bad'|'' } */
function previewNote(pv, me) {
  const h = pv.shot.hit;
  if (h && h.cap && h.k === 'king') return h.o === me ? { text: '이렇게 두면 내 빛이 내 왕을 맞혀 져요!', tone: 'bad' } : { text: '이렇게 두면 상대 왕을 맞혀 이겨요!', tone: 'good' };
  let text = '이렇게 두면 ', tone = '';
  if (!h) text += pv.shot.end === 'loop' ? '빛이 거울 사이를 돌다 멈춰요.' : '빛이 판 밖으로 나가요.';
  else if (!h.cap) text += '빛이 레이저에 막혀요.';
  else { text += `빛이 ${h.o === me ? '내' : '상대'} ${KO[h.k]}${eul(KO[h.k])} 잡아요.`; tone = h.o === me ? 'bad' : 'good'; }
  if (kingHit(fire(pv.board, 1 - me), me)) { text += ' 그다음 상대 빛이 내 왕을 겨눠요!'; tone = 'bad'; }
  return { text, tone };
}

function logRow(e, me) {
  const what = e.type === 'move' ? `${KO[e.k]} 옮김` : `${KO[e.k]} ${e.dir === 1 ? '↻' : '↺'} 돌림`;
  const hit = !e.hit ? '판 밖' : !e.hit.cap ? '레이저에 막힘' : `<b class="${e.hit.o === me ? 'lose' : 'win'}">${e.hit.o === me ? '내' : '상대'} ${KO[e.hit.k]} 잡힘</b>`;
  return `<tr><td>${e.n}</td><td>${e.mine ? '나' : '상대'}</td><td>${what}</td><td>${hit}</td></tr>`;
}
const lostText = list => {
  if (!list.length) return '없음';
  return Object.keys(KO).filter(k => list.includes(k)).map(k => `${KO[k]} ${list.filter(x => x === k).length}`).join(', ');
};

export default function render(v, c) {
  const me = c.me ?? v.me, op = 1 - me, N = v.n, L = c.local || {};
  const P = (r, col) => (v.flip ? [N - 1 - r, N - 1 - col] : [r, col]);
  // 고른 말·옮길 칸·돌릴 쪽(지금 상태와 맞을 때만)
  const act = v.myTurn ? v.actions.find(x => same(x.at, L.sel)) || null : null;
  const to = act && act.to.some(t => same(t, L.to)) ? L.to : null;
  const rot = act && !to && act.rot.includes(L.rot) ? L.rot : null;
  const plan = to ? { type: 'move', from: act.at, to } : rot ? { type: 'rotate', at: act.at, dir: rot } : null;
  let pv = plan ? play(v.board, me, plan) : null;
  if (pv && pv.error) pv = null;
  const shown = pv ? pv.placed : v.board;

  // ---- 위: 차례·수·잡힌 말·경고
  let h = '';
  if (v.over) h += `<p class="meta">${esc(v.reason || '')}</p>`;
  else {
    let note = '옮기거나 돌릴 내 말을 고르세요.';
    if (pv) note = '빛이 갈 길을 보고 "이렇게 두기"를 누르세요.';
    else if (act) note = act.to.length ? `${KO[act.k]}: 옮길 칸을 누르거나 돌릴 방향을 고르세요.` : `${KO[act.k]}: 돌릴 방향을 고르세요.`;
    h += turnNote(v.myTurn, note);
  }
  h += `<p class="meta">${v.ply} / ${v.maxPly}수 · 잡힌 말 — 나: ${esc(lostText(v.lost[me]))} · 상대: ${esc(lostText(v.lost[op]))}</p>`;
  if (pv) {
    const n = previewNote(pv, me);
    h += `<p class="laser-note${n.tone ? ` laser-${n.tone}` : ''}">${esc(n.text)}</p>`;
  } else if (!v.over) {
    if (kingHit(v.beams[op], me)) h += `<p class="laser-note laser-bad">${v.myTurn ? '상대 빛이 지금 내 왕을 겨누고 있어요! 이번에 막지 못하면 져요.' : '상대 빛이 내 왕을 겨누고 있어요.'}</p>`;
    if (kingHit(v.beams[me], me)) h += `<p class="laser-note laser-bad">${v.myTurn ? '내 빛이 지금 내 왕을 향해요! 빛 길을 바꾸지 않으면 쏘는 순간 져요.' : '내 빛이 내 왕을 향하고 있어요.'}</p>`;
    if (kingHit(v.beams[me], op)) h += `<p class="laser-note laser-good">${v.myTurn ? '내 빛이 지금 상대 왕을 겨누고 있어요. 빛 길을 건드리지 않고 두면 이겨요.' : '내 빛이 상대 왕을 겨누고 있어요.'}</p>`;
  }

  // ---- 판
  const lastAt = !pv && v.last ? [v.last.from, v.last.to] : [];
  const danger = [];   // 점선 빛이 겨누는 왕 칸
  for (const s of v.over || pv ? [] : v.beams) if (s.hit && s.hit.cap && s.hit.k === 'king') danger.push(s.hit.at);
  h += `<div class="laser-board"><div class="laser-grid" style="--n:${N}">`;
  for (let dr = 0; dr < N; dr++) for (let dc = 0; dc < N; dc++) {
    const [r, col] = P(dr, dc), at = [r, col], p = shown[r][col];
    const cls = ['laser-cell', (dr + dc) % 2 ? 'laser-dk' : 'laser-lt'];
    let attrs = '', extra = '';
    if (lastAt.some(x => same(x, at))) cls.push('laser-last');
    if (danger.some(x => same(x, at))) cls.push('laser-danger');
    if (act && act.to.some(t => same(t, at))) {
      cls.push('laser-can'); if (same(to, at)) cls.push('laser-on');
      attrs = localAttr({ to: at, rot: null });
    } else if (v.myTurn && v.actions.some(x => same(x.at, at))) {
      const on = act && same(act.at, at);
      cls.push('laser-pick'); if (on) cls.push('laser-sel');
      attrs = localAttr(on ? CLEAR : { sel: at, to: null, rot: null });
    }
    if (pv && plan.type === 'move' && same(plan.from, at)) cls.push('laser-ghost');
    if (pv && same(plan.type === 'move' ? plan.to : plan.at, at)) extra = ' laser-planned';
    h += `<div class="${cls.join(' ')}" ${attrs}>${p ? pieceSvg(p, me, v.flip, extra) : ''}</div>`;
  }
  // 빛: 미리보기면 내 빛(실선) + 그다음 상대 빛(점선), 아니면 지난 발사(실선) + 지금 두 레이저 길(점선)
  let svg = '';
  const who = seat => (seat === me ? 'laser-b-me' : 'laser-b-op');
  if (pv) {
    svg += beamSvg(pv.shot, P, 'laser-b-me laser-solid', v.flip) + hitSvg(pv.shot, P, 'laser-b-me');
    if (!(pv.shot.hit && pv.shot.hit.cap && pv.shot.hit.k === 'king')) { const nx = fire(pv.board, op); svg += beamSvg(nx, P, 'laser-b-op laser-dash', v.flip) + hitSvg(nx, P, 'laser-b-op', true); }
  } else {
    if (v.last) svg += beamSvg(v.last.shot, P, `${who(v.last.seat)} laser-solid`, v.flip) + hitSvg(v.last.shot, P, who(v.last.seat));
    if (!v.over) for (const seat of [op, me]) svg += beamSvg(v.beams[seat], P, `${who(seat)} laser-dash`, v.flip) + hitSvg(v.beams[seat], P, who(seat), true);
  }
  h += `<svg class="laser-beams" viewBox="0 0 ${N} ${N}" aria-hidden="true">${svg}</svg></div>`;
  h += `<div class="laser-legend"><span><i class="laser-b-me"></i>내 빛</span><span><i class="laser-b-op"></i>상대 빛</span><span>실선 ${pv ? '이렇게 두면' : '지난 발사'} · 점선 ${pv ? '그다음 상대' : '지금 쏘면'}</span></div></div>`;

  // ---- 아래: 행동 버튼·기록·말 설명
  if (act) {
    h += '<div class="actions laser-actions">';
    for (const x of act.rot) h += `<button class="${rot === x ? 'on' : ''}" ${localAttr({ rot: x, to: null })}>${ROT[x]}</button>`;
    if (pv) h += `<button class="primary" ${plan.type === 'move' ? sendLocal({ type: 'move', from: '$sel', to: '$to' }) : sendLocal({ type: 'rotate', at: '$sel', dir: '$rot' })}>이렇게 두기</button>`;
    h += `<button ${localAttr(CLEAR)}>다시 고르기</button></div>`;
  }
  if (v.log.length) {
    h += `<details class="history laser-log" open><summary>기록 (최근 ${v.log.length}수)</summary><table><tr><th>수</th><th>누가</th><th>한 일</th><th>빛</th></tr>`;
    h += v.log.slice().reverse().map(e => logRow(e, me)).join('') + '</table></details>';
  }
  const demo = (k, d) => pieceSvg({ o: me, k, d }, me, false);
  h += `<details class="laser-help"><summary>말 설명</summary><ul>
<li>${demo('laser', 0)}<span><b>레이저</b> 내 차례 끝에 저절로 쏴요. 옮길 수 없고 판 안쪽으로만 돌려요. 빛에 맞아도 빛만 멈춰요.</span></li>
<li>${demo('king', 0)}<span><b>왕</b> 어느 면이든 빛에 맞으면 져요. 돌릴 수 없어요.</span></li>
<li>${demo('mirror', 0)}<span><b>거울</b> 은색 빗면으로 들어온 빛을 90° 꺾어요. 색칠된 뒤쪽 두 변으로 맞으면 빠져요.</span></li>
<li>${demo('shield', 0)}<span><b>방패</b> 은색 면으로 들어온 빛을 되돌려 보내요. 나머지 세 변으로 맞으면 빠져요.</span></li>
</ul></details>`;
  return h;
}
