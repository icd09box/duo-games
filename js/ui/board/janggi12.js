// 열두 칸 장기 화면: 내 쪽이 아래로 오게 판을 그린다(자리 1이면 180도 돌려서).
// 말 누르기 → 갈 칸 표시 → 누르면 전송. 손에 든 말 누르기 → 놓을 칸 표시 → 누르면 전송.
import { esc, turnNote } from '../kit.js';
import { NAMES, STEPS } from '../../games/janggi12.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1];
const has = (list, p) => list.some(x => same(x, p));
// [앞, 오른쪽] → 점 자리 이름(말 주인 기준. 상대 말은 통째로 180도 돌려 그린다)
const DOT = { '1,0': 'n', '1,1': 'ne', '1,-1': 'nw', '0,1': 'e', '0,-1': 'w', '-1,0': 's', '-1,1': 'se', '-1,-1': 'sw' };
/** 받침 있으면 '을', 없으면 '를' */
const eul = w => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '을' : '를');

/** 말 타일: 한 글자 + 갈 수 있는 방향 점 */
function piece(p, mine, small = false) {
  const dots = STEPS[p].map(d => `<i class="janggi12-dot ${DOT[d.join(',')]}"></i>`).join('');
  return `<span class="janggi12-pc ${mine ? 'me' : 'op'} ${p}${small ? ' small' : ''}">${dots}<b>${esc(NAMES[p])}</b></span>`;
}

function lastText(l) {
  if (!l) return '';
  const who = l.mine ? '내가' : '상대가';
  if (l.type === 'drop') return `${who} 손에 든 ${NAMES[l.piece]}${eul(NAMES[l.piece])} 내려놨어요.`;
  let t = `${who} ${NAMES[l.promo ? 'ja' : l.piece]}${eul(NAMES[l.promo ? 'ja' : l.piece])} 움직였어요`;
  if (l.cap) t += ` · ${NAMES[l.cap]}${eul(NAMES[l.cap])} 잡았어요`;
  if (l.promo) t += ' · 후가 됐어요';
  return t + '.';
}

function hand(list, mine, { sel = null, canPick = false } = {}) {
  const kinds = [...new Set(list)];
  const body = kinds.length ? kinds.map(k => {
    const n = list.filter(x => x === k).length;
    const attrs = canPick ? localAttr(sel === k ? { drop: null } : { drop: k, from: null }) : '';
    return `<span class="janggi12-hslot${canPick ? ' can' : ''}${sel === k ? ' sel' : ''}" ${attrs}>${piece(k, mine, true)}${n > 1 ? `<em>×${n}</em>` : ''}</span>`;
  }).join('') : '<span class="janggi12-empty">없음</span>';
  return `<div class="janggi12-hand ${mine ? 'mine' : 'theirs'}"><small>${mine ? '내 손' : '상대 손'}</small>${body}</div>`;
}

export default function render(v, c) {
  const L = c.local || {};
  // 고른 말(지금 상태와 맞을 때만): 판 위 말 또는 손에 든 말
  const mv = v.myTurn ? v.moves.find(m => same(m.from, L.from)) : null;
  const drop = v.myTurn && !mv && v.drops.length && v.myHand.includes(L.drop) ? L.drop : null;
  const targets = mv ? mv.to : drop ? v.drops : [];

  let h = '';
  if (v.over) h += `<p class="meta">${esc(v.reason || '')}</p>`;
  else {
    let note = '움직일 말이나 손에 든 말을 고르세요.';
    if (mv) note = '갈 칸을 누르세요.';
    else if (drop) note = `${NAMES[drop]}${eul(NAMES[drop])} 놓을 칸을 누르세요.`;
    h += turnNote(v.myTurn, note);
    if (v.oppKingIn) h += `<p class="janggi12-alert">${v.myTurn ? '상대 왕이 내 끝줄에 들어왔어요! 이번에 잡지 못하면 져요.' : '상대 왕이 내 끝줄에 있어요.'}</p>`;
    else if (v.myKingIn) h += '<p class="hint">내 왕이 상대 끝줄에 들어갔어요. 이번 상대 차례를 버티면 이겨요.</p>';
  }
  h += `<p class="meta">${esc(lastText(v.last))}${v.last ? ' · ' : ''}${v.ply} / ${v.maxPly}수</p>`;

  h += '<div class="janggi12-wrap">';
  h += hand(v.oppHand, false);
  h += '<div class="janggi12-board">';
  for (let dr = 0; dr < 4; dr++) for (let dc = 0; dc < 3; dc++) {
    const r = v.flip ? 3 - dr : dr, col = v.flip ? 2 - dc : dc, at = [r, col];
    const p = v.board[r][col];
    const cls = ['janggi12-cell'];
    if (r === v.farRow) cls.push('far'); else if (r === v.homeRow) cls.push('home');
    if (v.last && (same(v.last.to, at) || same(v.last.from, at))) cls.push('last');
    let attrs = '';
    if (has(targets, at)) {
      cls.push('can'); if (p) cls.push('cap');
      attrs = mv ? sendLocal({ type: 'move', from: '$from', to: at }) : sendLocal({ type: 'drop', piece: '$drop', to: at });
    } else if (p && p.mine && v.myTurn && v.moves.some(m => same(m.from, at))) {
      const on = mv && same(mv.from, at);
      cls.push('pick'); if (on) cls.push('sel');
      attrs = localAttr(on ? { from: null } : { from: at, drop: null });
    }
    h += `<div class="${cls.join(' ')}" ${attrs}>${p ? piece(p.p, p.mine) : ''}</div>`;
  }
  h += '</div>';
  h += hand(v.myHand, true, { sel: drop, canPick: v.myTurn && v.drops.length > 0 });
  h += '</div>';
  return h;
}
