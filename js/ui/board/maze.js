// 기억의 미로 화면: 7×7 칸. 보이는 벽은 굵은 선(흐리면 곧 사라짐), 지나간 길은 점선, 갈 길 미리보기는 노란 화살표.
// 갈 길은 local.path(방향 배열)·local.pk(그때 내 차례 번호)로 들고, 차례 번호가 바뀌면 버린다.
// 두 배 기회는 local.dk가 지금 내 차례 번호일 때만 켜진 것으로 본다. 방향 버튼이나 끝 칸 옆 칸을 눌러 한 걸음씩 늘린다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { stepOf, edgeKey } from '../../games/maze.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const ARROW = { n: '↑', s: '↓', w: '←', e: '→' };
const DIR_KO = { n: '위', s: '아래', w: '왼쪽', e: '오른쪽' };
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

function lastLines(v) {
  let h = '';
  const ml = v.myLast, ol = v.oppLast;
  if (ol && v.lastMover === 'opp') {
    const what = ol.exited ? '상대가 출구에 닿았어요.' : ol.hit ? '상대가 벽에 부딪혀 출발점으로 돌아갔어요.' : `상대가 움직였어요.${ol.double ? ' (두 배 기회)' : ''}`;
    h += `<div class="last ${ol.hit ? 'good' : ''}"><b>${esc(what)}</b></div>`;
  }
  if (ml) {
    let head, body = '';
    if (ml.exited) head = '출구에 닿았어요!';
    else if (ml.hit === 'wall') { head = `${ml.steps + 1}걸음째에 벽에 부딪혔어요.`; body = '출발점으로 돌아왔어요. 빨간 벽을 기억하세요.'; }
    else if (ml.hit === 'edge') { head = `${ml.steps + 1}걸음째에 판 끝에 부딪혔어요.`; body = '출발점으로 돌아왔어요.'; }
    else head = `${ml.steps}걸음 갔어요.${ml.double ? ' (두 배 기회)' : ''}`;
    h += `<div class="last ${ml.hit ? 'bad' : ml.exited ? 'good' : ''}"><b>내 지난 차례: ${esc(head)}</b>${body ? `<div class="last-body">${esc(body)}</div>` : ''}</div>`;
  }
  return h;
}

export default function render(v, c) {
  const L = (c && c.local) || {}, N = v.n;
  const dbl = v.myTurn && v.myDouble && L.dk === v.myTurns;
  const max = dbl ? v.doubleSteps : v.maxSteps;
  const wallKeys = new Set(v.walls.map(edgeKey));
  const atExit = p => same(p, v.exit);

  // 갈 길: 지금 차례에 만든 것만. 판 밖·보이는 벽·출구 뒤는 잘라 낸다
  const path = [], trail = [v.me];
  if (v.myTurn && L.pk === v.myTurns && Array.isArray(L.path)) {
    for (const d of L.path.slice(0, max)) {
      const cur = trail[trail.length - 1];
      if (atExit(cur)) break;
      const e = typeof d === 'string' ? stepOf(cur[0], cur[1], d) : null;
      if (!e || wallKeys.has(edgeKey(e))) break;
      path.push(d); trail.push(e.to);
    }
  }
  const end = trail[trail.length - 1];
  const add = {};   // 방향 → 한 걸음 늘린 local
  if (v.myTurn && path.length < max && !atExit(end)) {
    for (const d of ['n', 'e', 's', 'w']) {
      const e = stepOf(end[0], end[1], d);
      if (e && !wallKeys.has(edgeKey(e))) add[d] = { at: e.to, local: { path: [...path, d], pk: v.myTurns } };
    }
  }

  // 칸마다 그릴 것 모으기
  const extra = Array.from({ length: N }, () => Array.from({ length: N }, () => ''));
  for (const w of v.walls) extra[w.r][w.c] += `<i class="maze-w maze-w${w.k === 'h' ? 's' : 'e'} l${w.left}${w.fresh ? ' fresh' : ''}"></i>`;
  if (v.maze) {
    v.maze.hw.forEach((row, r) => row.forEach((on, col) => { if (on && !wallKeys.has(`h${r}-${col}`)) extra[r][col] += '<i class="maze-w maze-ws all"></i>'; }));
    v.maze.vw.forEach((row, r) => row.forEach((on, col) => { if (on && !wallKeys.has(`v${r}-${col}`)) extra[r][col] += '<i class="maze-w maze-we all"></i>'; }));
  }
  for (const p of v.paths) extra[p.r][p.c] += `<i class="maze-p maze-p${p.k === 'h' ? 's' : 'e'}"></i>`;
  path.forEach((d, i) => { const [r, col] = trail[i]; extra[r][col] += `<i class="maze-a maze-a${d}"><b>${ARROW[d]}</b></i>`; });
  const bump = v.myLast && v.myLast.hit && v.lastMover === 'me' ? v.myLast.stop : null;
  const addAt = Object.values(add);

  let cells = '';
  for (let r = 0; r < N; r++) for (let col = 0; col < N; col++) {
    const at = [r, col], cls = ['maze-cell'];
    if (same(at, v.start)) cls.push('maze-start');
    if (atExit(at)) cls.push('maze-exit');
    let attrs = '';
    const a = addAt.find(x => same(x.at, at));
    if (a) { cls.push('maze-can'); attrs = localAttr(a.local); }
    if (path.length && same(at, end)) cls.push('maze-end');
    let inner = extra[r][col];
    if (atExit(at)) inner += '<span class="maze-flag">🏁</span>';
    else if (same(at, v.start)) inner += '<span class="maze-label">출발</span>';
    if (bump && same(at, bump)) inner += '<i class="maze-x">✕</i>';
    const meHere = same(at, v.me), opHere = same(at, v.opp);
    if (meHere && opHere) cls.push('maze-pair');
    if (opHere) inner += '<span class="maze-pc op"></span>';
    if (meHere) inner += '<span class="maze-pc me"></span>';
    cells += `<div class="${cls.join(' ')}" ${attrs}>${inner}</div>`;
  }

  let h = `<div class="chips"><span>나 <b>${v.myTurns}</b>/${v.maxTurns}차례</span><span class="maze-dbl">두 배 기회 · 나 ${v.myDouble ? '있음' : '씀'} · 상대 ${v.oppDouble ? '있음' : '씀'}</span><span>상대 <b>${v.oppTurns}</b>/${v.maxTurns}</span></div>`;
  h += lastLines(v);
  if (v.over) { if (v.reason) h += meta(v.reason); h += meta('미로 전체를 공개했어요. 회색 선은 내가 못 본 벽이에요.'); }
  else h += turnNote(v.myTurn, path.length ? `${path.length}걸음 정했어요. "가기"를 누르면 출발해요.` : `갈 길을 1~${max}걸음 정하세요.`, '상대가 길을 고르는 중…');

  h += `<div class="maze-board${v.myTurn ? ' maze-myturn' : ''}">${cells}</div>`;
  h += '<div class="maze-legend"><span><i class="maze-key me"></i>나</span><span><i class="maze-key op"></i>상대</span><span><i class="maze-key wall"></i>알아낸 벽</span><span><i class="maze-key path"></i>지나간 길</span></div>';

  if (v.myTurn) {
    const dirBtn = d => (add[d] ? `<button class="maze-dir maze-d${d}" ${localAttr(add[d].local)} aria-label="${DIR_KO[d]}">${ARROW[d]}</button>` : `<button class="maze-dir maze-d${d}" disabled aria-label="${DIR_KO[d]}">${ARROW[d]}</button>`);
    h += `<div class="maze-pad">${dirBtn('n')}${dirBtn('w')}<span class="maze-count">${path.length}/${max}</span>${dirBtn('e')}${dirBtn('s')}</div>`;
    h += '<div class="actions maze-actions">';
    h += path.length ? `<button ${localAttr({ path: path.slice(0, -1), pk: v.myTurns })}>한 칸 빼기</button><button ${localAttr({ path: [], pk: v.myTurns })}>다시</button>` : '<button disabled>한 칸 빼기</button><button disabled>다시</button>';
    if (v.myDouble) {
      h += dbl
        ? `<button class="on" ${localAttr({ dk: null, path: path.slice(0, v.maxSteps), pk: v.myTurns })}>두 배 기회 끄기</button>`
        : `<button ${localAttr({ dk: v.myTurns, path, pk: v.myTurns })}>두 배 기회 쓰기 (${v.doubleSteps}걸음)</button>`;
    }
    h += '</div>';
    if (dbl) h += `<p class="hint">${v.maxSteps + 1}걸음 이상 갈 때만 두 배 기회가 쓰여요. 한 게임에 한 번이에요.</p>`;
    const move = path.length > v.maxSteps ? { type: 'move', dirs: path, double: true } : { type: 'move', dirs: path };
    h += path.length ? `<button class="primary big" ${sendAttr(move)}>가기 (${path.length}걸음)</button>` : '<button class="primary big" disabled>방향을 골라 주세요</button>';
  }
  h += `<p class="hint">벽에 부딪히면 출발점으로 돌아가요. 알아낸 벽은 내 다음 차례 2번 동안만 보여요(흐린 벽은 곧 사라져요). 지나간 길은 계속 보여요.</p>`;
  return h;
}
