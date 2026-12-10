// 배 찾기 화면: 판 하나(.subs-board)에 바다 두 개 — 위 상대 바다(쏘는 곳, 크게), 아래 내 바다(작게)와 남은 배 목록.
// 배치 단계엔 내 바다만 크게: 배를 눌러 고르면(c.local.sel = 배 번호) 옮길 수 있는 칸에 점이 찍히고, 판 밖 버튼으로 한 칸씩 밀기·돌리기.
// 쏘기: 칸을 한 번 누르면 조준(c.local.aim = { k: 내가 쏜 수, r, c }), 한 번 더 누르거나 "쏘기" 버튼으로 쏜다. k가 다르면(이미 쏨) 무시한다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { N, COLS, cellName, cellsOf, canPlace, nearestSpot } from '../../games/subs.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const inBoard = (r, c) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < N && c >= 0 && c < N;
const okShip = sh => sh && Number.isInteger(sh.len) && sh.len >= 1 && sh.len <= N && inBoard(sh.r, sh.c) && (sh.dir === 'h' || sh.dir === 'v');
const lenOk = n => (Number.isInteger(n) && n >= 1 && n <= N ? n : 1);

/** 칸 번호 → 배 조각 class(공개된 배만). 조각: 머리·가운데·꼬리 */
function shipMap(ships, extra = sh => '') {
  const m = new Map();
  ships.forEach((sh, i) => {
    if (!okShip(sh)) return;
    cellsOf(sh).forEach(([r, c], k) => {
      if (!inBoard(r, c)) return;
      const part = sh.len === 1 ? 'one' : k === 0 ? 'head' : k === sh.len - 1 ? 'tail' : 'mid';
      m.set(r * N + c, { i, cls: `subs-ship subs-${sh.dir} subs-${part}${sh.sunk ? ' subs-sunk' : ''}${extra(sh)}` });
    });
  });
  return m;
}
const shotMap = shots => new Map(shots.filter(x => inBoard(x.r, x.c)).map(x => [x.r * N + x.c, x]));
const mark = x => (x.res === 'miss' ? '<i class="subs-dot"></i>' : '<i class="subs-x">✕</i>');
const RES_KO = { miss: '빗나감', hit: '맞음', sunk: '격침' };

/** 바다 하나: 위에 열 글자(A~H), 왼쪽에 행 번호(1~8). cell(r, c) → { cls, attr, inner, label } */
function sea(cell, cls) {
  let h = `<div class="subs-sea ${cls}"><span class="subs-ax"></span>`;
  for (let c = 0; c < N; c++) h += `<span class="subs-ax">${COLS[c]}</span>`;
  for (let r = 0; r < N; r++) {
    h += `<span class="subs-ax">${r + 1}</span>`;
    for (let c = 0; c < N; c++) {
      const x = cell(r, c);
      h += `<div class="subs-cell${x.cls.length ? ` ${x.cls.join(' ')}` : ''}"${x.attr ? ` role="button" ${x.attr}` : ''} aria-label="${esc(cellName(r, c) + (x.label ? ` ${x.label}` : ''))}">${x.inner || ''}</div>`;
    }
  }
  return h + '</div>';
}

/** 남은 배 목록: 칸 수만큼 네모, 격침은 흐리게 줄 긋기 */
const fleetList = ships => `<span class="subs-fleet">${ships.map(sh => `<span class="subs-fl${sh.sunk ? ' subs-fl-sunk' : ''}" aria-label="${lenOk(sh.len)}칸 배${sh.sunk ? ' 격침' : ''}">${'<i></i>'.repeat(lenOk(sh.len))}</span>`).join('')}</span>`;
const sunkCount = ships => ships.filter(sh => sh.sunk).length;

/** 배치 중 고른 배(지금 고칠 수 있을 때만) */
function cleanSel(L, v) {
  if (v.over || v.stage !== 'setup' || v.myReady) return null;
  return Number.isInteger(L.sel) && L.sel >= 0 && L.sel < v.myShips.length && okShip(v.myShips[L.sel]) ? L.sel : null;
}
/** 조준한 칸(지금 쏠 수 있고, 아직 안 쏜 칸일 때만) */
function cleanAim(L, v) {
  const a = L.aim;
  if (v.over || v.stage !== 'play' || !v.myTurn || !a || typeof a !== 'object' || a.k !== v.myShots.length || !inBoard(a.r, a.c)) return null;
  return v.myShots.some(x => x.r === a.r && x.c === a.c) ? null : { r: a.r, c: a.c };
}

/** 배치 단계의 내 바다(크게) */
function setupSea(v, sel) {
  const ships = shipMap(v.myShips), fleet = v.myShips, active = !v.over && !v.myReady;
  const cur = sel != null ? fleet[sel] : null;
  return sea((r, c) => {
    const s = ships.get(r * N + c), cls = [];
    let attr = '', label = s ? `${fleet[s.i].len}칸 배` : '';
    if (s) cls.push(s.cls);
    if (!active) return { cls, label };
    if (s && cur && s.i === sel) { cls.push('subs-sel'); attr = localAttr({ sel: null }); label += ' (고름)'; }
    else if (s) { cls.push('subs-pick'); attr = localAttr({ sel: s.i }); }
    else if (cur && canPlace(fleet, sel, r, c, cur.dir)) {
      cls.push('subs-spot'); attr = sendAttr({ type: 'place', ship: sel, r, c, dir: cur.dir }); label = '여기로 옮기기';
    }
    return { cls, attr, label };
  }, `subs-big${active ? ' subs-active' : ''}`);
}

/** 상대 바다(쏘는 곳, 크게) */
function oppSea(v, aim) {
  const ships = shipMap(v.oppShips, sh => (sh.sunk ? '' : ' subs-reveal')), shots = shotMap(v.myShots);
  const can = !v.over && v.stage === 'play' && v.myTurn;
  const last = v.last && v.last.by === 'me' ? v.last : null;
  return sea((r, c) => {
    const s = ships.get(r * N + c), x = shots.get(r * N + c), cls = [];
    let attr = '', inner = '', label = '';
    if (s) cls.push(s.cls);
    if (x) { cls.push(`subs-${x.res}`); inner = mark(x); label = RES_KO[x.res] || ''; }
    if (last && last.r === r && last.c === c) cls.push('subs-lastshot');
    if (!x && can) {
      if (aim && aim.r === r && aim.c === c) { cls.push('subs-aim'); attr = sendAttr({ type: 'fire', r, c }); inner = '<i class="subs-cross"></i>'; label = '조준함, 누르면 쏴요'; }
      else { cls.push('subs-can'); attr = localAttr({ aim: { k: v.myShots.length, r, c } }); }
    }
    return { cls, attr, inner, label };
  }, `subs-big${can ? ' subs-active' : ''}`);
}

/** 내 바다(작게): 내 배 + 상대가 쏜 자리 */
function mySea(v) {
  const ships = shipMap(v.myShips), shots = shotMap(v.oppShots);
  const last = v.last && v.last.by === 'opp' ? v.last : null;
  return sea((r, c) => {
    const s = ships.get(r * N + c), x = shots.get(r * N + c), cls = [];
    if (s) cls.push(s.cls);
    if (x) cls.push(`subs-${x.res}`);
    if (last && last.r === r && last.c === c) cls.push('subs-lastshot');
    return { cls, inner: x ? mark(x) : '', label: x ? RES_KO[x.res] : '' };
  }, 'subs-small');
}

function board(v, sel, aim) {
  if (v.stage === 'setup') {
    return `<div class="subs-board"><div class="subs-label">내 바다 ${fleetList(v.myShips)}</div>${setupSea(v, sel)}</div>`;
  }
  return '<div class="subs-board">'
    + `<div class="subs-label">상대 바다 <small>· 남은 배</small> ${fleetList(v.oppShips)}</div>${oppSea(v, aim)}`
    + `<div class="subs-mine">${mySea(v)}<div class="subs-mine-side"><div class="subs-label">내 바다</div>${fleetList(v.myShips)}<small>격침당한 배 ${sunkCount(v.myShips)} / ${v.myShips.length}</small></div></div>`
    + '</div>';
}

/** 마지막 발 결과 띠 */
function lastBanner(v) {
  if (v.over) {
    const f = v.final || {}, tone = f.winner === 'me' ? 'good' : f.winner === 'opp' ? 'bad' : '';
    const head = f.winner === 'me' ? '내가 이겼어요' : f.winner === 'opp' ? '상대가 이겼어요' : '비겼어요';
    return `<div class="last ${tone}"><b>${head}</b><div class="last-body">${esc(v.reason || '')} 점선 배는 끝나고 공개된 상대 배예요.</div></div>`;
  }
  if (!v.last) return '';
  const mine = v.last.by === 'me', list = mine ? v.myShots : v.oppShots;
  const x = list.find(s => s.r === v.last.r && s.c === v.last.c);
  if (!x || !inBoard(x.r, x.c)) return '';
  let res;
  if (x.res === 'miss') res = '빗나갔어요';
  else if (x.res === 'hit') res = mine ? '맞았어요!' : '내 배가 맞았어요';
  else res = mine ? `상대 ${lenOk(x.len)}칸 배를 가라앉혔어요!` : `내 ${lenOk(x.len)}칸 배가 가라앉았어요`;
  const tone = x.res === 'miss' ? '' : mine ? 'good' : 'bad';
  return `<div class="last ${tone}"><div class="last-body">${mine ? '내가' : '상대가'} <b>${cellName(x.r, x.c)}</b>에 쐈어요 → <b>${esc(res)}</b></div></div>`;
}

/** 판 밖 버튼: 배치(밀기·돌리기·섞기·시작) / 쏘기 */
function actions(v, sel, aim) {
  if (v.over) return '';
  if (v.stage === 'setup') {
    if (v.myReady) return '';
    let h = '<div class="subs-actions">';
    if (sel != null) {
      const sh = v.myShips[sel], fleet = v.myShips;
      const move = (dr, dc, text) => (canPlace(fleet, sel, sh.r + dr, sh.c + dc, sh.dir)
        ? `<button ${sendAttr({ type: 'place', ship: sel, r: sh.r + dr, c: sh.c + dc, dir: sh.dir })} aria-label="${text}">${text.slice(0, 1)}</button>`
        : `<button disabled aria-label="${text}">${text.slice(0, 1)}</button>`);
      const nd = sh.dir === 'h' ? 'v' : 'h', spot = nearestSpot(fleet, sel, nd, sh.r, sh.c);
      const turn = spot ? `<button ${sendAttr({ type: 'place', ship: sel, r: spot[0], c: spot[1], dir: nd })}>⟳ 돌리기</button>` : '<button disabled>⟳ 돌리기</button>';
      h += `<p class="hint">${sh.len}칸 배를 골랐어요. 점 찍힌 칸을 누르면 배 머리(위·왼쪽 끝)가 그리로 가요.</p>`;
      h += `<div class="subs-nudge">${move(0, -1, '←왼쪽')}${move(-1, 0, '↑위')}${move(1, 0, '↓아래')}${move(0, 1, '→오른쪽')}${turn}<button ${localAttr({ sel: null })}>다 됐어요</button></div>`;
    } else {
      h += '<p class="hint">배를 누르면 옮기거나 돌릴 수 있어요. 배끼리는 맞닿을 수 없어요(대각선도).</p>';
    }
    h += `<div class="actions subs-row"><button ${sendAttr({ type: 'shuffle' })}>🔀 다시 섞기</button></div>`;
    h += `<button class="primary big" ${sendAttr({ type: 'ready' })}>이대로 시작</button></div>`;
    return h;
  }
  if (!v.myTurn) return '';
  if (aim) return `<div class="subs-actions"><button class="primary big" ${sendAttr({ type: 'fire', r: aim.r, c: aim.c })}>${cellName(aim.r, aim.c)} 쏘기</button></div>`;
  return '<div class="subs-actions"><p class="hint">상대 바다의 칸을 누르면 조준, 한 번 더 누르면 쏴요.</p><button class="primary big" disabled>쏠 칸을 고르세요</button></div>';
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const sel = cleanSel(L, v), aim = cleanAim(L, v);
  let h = '';
  if (!v.over) {
    let mine, wait;
    if (v.stage === 'setup') {
      mine = '배 자리를 확인하고 "이대로 시작"을 눌러요.';
      wait = '시작을 눌렀어요. 상대가 배를 놓는 중…';
    } else {
      mine = v.lastChance ? '상대가 내 배를 다 가라앉혔어요! 이 한 발로 마지막 배를 맞히면 비겨요.' : '상대 바다에 한 발 쏴요.';
      wait = v.lastChance ? '다 가라앉혔어요! 상대의 마지막 한 발…' : '상대가 쏠 곳을 고르는 중…';
    }
    h += turnNote(v.myTurn, mine, wait);
    if (v.stage === 'setup') h += meta(`상대: ${v.oppReady ? '준비 끝' : '배치 중'} · ${v.iFirst ? '내가 먼저 쏴요' : '상대가 먼저 쏴요'}`);
    else h += meta(`쏜 횟수 나 ${v.myShots.length} · 상대 ${v.oppShots.length} · 격침 나 ${sunkCount(v.oppShips)}척 · 상대 ${sunkCount(v.myShips)}척`);
  }
  h += lastBanner(v);
  h += board(v, sel, aim);
  h += actions(v, sel, aim);
  h += '<details class="subs-help"><summary>읽는 법</summary><p><i class="subs-dot subs-inline"></i> 빗나감 · <b class="subs-xtext">✕</b> 맞음 · 붉은 배 = 격침(몇 칸 배인지 보여요). 맞음만으로는 어느 배인지 알려 주지 않아요.</p><p>밝은 테두리 칸이 마지막으로 쏜 곳이에요.</p></details>';
  return h;
}
