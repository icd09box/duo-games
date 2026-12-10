// 거짓말 주사위 화면: 판 = 상대 주사위 줄(뒷면) · 지금 부름 · 내 주사위 줄.
// 판 밖에 부름 만들기(눈 1~6 → 개수 −/+ → 부르기), "거짓말!" 버튼, 지난 판 공개, 기록.
// 고르는 중인 눈·개수는 화면 상태(c.local의 ldF·ldN)에 두고, 판·부름 수가 바뀌면(ldK) 버린다.
import { esc, sendAttr, turnNote, scoreline } from '../kit.js';
import { bidText, countFace } from '../../games/liardice.js';

const localAttr = o => `data-local='${esc(JSON.stringify(o))}'`;
const PIPS = { 1: ['mm'], 2: ['tr', 'bl'], 3: ['tr', 'mm', 'bl'], 4: ['tl', 'tr', 'bl', 'br'], 5: ['tl', 'tr', 'mm', 'bl', 'br'], 6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br'] };

/** 주사위 하나: f가 null이면 뒷면. hit = 지금 부름으로 세는 주사위 */
function die(f, { hit = false, small = false } = {}) {
  const sm = small ? ' liardice-sm' : '';
  if (!PIPS[f]) return `<span class="liardice-die liardice-back${sm}">?</span>`;
  return `<span class="liardice-die liardice-f${f}${hit ? ' liardice-hit' : ''}${sm}" role="img" aria-label="${f}">${PIPS[f].map(p => `<i class="liardice-pip liardice-${p}"></i>`).join('')}</span>`;
}
const hitOf = face => d => face != null && (d === face || (face !== 1 && d === 1));
const diceRow = (list, face) => list.map(d => die(d, { hit: hitOf(face)(d) })).join('');
/** 부름 한 줄: 작은 주사위 + "5가 3개" */
const bidHtml = (b, small = true) => `<span class="liardice-bid">${die(b.face, { small })}<b>${esc(bidText(b))}</b></span>`;

function board(v, c, face) {
  const last = v.rounds[v.rounds.length - 1];
  let h = `<div class="liardice-board${!v.over && v.myTurn ? ' liardice-myturn' : ''}">`;
  // 상대 줄: 끝나기 전엔 뒷면만
  const oppList = v.oppDice || Array(v.oppCount).fill(null);
  h += `<div class="liardice-row liardice-opp"><span class="liardice-who">${esc(c.oppName)} <small>${v.oppCount}개</small></span>`
    + `<div class="liardice-dice">${oppList.length ? diceRow(oppList, v.over && last ? last.bid.face : null) : '<span class="liardice-none">주사위 없음</span>'}</div></div>`;
  // 가운데: 지금 부름과 이번 판 부름 순서
  h += '<div class="liardice-center">';
  if (v.over && last) {
    h += `<p class="liardice-call">${bidHtml(last.bid, false)}<span>→ 실제 <b>${last.actual}개</b></span></p>`;
  } else if (v.bid) {
    h += `<p class="liardice-call"><small>${v.bid.mine ? '내 부름' : '상대 부름'}</small>${bidHtml(v.bid, false)}<small>이상</small></p>`;
  } else {
    h += `<p class="liardice-call liardice-empty">${v.round}판 · 아직 부른 게 없어요</p>`;
  }
  if (!v.over && v.bids.length > 1) {
    h += `<p class="liardice-trail">${v.bids.map(b => `<span class="${b.mine ? 'liardice-mine' : ''}">${b.mine ? '나' : '상대'} ${bidHtml(b)}</span>`).join('<i>›</i>')}</p>`;
  }
  h += '</div>';
  // 내 줄: 지금 부름(내 차례면 고르는 중인 눈)으로 세는 주사위를 강조
  h += `<div class="liardice-row liardice-me"><div class="liardice-dice">${v.myDice.length ? diceRow(v.myDice, face) : '<span class="liardice-none">주사위 없음</span>'}</div>`
    + `<span class="liardice-who">${esc(c.meName)} <small>(나) ${v.myCount}개</small></span></div>`;
  return h + '</div>';
}

/** 부름 만들기: 눈 버튼 6개 → 개수 −/+ → 부르기, 그리고 "거짓말!" */
function controls(v, pick) {
  let h = '<div class="liardice-ctl">';
  if (pick) {
    const { face, n, lo, key } = pick;
    const faceBtn = f => {
      const m = v.minFor[f - 1];
      if (m == null) return `<button class="liardice-face" disabled>${die(f, { small: true })}</button>`;
      const nn = (f === 1) !== (face === 1) ? m : Math.max(n, m);   // 1 ↔ 다른 눈으로 넘어가면 최소 개수부터
      return `<button class="liardice-face${f === face ? ' on' : ''}" ${localAttr({ ldK: key, ldF: f, ldN: nn })}>${die(f, { small: true })}</button>`;
    };
    h += `<div class="liardice-faces">${[1, 2, 3, 4, 5, 6].map(faceBtn).join('')}</div>`;
    h += `<div class="stepper"><button ${localAttr({ ldK: key, ldF: face, ldN: n - 1 })}${n - 1 < lo ? ' disabled' : ''}>−</button>`
      + `<b class="amount">${n}개</b><button ${localAttr({ ldK: key, ldF: face, ldN: n + 1 })}${n + 1 > v.total ? ' disabled' : ''}>+</button></div>`;
    const mineCount = countFace(v.myDice, face);
    h += `<p class="hint">${face} 눈은 ${lo}~${v.total}개를 부를 수 있어요 · 내 주사위 중 들어가는 것 ${mineCount}개${face === 1 ? '' : '(1 포함)'}</p>`;
  }
  h += '<div class="actions liardice-acts">';
  if (pick) h += `<button class="primary" ${sendAttr({ type: 'bid', n: pick.n, face: pick.face })}>부르기: ${esc(bidText(pick))} 이상</button>`;
  if (v.canLiar) h += `<button class="danger liardice-liar" ${sendAttr({ type: 'liar' })}>거짓말!</button>`;
  return h + '</div></div>';
}

function lastBox(r) {
  if (!r) return '';
  const head = `${r.round}판: ${r.callerMine ? '내가' : '상대가'} "거짓말!" → ${r.bidMine ? '내' : '상대'} 부름 ${bidText(r.bid)} 중 실제 ${r.actual}개`;
  const tail = `${r.loserMine ? '내' : '상대'} 주사위가 1개 줄었어요.`;
  const hit = hitOf(r.bid.face);
  const row = list => list.map(d => die(d, { small: true, hit: hit(d) })).join('');
  return `<div class="last liardice-last ${r.loserMine ? 'bad' : 'good'}"><b>${esc(head)}</b><div class="last-body">${esc(tail)}`
    + `<div class="liardice-reveal"><span>나</span>${row(r.myDice)}</div><div class="liardice-reveal"><span>상대</span>${row(r.oppDice)}</div></div></div>`;
}

export default function render(v, c) {
  const L = (c && c.local) || {};
  // 내 차례면 고르는 중인 부름(지금 상태와 맞을 때만 local 값을 씀)
  let pick = null;
  if (v.myTurn && v.minBid) {
    const key = `${v.round}.${v.bids.length}`;
    const own = L.ldK === key;
    let face = own && Number.isInteger(L.ldF) && v.minFor[L.ldF - 1] != null ? L.ldF : v.minBid.face;
    const lo = v.minFor[face - 1];
    const n = own && face === L.ldF && Number.isInteger(L.ldN) ? Math.min(v.total, Math.max(lo, L.ldN)) : lo;
    pick = { face, n, lo, key };
  }

  let h = scoreline(c.meName, c.oppName, v.myCount, v.oppCount, '주사위');
  if (v.over) h += `<p class="meta">${v.winner === 'me' ? '상대 주사위를 다 없앴어요.' : '내 주사위가 다 없어졌어요.'}</p>`;
  else {
    let note = v.bid ? '내 차례예요. 더 높게 부르거나 "거짓말!"을 외쳐요.' : '내 차례예요. 이번 판 첫 부름을 해 주세요.';
    if (!v.minBid) note = '더 높게 부를 수 없어요. "거짓말!"을 외쳐요.';
    h += turnNote(v.myTurn, note, v.bid && v.bid.mine ? '상대가 믿을지 고민 중…' : '상대가 생각 중…');
    h += `<p class="meta">${v.round}판 · 판 위 주사위 ${v.total}개 · ${v.iStarted ? '내가' : '상대가'} 먼저 불렀어요</p>`;
  }
  const lastRound = v.rounds[v.rounds.length - 1];
  h += board(v, c, pick ? pick.face : v.bid ? v.bid.face : v.over && lastRound ? lastRound.bid.face : null);
  if (v.myTurn) h += controls(v, pick);
  h += lastBox(lastRound);

  const rows = v.rounds.slice().reverse().map(r => `<tr class="${r.loserMine ? 'liardice-lost' : ''}"><td>${r.round}</td><td>${r.bidMine ? '나' : '상대'} ${esc(bidText(r.bid))}</td>`
    + `<td>${r.actual}개</td><td>${r.callerMine ? '나' : '상대'}</td><td>${r.loserMine ? '나' : '상대'} −1</td></tr>`).join('');
  if (rows) h += `<details class="history" open><summary>지난 판</summary><table><tr><th>판</th><th>마지막 부름</th><th>실제</th><th>외친 사람</th><th>잃음</th></tr>${rows}</table></details>`;
  h += '<details class="liardice-help"><summary>부름 순서 한눈에</summary><p class="hint">개수가 많을수록, 같으면 눈이 클수록 높은 부름이에요. 1은 어떤 눈으로도 세요. 1로 갈 땐 개수 절반(올림)까지, 1에서 다른 눈으로 갈 땐 두 배 + 1개 이상.</p></details>';
  return h;
}
