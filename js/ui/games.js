// 게임별 화면. render(v, c) → HTML. c = { me(내 자리), meName, oppName, local(이 판 동안 유지되는 화면 상태) }
// 버튼 규칙(app.js가 처리): data-send='행동 JSON' 바로 보냄 · data-local='{"키":값}' 화면 상태만 바꿈 · data-send-local='행동 JSON'에서 "$키"를 화면 상태 값으로 채워 보냄
import { esc, tile, tileOf, card, scoreline, turnNote, betPanel, lastBanner, historyTable, resultWord, sendAttr, COLOR_KO } from './kit.js';
import morris from './board/morris.js';
import tiger from './board/tiger.js';
import janggi12 from './board/janggi12.js';
import walls from './board/walls.js';
import blindomok from './board/blindomok.js';
import bidomok from './board/bidomok.js';
import rail from './board/rail.js';
import link from './board/link.js';
import samenum from './board/samenum.js';
import hexagon from './board/hexagon.js';
import liar from './board/liar.js';
import truth from './board/truth.js';
import signal from './board/signal.js';
import maze from './board/maze.js';
import pyramid from './board/pyramid.js';
import gyulhap from './board/gyulhap.js';
import pairs from './board/pairs.js';
import sunmoon from './board/sunmoon.js';
import quattro from './board/quattro.js';
import laser from './board/laser.js';
import cardjang from './board/cardjang.js';
import yut from './board/yut.js';
import baseball from './board/baseball.js';
import subs from './board/subs.js';
import dots from './board/dots.js';
import four from './board/four.js';
import reversi from './board/reversi.js';
import mancala from './board/mancala.js';
import baduk from './board/baduk.js';
import omok from './board/omok.js';
import ttt9 from './board/ttt9.js';
import janggi from './board/janggi.js';
import liardice from './board/liardice.js';
import checkers from './board/checkers.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const sendLocal = a => `data-send-local='${esc(JSON.stringify(a))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;

function tiles(v, c) {
  const sel = v.hand.includes(c.local.sel) ? c.local.sel : null;
  let h = scoreline(c.meName, c.oppName, v.pts[c.me], v.pts[1 - c.me], '점') + meta(`${v.round} / ${v.rounds}판`);
  h += `<div class="opp-row">상대 남은 패 ${tile(null, 'black', { small: true })}×${v.oppLeft.black} ${tile(null, 'white', { small: true })}×${v.oppLeft.white}</div>`;
  if (v.pendingColor) h += `<div class="center">상대가 낸 패 ${tile(null, v.pendingColor)} <span>${COLOR_KO[v.pendingColor]}</span></div>`;
  else if (v.myPending != null) h += `<div class="center">내가 낸 패 ${tileOf(v.myPending)}</div>`;
  if (!v.over) h += turnNote(v.myTurn, v.leading ? '먼저 낼 패를 고르세요.' : '색을 보고 받아 낼 패를 고르세요.');
  h += `<div class="hand">${v.hand.map(n => tileOf(n, { sel: sel === n, attrs: v.myTurn ? localAttr({ sel: n }) : '' })).join('')}</div>`;
  if (v.myTurn && sel != null) h += `<button class="primary big" ${sendLocal({ type: 'play', n: '$sel' })}>${sel} 내기</button>`;
  h += historyTable(['판', '먼저', '내 패', '상대 패', '결과'], v.history.slice().reverse().map(r => ({
    cells: [r.round, r.iLed ? '나' : '상대', tileOf(r.mine, { small: true }), r.opp != null ? tileOf(r.opp, { small: true }) : tile(null, r.oppColor, { small: true }), resultWord(r.winner, c.me)],
  })));
  return h;
}

function bid99(v, c) {
  const bid = Math.min(Math.max(0, c.local.bid ?? 0), v.myLeft);
  const lamps = n => '●'.repeat(n) + '○'.repeat(5 - n);
  let h = scoreline(c.meName, c.oppName, v.pts[c.me], v.pts[1 - c.me], '판') + meta(`${v.round} / ${v.rounds}판`);
  h += `<div class="chips"><span>내 남은 점수 <b>${v.myLeft}</b></span><span>상대 남은 점수 <b class="lamps">${v.oppLeft != null ? v.oppLeft : lamps(v.oppLamps)}</b></span></div>`;
  if (v.pending) h += `<div class="center">상대가 <b>${v.pending === 'black' ? '두 자리(10점 이상)' : '한 자리(0~9점)'}</b>를 걸었어요 ${tile(null, v.pending)}</div>`;
  else if (v.myPending != null) h += `<div class="center">내가 <b>${v.myPending}점</b>을 걸었어요</div>`;
  if (!v.over) h += turnNote(v.myTurn, v.leading ? '먼저 걸 점수를 정하세요.' : '받아 걸 점수를 정하세요.');
  if (v.myTurn) {
    const step = d => localAttr({ bid: Math.min(v.myLeft, Math.max(0, bid + d)) });
    h += `<div class="stepper"><button ${step(-10)}>−10</button><button ${step(-1)}>−1</button><b class="amount">${bid}</b><button ${step(1)}>+1</button><button ${step(10)}>+10</button><button ${localAttr({ bid: v.myLeft })}>전부</button></div>`;
    h += `<button class="primary big" ${sendAttr({ type: 'bid', n: bid })}>${bid}점 걸기</button>`;
  }
  h += historyTable(['판', '먼저', '내가 건 점수', '상대', '결과'], v.history.slice().reverse().map(r => ({
    cells: [r.round, r.iLed ? '나' : '상대', r.mine, r.opp != null ? r.opp : (r.oppDigits === 'black' ? '두 자리' : '한 자리'), resultWord(r.winner, c.me)],
  })));
  return h;
}

function tilebet(v, c) {
  const b = v.bet, sel = v.myTiles.includes(c.local.sel) ? c.local.sel : null;
  let h = scoreline(c.meName, c.oppName, b.chips[c.me], b.chips[1 - c.me], '칩') + meta(`${v.hand} / ${v.hands}판`);
  h += lastBanner(v.last, v.last && `내 패 ${tileOf(v.last.mine, { small: true })} · 상대 패 ${v.last.opp != null ? tileOf(v.last.opp, { small: true }) : '비공개'}`);
  if (v.over) return h;
  if (v.stage === 'pick') {
    if (v.myPick == null) {
      h += turnNote(true, '이번 판에 낼 숫자패를 몰래 고르세요.');
      h += `<div class="hand">${v.myTiles.map(n => tileOf(n, { sel: sel === n, attrs: localAttr({ sel: n }) })).join('')}</div>`;
      if (sel != null) h += `<button class="primary big" ${sendLocal({ type: 'pick', n: '$sel' })}>${sel}(으)로 정하기</button>`;
    } else h += `<div class="center">내 패 ${tileOf(v.myPick)} · ${v.oppPicked ? '' : '상대가 고르는 중…'}</div>`;
    return h;
  }
  h += `<div class="center">내 패 ${tileOf(v.myPick)} <span class="vs">vs</span> 상대 패 ${tile(null, v.oppColor)} <span>${COLOR_KO[v.oppColor]}</span></div>`;
  h += betPanel(b, c);
  h += `<div class="opp-row small">남은 내 패: ${v.myTiles.map(n => tileOf(n, { small: true })).join('')}</div>`;
  return h;
}

const pokerHead = (v, c) => scoreline(c.meName, c.oppName, v.bet.chips[c.me], v.bet.chips[1 - c.me], '칩') + meta(`${v.hand} / ${v.hands}판`);

function indian(v, c) {
  let h = pokerHead(v, c);
  h += lastBanner(v.last, v.last && `내 카드 <b>${v.last.open.mine}</b> · 상대 카드 <b>${v.last.open.opp}</b>`);
  if (v.over) return h;
  h += `<div class="cards">${card(v.oppCard, { label: '상대 카드', big: true })}${card(null, { label: '내 카드 (안 보임)', big: true })}</div>`;
  return h + betPanel(v.bet, c);
}

function holdem(v, c) {
  let h = pokerHead(v, c);
  h += lastBanner(v.last, v.last && `공용 ${v.last.open.board.join(' · ')} — 내 카드 <b>${v.last.open.mine}</b>(${esc(v.last.open.myRank)}) · 상대 카드 <b>${v.last.open.opp}</b>(${esc(v.last.open.oppRank)})`);
  if (v.over) return h;
  h += `<div class="clabel center-label">공용 카드</div><div class="cards board-row">${v.board.map(n => card(n, { tone: 'board' })).join('')}</div>`;
  h += `<div class="cards">${card(v.oppCard, { label: '상대 카드', big: true })}${card(null, { label: '내 카드 (안 보임)', big: true })}</div>`;
  h += `<p class="hint">상대 족보: <b>${esc(v.oppRank)}</b></p>`;
  return h + betPanel(v.bet, c);
}

function twoface(v, c) {
  let h = pokerHead(v, c);
  const side = x => `앞 <b>${x.front}</b> / 뒤 <b>${x.back}</b>`;
  h += lastBanner(v.last, v.last && `내 카드 ${side(v.last.open.mine)} · 상대 카드 ${side(v.last.open.opp)}`);
  if (v.over) return h;
  h += `<div class="cards">${card(v.myFront, { label: '내 카드 앞면', big: true })}${card(v.oppBack, { label: '상대 카드 뒷면', big: true, tone: 'backside' })}</div>`;
  h += `<p class="hint">앞면끼리 겨뤄요. 내 뒷면은 상대만, 상대 앞면은 상대만 봐요.</p>`;
  return h + betPanel(v.bet, c);
}

function bigsmall(v, c) {
  let h = scoreline(c.meName, c.oppName, v.pts[c.me], v.pts[1 - c.me], '점') + meta(`${v.round} / ${v.rounds}판`);
  const l = v.last;
  if (l) {
    const said = l.claim ? '크다' : '작다';
    const body = `기준 <b>${l.open}</b> · 비밀 <b>${l.hidden}</b> · "${said}"${l.lied ? '(거짓말)' : '(참말)'} → ${l.believe ? '믿음' : '의심'} · ${l.stake}점`;
    h += `<div class="last ${l.iWon ? 'good' : 'bad'}"><b>${l.round}판: ${l.iWon ? '내가 이김' : '상대가 이김'}</b><div class="last-body">${body}</div></div>`;
  }
  if (v.over) return h;
  h += `<div class="cards">${card(v.open, { label: '기준 카드', big: true, tone: 'board' })}${card(v.hidden, { label: v.iHide ? '비밀 카드 (나만 봄)' : '비밀 카드', big: true })}</div>`;
  h += meta(v.iHide ? '이번 판은 내가 숨기는 사람' : '이번 판은 내가 맞히는 사람');
  if (v.stage === 'claim') {
    if (v.myTurn) h += turnNote(true, '상대에게 뭐라고 말할까요? (거짓말해도 돼요)') + `<div class="actions"><button class="primary" ${sendAttr({ type: 'claim', big: true })}>기준보다 크다</button><button class="primary" ${sendAttr({ type: 'claim', big: false })}>기준보다 작다</button></div>`;
    else h += turnNote(false, '', '상대가 비밀 카드를 보고 있어요…');
  } else {
    const said = `"기준보다 ${v.claim ? '크다' : '작다'}"`;
    if (!v.myTurn) h += `<p class="turn">내가 ${said}고 했어요. 상대가 고르는 중…</p>`;
    else {
      const b = c.local.believe;
      h += `<p class="turn mine">상대가 ${said}고 했어요.</p><div class="actions"><button class="${b === true ? 'on' : ''}" ${localAttr({ believe: true })}>믿는다</button><button class="${b === false ? 'on' : ''}" ${localAttr({ believe: false })}>의심한다</button></div>`;
      if (typeof b === 'boolean') h += `<p class="hint">몇 점 걸까요?</p><div class="actions">${Array.from({ length: v.stakeMax }, (_, i) => `<button class="primary" ${sendLocal({ type: 'guess', believe: '$believe', stake: i + 1 })}>${i + 1}점</button>`).join('')}</div>`;
    }
  }
  return h;
}

function cups(v, c) {
  const sel = v.myCubes.includes(c.local.sel) ? c.local.sel : null;
  let h = `<div class="chips"><span>남은 큐브 넣기: 나 <b>${v.left}</b></span><span>상대 <b>${v.oppLeft}</b></span></div>`;
  if (v.lastCup != null && !v.over) h += meta(`상대가 ${v.lastCup + 1}번 컵에 넣었어요.`);
  if (!v.over) h += turnNote(v.myTurn, sel == null ? '넣을 큐브를 먼저 고르세요.' : `${sel}을(를) 넣을 컵을 누르세요.`);
  h += `<div class="cups">${v.cups.map((cup, i) => {
    const can = v.myTurn && sel != null && cup.mine.length < v.perCup;
    const oppCubes = cup.opp ? cup.opp.map(n => `<span class="cube opp">${n}</span>`).join('') : '<span class="cube opp back"></span>'.repeat(cup.oppCount);
    const tone = cup.winner == null ? '' : cup.winner === c.me ? 'won' : cup.winner === -1 ? 'tie' : 'lost';
    return `<div class="cup ${tone}${can ? ' can' : ''}${v.lastCup === i && !v.over ? ' recent' : ''}" ${can ? sendLocal({ type: 'place', n: '$sel', cup: i }) : ''}>
      <div class="cubes">${oppCubes}</div><div class="cup-body">${i + 1}번 컵${cup.oppSum != null ? `<small>${cup.oppSum} : ${cup.mySum}</small>` : ''}</div><div class="cubes">${cup.mine.map(n => `<span class="cube mine">${n}</span>`).join('')}</div></div>`;
  }).join('')}</div>`;
  if (!v.over) h += `<div class="hand">${v.myCubes.map(n => `<span class="cube mine pick${sel === n ? ' sel' : ''}" ${v.myTurn ? localAttr({ sel: n }) : ''}>${n}</span>`).join('')}</div>`;
  return h;
}

export const RENDER = { tiles, bid99, tilebet, indian, holdem, twoface, bigsmall, cups, morris, tiger, janggi12, walls, blindomok, bidomok, rail, link, samenum, hexagon, liar, truth, signal, maze, pyramid, gyulhap, pairs, sunmoon, quattro, laser, cardjang, yut, baseball, subs, dots, four, reversi, mancala, checkers, liardice, janggi, ttt9, omok, baduk };
