// 눈치 윷놀이 화면: 점 29개 윷판(SVG 네모 + 대각선, 점마다 말), 윷가락 고르기(두 가락을 눌러 배/등 바꾸고 내기), 말 고르기(말 → 도착 칸).
// 고른 면은 c.local.yp = { n: 던지기 번호, f: [백도 가락 배?, 보통 가락 배?] }(번호가 다르면 무시하고 등·등부터),
// 고른 말은 c.local.sel(점 번호, 출발 전 말은 -1). 지금 고를 수 있는 말이 아니면 무시한다.
import { esc, sendAttr, turnNote } from '../kit.js';
import { POS, BIG, START, OUT, rollOf } from '../../games/yut.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;

// 판 좌표(%): 0~30 격자를 판 안쪽 여백만 남기고 편다
const PAD = 8, STEP = (100 - PAD * 2) / 30;
const at = p => POS[p].map(n => +(PAD + n * STEP).toFixed(2));
const [L0, L1] = [PAD, 100 - PAD];
const LINES = `<rect x="${L0}" y="${L0}" width="${L1 - L0}" height="${L1 - L0}"/>`
  + `<line x1="${L1}" y1="${L0}" x2="${L0}" y2="${L1}"/><line x1="${L0}" y1="${L0}" x2="${L1}" y2="${L1}"/>`
  // 출발점에서 위로 가는 방향 화살표
  + (() => { const [x, y1] = at(0), [, y2] = at(1), m = (y1 + y2) / 2; return `<polygon class="yut-arrow" points="${x},${m - 2.6} ${x - 2.4},${m + 2} ${x + 2.4},${m + 2}"/>`; })();

const STICK_NAME = ['백도 가락', '보통 가락'];
const face = f => (f ? '배' : '등');
/** 윷가락 하나: flat = 배(평평한 면)가 위, mark = 백도 가락(배 쪽에 표시) */
const stick = (flat, mark, extra = '') => `<span class="yut-stick ${flat ? 'flat' : 'round'}${mark ? ' mark' : ''}${extra}">${flat && mark ? '<i>백</i>' : ''}</span>`;
const pair = (f, extra) => stick(f[0], true, extra) + stick(f[1], false, extra);
const stepWord = r => (r.steps < 0 ? '1칸 뒤로' : `${r.steps}칸`);
const ids = list => list.map(i => i + 1).join('·');

/** 옮긴 내용 한 줄: e = 기록(view.last·log 한 칸) */
function moveText(e) {
  const owner = e.mine ? '내' : '상대', victim = e.mine ? '상대' : '내';
  if (e.pass) return `${owner} 말이 판 위에 없어서 그냥 넘어갔어요.`;
  const pw = e.moved > 1 ? `업은 말 ${e.moved}개가` : e.from === START ? '새 말이' : '말이';
  if (e.to === OUT) return `${owner} ${pw} 났어요!`;
  if (e.to === START) return `${owner} ${pw} 출발로 돌아갔어요.`;
  if (e.cap) return `${owner} ${pw} ${victim} 말 ${e.cap}개를 잡았어요!`;
  if (e.stack) return `${owner} ${pw} 다른 말과 업혔어요.`;
  return `${owner} ${pw} ${stepWord(e)} 갔어요.`;
}

/** 공개된 던지기: 4가락 + 결과(+ 옮긴 내용) */
function rollBox(r, done) {
  const tail = done ? moveText(r) : (r.mine ? '어느 말을 옮길지 골라요.' : '상대가 옮길 말을 고르는 중이에요.');
  return `<div class="yut-roll ${r.mine ? 'mine' : 'opp'}">`
    + `<div class="yut-roll-sticks"><span class="yut-who">나</span>${pair(r.sticks.mine, ' small')}<span class="yut-who">상대</span>${pair(r.sticks.opp, ' small')}</div>`
    + `<div class="yut-roll-res"><small>${r.n}번째 · ${r.mine ? '내가 가요' : '상대가 가요'}</small><b>${esc(r.name)}</b><span>${stepWord(r)}${r.extra ? ' · 한 번 더!' : ''}</span></div>`
    + `<div class="yut-roll-move">${esc(tail)}</div></div>`;
}

function side(name, who, pcs, active, status) {
  const wait = pcs.filter(p => p === START).length, out = pcs.filter(p => p === OUT).length, on = pcs.length - wait - out;
  return `<div class="yut-side${active ? ' active' : ''}"><span class="yut-stone ${who} mini"></span><b>${esc(name)}</b>`
    + `<small>대기 ${wait} · 판 ${on} · 남 ${out}</small><small class="yut-status">${esc(status)}</small></div>`;
}

/** 이 말 묶음을 옮기는 버튼 글: "1번 말 → 잡기" */
function optLabel(o) {
  const who = o.from === START ? '새 말' : `${ids(o.pieces)}번 말`;
  const where = o.to === OUT ? '나기' : o.to === START ? '출발로' : o.cap ? `잡기 ${o.cap}개` : o.stack ? '업기' : '이동';
  return `${who} → ${where}`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const moving = !v.over && v.stage === 'move' && v.myTurn;
  const opts = moving ? v.options : [];
  const sel = opts.find(o => o.from === L.sel) || null;          // 지금 고를 수 있는 말이 아니면 무시
  const throwing = !v.over && v.stage === 'throw';

  // 위쪽: 두 사람(가는 쪽 강조) · 던지기 수 · 차례 안내
  const myStatus = v.over ? '' : throwing ? (v.myPick ? '냈어요' : '고르는 중') : (v.iMove ? '말 고르는 중' : '');
  const oppStatus = v.over ? '' : throwing ? (v.oppPicked ? '냈어요' : '고르는 중') : (!v.iMove ? '말 고르는 중' : '');
  let h = `<div class="yut-sides">${side(c.meName, 'me', v.mine, !v.over && v.iMove, myStatus)}${side(c.oppName, 'opp', v.opp, !v.over && !v.iMove, oppStatus)}</div>`;
  h += meta(v.over ? `던지기 ${v.throwNo}번으로 끝났어요` : `던지기 ${v.throwNo} / ${v.maxThrows} · ${v.iMove ? '이번엔 내가 가요' : '이번엔 상대가 가요(나는 막기)'}`);

  if (!v.over) {
    let mine, wait = '상대가 고르는 중…';
    if (throwing) {
      mine = v.iMove ? '내가 갈 차례! 큰 수가 나오게 내 윷가락 면을 몰래 정해요.' : '상대가 갈 차례! 작은 수나 백도가 나오게 면을 몰래 정해요.';
      if (v.myPick) wait = '냈어요. 상대가 면을 고르는 중…';
    } else {
      mine = sel ? '도착 칸(빛나는 점)이나 아래 버튼을 눌러 옮기세요.' : '옮길 말을 고르세요.';
      wait = '상대가 옮길 말을 고르는 중…';
    }
    h += turnNote(v.myTurn, mine, wait);
  } else if (v.reason) h += `<p class="hint">${esc(v.reason)}</p>`;

  // 공개된 던지기(말 고르는 중이면 이번 것, 아니면 지난 것)
  if (v.roll) h += rollBox({ ...v.roll, mine: v.iMove }, false);
  else if (v.last) h += rollBox(v.last, true);

  // 면 고르기
  if (throwing && !v.myPick) {
    const yp = L.yp;
    const f = yp && yp.n === v.throwNo && Array.isArray(yp.f) && yp.f.length === 2 ? yp.f.map(x => x === true) : [false, false];
    const btns = [0, 1].map(i => {
      const next = f.slice(); next[i] = !next[i];
      return `<button class="yut-stick-btn" ${localAttr({ yp: { n: v.throwNo, f: next } })}>${stick(f[i], i === 0, ' big')}<small>${STICK_NAME[i]}</small><b>${face(f[i])}</b></button>`;
    }).join('');
    // 상대가 낼 수 있는 네 가지에 따라 나오는 결과(내 면 기준)
    const odds = [[false, false], [true, false], [false, true], [true, true]].map(o => {
      const r = rollOf([f, o]);
      return `<span class="yut-odd${r.steps < 0 ? ' back' : r.extra ? ' extra' : ''}"><small>상대 ${face(o[0])}·${face(o[1])}</small><b>${r.name}</b></span>`;
    }).join('');
    h += `<div class="yut-pick"><div class="yut-pick-sticks">${btns}</div>`
      + `<div class="yut-odds">${odds}</div>`
      + `<p class="hint">가락을 누르면 배/등이 바뀌어요. 상대 면은 둘 다 낸 뒤에 공개돼요.</p>`
      + `<button class="primary big" ${sendAttr({ type: 'throw', flat: f })}>이대로 내기 (${face(f[0])}·${face(f[1])})</button></div>`;
  } else if (throwing && v.myPick) {
    h += `<div class="yut-pick done"><span>내가 낸 면</span>${pair(v.myPick, '')}<b>${face(v.myPick[0])}·${face(v.myPick[1])}</b><small>${v.oppPicked ? '' : '상대를 기다리는 중…'}</small></div>`;
  }

  // 판: 점마다 내 말(번호)·상대 말, 고를 수 있는 말·도착 칸 표시
  const fromSet = new Map(opts.map(o => [o.from, o]));
  const last = v.last && !v.last.pass ? v.last : null;
  const pts = POS.map((_, p) => {
    const me = v.mine.map((q, i) => (q === p ? i : -1)).filter(i => i >= 0);
    const op = v.opp.filter(q => q === p).length;
    const cls = ['yut-pt'];
    if (BIG.includes(p)) cls.push('big');
    if (p === 0) cls.push('home');
    let attr = '';
    if (sel && sel.to === p) { cls.push('can'); attr = sendLocal({ type: 'move', from: '$sel' }); }
    else if (fromSet.has(p)) { cls.push(sel && sel.from === p ? 'sel' : 'pick'); attr = localAttr({ sel: sel && sel.from === p ? null : p }); }
    if (last && last.to === p && (me.length || op)) cls.push(last.mine ? 'last-me' : 'last');
    let inner;
    if (me.length) inner = `<span class="yut-stone me">${ids(me)}</span>`;
    else if (op) inner = `<span class="yut-stone opp">${op > 1 ? `×${op}` : ''}</span>`;
    else inner = p === 0 ? '<span class="yut-home">출발<br>도착</span>' : '<span class="yut-dot"></span>';
    const [x, y] = at(p);
    return `<div class="${cls.join(' ')}" style="left:${x}%;top:${y}%"${attr ? ` role="button" ${attr}` : ''}>${inner}</div>`;
  }).join('');

  // 판 아래: 출발 전 말(대기)·난 말. 출발 전 말을 내보낼 수 있으면 누를 수 있다
  const tray = (pcs, who, label, canStart) => {
    const wait = pcs.map((q, i) => (q === START ? i : -1)).filter(i => i >= 0), out = pcs.filter(q => q === OUT).length;
    const opt = canStart ? fromSet.get(START) : null, on = opt && sel === opt;
    const stones = wait.map(i => `<span class="yut-stone ${who}">${who === 'me' ? i + 1 : ''}</span>`).join('') || '<span class="yut-none">없음</span>';
    const attr = opt ? ` role="button" ${localAttr({ sel: on ? null : START })}` : '';
    const goal = who === 'me' && sel && sel.to === OUT ? ` <span class="yut-goal can" role="button" ${sendLocal({ type: 'move', from: '$sel' })}>여기로 나기</span>` : '';
    return `<div class="yut-tray ${who}"><span class="yut-tray-label">${esc(label)}</span><span class="yut-wait${opt ? (on ? ' sel' : ' pick') : ''}${who === 'me' && sel && sel.to === START ? ' back' : ''}"${attr}>${stones}</span><span class="yut-outs">남 <b>${out}</b>${goal}</span></div>`;
  };
  h += `<div class="yut-board"><div class="yut-field"><svg class="yut-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${LINES}</svg>${pts}</div>`
    + `<div class="yut-trays">${tray(v.mine, 'me', '내 대기', true)}${tray(v.opp, 'opp', '상대 대기', false)}</div></div>`;

  // 말 고르기 버튼(판에서 누르기 어려울 때도)
  if (moving) {
    h += `<div class="yut-moves"><div class="actions">${opts.map(o => `<button class="${sel === o ? 'on' : ''}" ${localAttr({ sel: sel === o ? null : o.from })}>${esc(optLabel(o))}</button>`).join('')}</div>`;
    h += sel ? `<button class="primary big" ${sendLocal({ type: 'move', from: '$sel' })}>${esc(optLabel(sel))} 옮기기</button>` : '<button class="primary big" disabled>먼저 말을 고르세요</button>';
    h += '</div>';
  }

  h += `<details class="yut-help"><summary>판 읽는 법</summary><p>큰 점(모서리·가운데)에 <b>멈추면</b> 대각선 지름길로 들어가요. 지나가기만 하면 바깥길 그대로예요. 오른쪽 위 지름길로 가운데를 지나치면 왼쪽 아래 모서리로, 가운데에 멈추면 출발점 쪽으로 가요.</p><p>내 말 숫자(1·2)가 같이 적힌 말은 업힌 말이에요. 배 0 모 · 1 도(백도 가락이면 백도) · 2 개 · 3 걸 · 4 윷.</p></details>`;

  if (v.log.length) {
    h += `<div class="history yut-log"><b class="yut-log-title">지난 던지기</b><ol>${v.log.map(e => `<li class="${e.mine ? 'mine' : 'opp'}"><span class="yut-log-n">${e.n}</span><b>${esc(e.name)}</b><span>${esc(moveText(e))}${e.extra ? ' 한 번 더!' : ''}</span></li>`).join('')}</ol></div>`;
  }
  return h;
}
