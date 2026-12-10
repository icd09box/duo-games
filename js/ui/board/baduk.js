// 9줄 바둑 화면: 9줄 나무 판(선 교차점에 돌). 판은 두 사람 모두 같은 방향으로 보여 준다.
// 두는 중: 내 차례면 둘 수 있는 곳에 옅은 점(누르면 바로 둠), 패라서 못 두는 곳은 네모 테두리, 마지막 수는 빨간 점. 판 밖에 "통과" 버튼.
// 계가 중: 돌을 누르면 그 무리가 죽은 돌로 표시/해제(두 사람 화면에 같이 보임), 집은 작은 네모. "이대로 계가"·"계속 두기" 버튼.
import { esc, sendAttr, turnNote, scoreline } from '../kit.js';

const COLS = 'abcdefghi';
const STARS = new Set(['2,2', '2,6', '6,2', '6,6', '4,4']);   // 화점
const COLOR_KO = { black: '흑', white: '백' };
const keyOf = p => `${p[0]},${p[1]}`;
const coord = p => `${COLS[p[1]]}${p[0] + 1}`;

function side(name, color, caps, active, mine) {
  return `<div class="baduk-side${active ? ' baduk-active' : ''}"><span class="baduk-stone baduk-${color} baduk-mini"></span>`
    + `<b>${esc(name)}${mine ? ' <small>(나)</small>' : ''}</b><span class="baduk-caps">${COLOR_KO[color]} · 잡은 돌 ${caps}</span></div>`;
}

export default function render(v, c) {
  const N = v.board.length;
  const legal = new Set(v.legal.map(keyOf)), ko = new Set(v.ko.map(keyOf)), dead = new Set(v.dead.map(keyOf));
  const lastAt = v.last && v.last.at ? keyOf(v.last.at) : '';
  const playing = v.stage === 'play', counting = v.stage === 'count';
  const tone = x => (x === 1 ? v.myColor : v.oppColor);
  const myColor = COLOR_KO[v.myColor];

  let h = `<div class="baduk-sides">${side(c.meName, v.myColor, v.myCaps, playing && v.myTurn, true)}${side(c.oppName, v.oppColor, v.oppCaps, playing && !v.myTurn, false)}</div>`;
  if (v.score) {
    h += scoreline(c.meName, c.oppName, v.score.me, v.score.opp, '집');
    if (counting) h += `<p class="meta">지금 표시대로 센 예상 점수예요(백 덤 ${v.komi} 포함).</p>`;
  }

  if (playing) {
    h += turnNote(v.myTurn, `내 차례예요(${myColor}). 점이 있는 곳을 누르면 바로 둬요.`, '상대가 생각 중…');
    if (v.passes === 1 && v.last && v.last.pass) {
      h += `<p class="baduk-note">${v.last.mine ? '내가 통과했어요. 상대도 통과하면 계가해요.' : '상대가 통과했어요. 나도 통과하면 계가해요.'}</p>`;
    }
  } else if (counting) {
    h += turnNote(v.myTurn, '죽은 돌 무리를 눌러 표시하고, 다 맞으면 "이대로 계가"를 누르세요.', '상대가 확인하는 중… 표시를 바꾸면 둘 다 다시 눌러야 해요.');
    if (v.final) h += `<p class="baduk-note">${v.maxMoves}수가 되어 계가해요. 더 둘 수는 없어요.</p>`;
  }

  let cells = '';
  for (let r = 0; r < N; r++) for (let col = 0; col < N; col++) {
    const k = `${r},${col}`, val = v.board[r][col], own = v.area ? v.area[r][col] : 0;
    const cls = ['baduk-cell'];
    if (r === 0) cls.push('baduk-t'); if (r === N - 1) cls.push('baduk-b');
    if (col === 0) cls.push('baduk-l'); if (col === N - 1) cls.push('baduk-r');
    let attrs = '', inner = STARS.has(k) ? '<i class="baduk-star"></i>' : '';
    if (val) {
      if (k === lastAt && playing) cls.push('baduk-last');
      if (dead.has(k)) cls.push('baduk-dead');
      inner += `<span class="baduk-stone baduk-${tone(val)}"></span>`;
      if (dead.has(k) && !own) inner += '<i class="baduk-x">×</i>';   // 집 주인이 있으면 네모로, 없으면 ×
      if (counting) { cls.push('baduk-tog'); attrs = ` role="button" title="${dead.has(k) ? '살리기' : '죽은 돌로 표시'}" ${sendAttr({ type: 'dead', r, c: col })}`; }
    } else if (playing && legal.has(k)) {
      cls.push('baduk-can');
      attrs = ` role="button" ${sendAttr({ type: 'place', r, c: col })}`;
      inner += '<i class="baduk-dot"></i>';
    } else if (playing && ko.has(k)) {
      inner += '<i class="baduk-komark" title="패: 바로 되따낼 수 없어요"></i>';
    }
    if (own) inner += `<i class="baduk-own baduk-own-${tone(own)}"></i>`;
    cells += `<div class="${cls.join(' ')}"${attrs}>${inner}</div>`;
  }
  const legend = playing
    ? '<span class="baduk-key baduk-lastkey"></span> 마지막 수 · <span class="baduk-key baduk-kokey"></span> 패(지금 못 두는 곳)'
    : '흐린 돌 = 죽은 돌 · 작은 네모 = 그쪽 집(돌 색)';
  h += `<div class="baduk-board"><div class="baduk-grid${v.myTurn && !v.over ? ' baduk-myturn' : ''}">${cells}</div><p class="baduk-legend">${legend}</p></div>`;

  if (playing && v.myTurn) {
    h += `<div class="actions baduk-actions"><button ${sendAttr({ type: 'pass' })}>통과</button></div>`;
  } else if (counting) {
    const mine = v.agree && v.agree.me, theirs = v.agree && v.agree.opp;
    h += '<div class="actions baduk-actions">'
      + (mine ? '<button class="primary" disabled>확인했어요</button>' : `<button class="primary" ${sendAttr({ type: 'score' })}>이대로 계가</button>`)
      + (v.final ? '' : `<button ${sendAttr({ type: 'resume' })}>계속 두기</button>`)
      + '</div>';
    h += `<p class="meta">나 ${mine ? '<b class="baduk-ok">확인 ✓</b>' : '아직'} · 상대 ${theirs ? '<b class="baduk-ok">확인 ✓</b>' : '아직'}</p>`;
  }

  const lastText = !v.last ? '아직 둔 수가 없어요'
    : v.last.pass ? `${v.last.mine ? '내가' : '상대가'} 통과`
      : `${v.last.mine ? '내' : '상대'} 마지막 수 ${coord(v.last.at)}${v.last.captured ? ` · ${v.last.captured}개 잡음` : ''}`;
  h += `<p class="hint">${v.moves}수째 (최대 ${v.maxMoves}) · ${esc(lastText)} · 백 덤 ${v.komi}<br><small>칸 이름: a~i 왼→오 · 1~9 위→아래</small></p>`;
  return h;
}
