// 입찰 오목 화면: 9×9 바둑판(내 돌 검정·상대 돌 흰색). 제안 → 입찰 → 놓기 순서로 아래 조작이 바뀐다.
// 제안: 한쪽 끝 칸을 누르면(local.a) 그 칸에서 만들 수 있는 세 칸 줄의 반대쪽 끝이 노란 고리로 뜨고, 그 칸을 누르면 바로 제안된다.
import { esc, sendAttr, turnNote, historyTable } from '../kit.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const meta = text => `<p class="meta">${esc(text)}</p>`;
const STARS = ['2,2', '2,6', '6,2', '6,6', '4,4'];   // 화점
const keyOf = p => `${p[0]},${p[1]}`;
const keySet = list => new Set((list || []).map(keyOf));
const isPair = p => Array.isArray(p) && p.length === 2 && Number.isInteger(p[0]) && Number.isInteger(p[1]);

/** 가장 최근 라운드 입찰 결과 띠 */
function lastBanner(l, current) {
  if (!l) return '';
  const who = l.first === 'me' ? '내가' : '상대가';
  const body = l.tie
    ? `같은 금액이라 아무도 안 내고, 제안자가 아닌 ${who} 먼저 놓${current ? '아요' : '았어요'}.`
    : `${who} ${l.first === 'me' ? l.mine : l.opp}점을 내고 먼저 놓${current ? '아요' : '았어요'}.`;
  const tone = l.tie ? '' : l.first === 'me' ? 'good' : 'bad';
  return `<div class="last ${tone}"><b>${l.round}라운드 입찰: 나 ${l.mine} · 상대 ${l.opp}</b><div class="last-body">${esc(body)}</div></div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  const N = v.board.length;
  const last = v.history.length ? v.history[v.history.length - 1] : null;
  const showCells = v.stage === 'bid' || v.stage === 'place';
  const prop = keySet(showCells ? v.cells : null), recent = keySet(v.recent), line = keySet(v.line);

  // 제안 단계: 끝 칸 → (반대쪽 끝 → 세 칸 줄) 표
  const proposing = v.stage === 'propose' && v.myTurn && Array.isArray(v.triples);
  const ends = new Map();
  if (proposing) for (const t of v.triples) {
    for (const [a, b] of [[t[0], t[2]], [t[2], t[0]]]) {
      if (!ends.has(keyOf(a))) ends.set(keyOf(a), []);
      ends.get(keyOf(a)).push({ other: b, triple: t });
    }
  }
  const A = proposing && isPair(L.a) && L.ar === v.round && ends.has(keyOf(L.a)) ? L.a : null;   // 지난 라운드 선택·막힌 칸은 무시
  const partners = new Map(A ? ends.get(keyOf(A)).map(x => [keyOf(x.other), x.triple]) : []);
  const mids = new Set([...partners.values()].map(t => keyOf(t[1])));

  let h = `<div class="chips"><span>내 점수 <b>${v.myLeft}</b></span><span>${v.round}라운드 · 제안 ${v.iPropose ? '나' : '상대'}</span><span>상대 점수 <b>${v.oppLeft}</b></span></div>`;
  h += lastBanner(last, v.stage === 'place');

  if (v.stage === 'propose') h += turnNote(v.myTurn, A ? '반대쪽 끝 칸(노란 고리)을 누르면 바로 제안돼요.' : '세 칸 줄의 한쪽 끝 칸을 누르세요.', '상대가 세 칸을 고르는 중…');
  else if (v.stage === 'bid') {
    h += turnNote(v.myTurn, '몇 점 걸까요? 상대는 금액을 못 봐요.', `${v.myBid}점 걸었어요. 상대를 기다리는 중…`);
    h += meta(v.oppBidDone ? '상대는 걸었어요.' : '상대는 아직 고르는 중이에요.');
  } else if (v.stage === 'place') {
    h += turnNote(v.myTurn, v.placeStep === 0 ? '강조된 세 칸 중 하나에 먼저 놓으세요.' : '남은 두 칸 중 하나에 공짜로 놓으세요.', v.placeStep === 0 ? '상대가 먼저 놓는 중…' : '상대가 남은 칸에 놓는 중…');
  }

  let cells = '';
  for (let r = 0; r < N; r++) for (let col = 0; col < N; col++) {
    const k = `${r},${col}`, val = v.board[r][col];
    const cls = ['bidomok-cell'];
    if (r === 0) cls.push('bidomok-t'); if (r === N - 1) cls.push('bidomok-b');
    if (col === 0) cls.push('bidomok-l'); if (col === N - 1) cls.push('bidomok-r');
    if (prop.has(k)) cls.push('bidomok-prop');
    if (val && recent.has(k)) cls.push('bidomok-recent');
    if (line.has(k)) cls.push('bidomok-win');
    let attrs = '', inner = STARS.includes(k) ? '<i class="bidomok-star"></i>' : '';
    if (val) inner += `<span class="bidomok-stone bidomok-${val === 1 ? 'mine' : 'opp'}"></span>`;
    else if (proposing) {
      if (A && k === keyOf(A)) { cls.push('bidomok-sel'); attrs = localAttr({ a: null }); }
      else if (partners.has(k)) { cls.push('bidomok-cand'); attrs = sendAttr({ type: 'propose', cells: partners.get(k) }); }
      else if (ends.has(k)) { cls.push('bidomok-can'); attrs = localAttr({ a: [r, col], ar: v.round }); }
      if (mids.has(k)) cls.push('bidomok-mid');
    } else if (v.stage === 'place' && v.myTurn && prop.has(k)) {
      cls.push('bidomok-cand'); attrs = sendAttr({ type: 'pick', to: [r, col] });
    }
    const dot = cls.includes('bidomok-can') || cls.includes('bidomok-cand') ? '<i class="bidomok-dot"></i>' : '';
    cells += `<div class="${cls.join(' ')}" ${attrs}>${inner}${dot}</div>`;
  }
  const active = v.myTurn && (proposing || v.stage === 'place');
  h += `<div class="bidomok-board${active ? ' bidomok-myturn' : ''}">${cells}</div>`;
  h += `<p class="hint"><span class="bidomok-key bidomok-mine"></span> 내 돌 · <span class="bidomok-key bidomok-opp"></span> 상대 돌${v.over && v.line ? ' · 노란 테두리가 이긴 줄' : ''}</p>`;

  if (A) h += `<div class="actions bidomok-actions"><button ${localAttr({ a: null })}>다시 고르기</button></div>`;
  if (v.stage === 'bid' && v.myTurn) {
    const bid = Math.min(Math.max(0, Number.isInteger(L.bid) ? L.bid : 0), v.myLeft);
    const step = d => localAttr({ bid: Math.min(v.myLeft, Math.max(0, bid + d)) });
    h += `<div class="stepper"><button ${step(-10)}>−10</button><button ${step(-1)}>−1</button><b class="amount">${bid}</b><button ${step(1)}>+1</button><button ${step(10)}>+10</button></div>`;
    h += `<button class="primary big" ${sendAttr({ type: 'bid', n: bid })}>${bid}점 걸기</button>`;
  }

  h += historyTable(['라운드', '제안', '나', '상대', '먼저'], v.history.slice(-10).reverse().map(x => ({
    cells: [x.round, x.iProposed ? '나' : '상대', x.mine, x.opp, `${x.first === 'me' ? '나' : '상대'}${x.tie ? ' (같음)' : ''}`],
  })));
  return h;
}
