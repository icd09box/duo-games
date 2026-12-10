// 화면 흐름: 처음(방 만들기·참가) → 대기방(게임 고르기) → 게임 → 결과(한 판 더·다른 게임)
import { GROUPS, GAMES } from '../games/index.js';
import { RENDER } from './games.js';
import { esc } from './kit.js';
import { HostSession, ClientSession, loadHostSave, clearHostSave, makeCode } from '../net.js';
import { goTo, takeHandoff } from '../handoff.js';
import { ORIGINS, originShort, originLong, originTitle } from '../games/origins.js';
import { splitColumns, WIDE_QUERY } from './layout.js';
import { NAME_MAX } from '../room.js';

const $ = id => document.getElementById(id);
let session = null, mode = null, room = null, local = {}, localKey = '';

// ---------- 공용 ----------
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id); window.scrollTo(0, 0); }
let toastTimer = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2600); }
function modal(title, html) { $('modalTitle').textContent = title; $('modalBody').innerHTML = html; $('modal').classList.remove('hidden'); }
$('modalClose').addEventListener('click', () => $('modal').classList.add('hidden'));
$('modal').addEventListener('click', e => { if (e.target === $('modal')) $('modal').classList.add('hidden'); });
const rulesHtml = g => `<ol class="rules">${g.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ol>${ORIGINS[g.id] ? `<p class="origin">${esc(originLong(g.id))}</p>` : ''}`;
function setNet(state) { $('net').textContent = state === 'ok' ? '● 연결됨' : state === 'reconnecting' ? '● 다시 연결 중' : state === 'connecting' ? '● 연결 중' : ''; $('net').className = 'net ' + (state || ''); }
const send = a => session && session.dispatch(a);

// ---------- 처음 화면 ----------
const savedName = localStorage.getItem('duo-name') || '';
$('name').value = savedName;
const params = new URLSearchParams(location.search);
if (params.get('room')) $('code').value = params.get('room').toUpperCase();
$('homeGames').innerHTML = GROUPS.map(gr => `<h3 class="group-title">${esc(gr.title)}</h3>` + gr.games.map(g => `<button class="game-chip" data-rules="${g.id}" title="${esc(g.tagline + ' — 출처: ' + originTitle(g.id))}"><span class="gi">${g.icon}</span><span><b>${esc(g.title)}</b><small>${esc(g.tagline)}</small><i class="origin">${esc(originShort(g.id))}</i></span></button>`).join('')).join('');
document.addEventListener('click', e => { const b = e.target.closest('[data-rules]'); if (b) { const g = GAMES[b.dataset.rules]; modal(`${g.icon} ${g.title}`, rulesHtml(g)); } });

function myName() {
  const n = $('name').value.trim().slice(0, NAME_MAX);
  if (n) localStorage.setItem('duo-name', n);
  return n;
}
const handlers = {
  onRoom: m => onRoom(m),
  onError: e => toast(e),
  onStatus: setNet,
};
function startHost(restore = null, code = null) {
  const name = restore ? restore.name : myName() || '방장';
  mode = 'host'; local = {};
  session = new HostSession({ name, code, restore, ...handlers, onGotoAsk: app => goSite(app), onReady: c => { $('roomCode').textContent = c; drawInvite(c); } });
  $('roomCode').textContent = session.code;
}
$('hostBtn').addEventListener('click', () => startHost());
function join(opts = {}) {
  const code = $('code').value.trim().toUpperCase(), name = myName() || '손님';
  if (code.length < 4) return toast('방 코드를 넣어 주세요.');
  mode = 'client'; local = {};
  const key = 'duo-join-' + code;
  session = new ClientSession({
    code, name, token: sessionStorage.getItem(key) || undefined, tries: opts.tries || 2, ...handlers,
    onGoto: msg => goTo(msg.app, 'join', msg.code, name),
    onJoined: j => sessionStorage.setItem(key, j.token),
    onClosed: msg => { leave(false); toast(msg); },
    onVersion: () => toast('상대와 앱 버전이 달라요. 둘 다 새로고침해 주세요.'),
  });
  $('roomCode').textContent = code;
  show('lobby'); $('players').innerHTML = '<p class="muted">방에 들어가는 중…</p>';
}
$('joinBtn').addEventListener('click', () => join());
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });

const save = loadHostSave();
if (save) { $('resumeBox').classList.remove('hidden'); $('resumeInfo').textContent = `방 ${save.code}${save.room.gameId ? ` · ${GAMES[save.room.gameId].title}` : ''}`; }
$('resumeBtn').addEventListener('click', () => { const s = loadHostSave(); $('resumeBox').classList.add('hidden'); if (s) startHost(s); });
$('resumeDrop').addEventListener('click', () => { clearHostSave(); $('resumeBox').classList.add('hidden'); });

// ---------- 루미큐브로 같이 넘어가기 ----------
// 방장이 새 방 코드를 정해 상대에게 알리고 둘 다 루미큐브로 간다(상대가 누르면 방장에게 부탁).
let leaving = false;
function goSite(app) {
  if (!session || leaving || app !== 'rummikub') return;
  if (mode === 'client') { session.askGoto(app); toast('방장 쪽에서 같이 넘어가요…'); return; }
  leaving = true;
  const code = makeCode(), name = (room && room.players[room.seat]?.name) || myName() || '방장';
  session.handoff(app, code);
  setTimeout(() => goTo(app, 'host', code, name), 300);   // 상대에게 알림이 먼저 가도록 잠깐 기다린다
}

function leave(destroy = true) {
  clearAuto();
  if (destroy && session) session.destroy();
  session = null; room = null; mode = null; setNet('');
  show('home');
}
$('leaveBtn').addEventListener('click', () => leave());
$('exitBtn').addEventListener('click', () => { if (room && room.phase === 'playing' && !confirmLeave()) return; leave(); });
function confirmLeave() { return window.confirm('게임 중이에요. 나가면 상대가 기다려야 해요. 나갈까요?'); }

// ---------- 초대(링크·QR) ----------
const inviteUrl = code => `${location.origin}${location.pathname}?room=${code}`;
function drawInvite(code) {
  const box = $('qr'); box.innerHTML = '';
  if (typeof QRCode !== 'undefined') new QRCode(box, { text: inviteUrl(code), width: 128, height: 128 });
}
$('copyBtn').addEventListener('click', async () => { try { await navigator.clipboard.writeText(inviteUrl($('roomCode').textContent)); toast('링크를 복사했어요.'); } catch { toast(inviteUrl($('roomCode').textContent)); } });
$('shareBtn').addEventListener('click', async () => {
  const url = inviteUrl($('roomCode').textContent);
  if (navigator.share) { try { await navigator.share({ title: '둘이 한 판', text: '같이 하자! 방 코드 ' + $('roomCode').textContent, url }); } catch {} }
  else { try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } catch { toast(url); } }
});

// ---------- 방 상태가 올 때마다 ----------
function onRoom(m) {
  const prev = room; room = m;
  const key = `${m.gameId}|${m.phase === 'lobby' ? 'lobby' : 'game'}|${m.score.join(':')}|${m.phase === 'over'}`;
  if (key !== localKey) { localKey = key; local = {}; clearAuto(); }
  if (m.phase === 'lobby') return renderLobby(m);
  renderGame(m, prev);
}
const names = m => ({ me: m.players[m.seat]?.name || '나', opp: m.players[1 - m.seat]?.name || '상대', oppOn: !!m.players[1 - m.seat]?.connected });

let pickedShown = null;
function renderLobby(m) {
  show('lobby');
  const n = names(m), hasOpp = m.players.length > 1;
  $('inviteBox').classList.toggle('hidden', mode !== 'host' || hasOpp);
  $('players').innerHTML = `<div class="p me">👤 ${esc(n.me)} <small>(나)</small></div><div class="p ${hasOpp ? '' : 'empty'}">${hasOpp ? `👤 ${esc(n.opp)}${n.oppOn ? '' : ' <small>끊김</small>'}` : '상대를 기다리는 중…'}</div>${m.score[0] + m.score[1] ? `<div class="p room-score">이 방 전적 ${m.score[m.seat]} : ${m.score[1 - m.seat]}</div>` : ''}`;
  $('gameGrid').innerHTML = GROUPS.map(gr => `<h3 class="group-title">${esc(gr.title)}</h3>` + gr.games.map(g => `<button class="game-card ${m.gameId === g.id ? 'picked' : ''}" data-pick="${g.id}" title="${esc(g.tagline + ' — 출처: ' + originTitle(g.id))}"><span class="gi">${g.icon}</span><b>${esc(g.title)}</b><small>${esc(g.tagline)}</small><i class="origin">${esc(originShort(g.id))}</i><em>${esc(g.kind)}</em></button>`).join('')).join('')
    + `<h3 class="group-title">다른 사이트</h3><button class="game-card ext" data-goto="rummikub"><span class="gi">🟥</span><b>루미큐브</b><small>누르면 둘이 같이 루미큐브 방으로 넘어가요</small><em>코드 입력 없이</em></button>`;
  const g = m.gameId && GAMES[m.gameId];
  $('pickedBox').classList.toggle('hidden', !g);
  if (g) {
    $('pickedTitle').textContent = `${g.icon} ${g.title}`;
    $('pickedRules').innerHTML = g.rules.map(r => `<li>${esc(r)}</li>`).join('');
    $('pickedOrigin').textContent = originLong(g.id);
    // 넓은 화면은 규칙을 펼쳐 두고, 폰은 접어서 시작 버튼이 바로 보이게(게임을 바꿀 때만 다시 정함)
    if (pickedShown !== g.id) { pickedShown = g.id; $('pickedMore').open = wide.matches; }
    $('startBtn').disabled = !hasOpp;
    $('startBtn').textContent = hasOpp ? '시작' : '상대가 들어오면 시작할 수 있어요';
  }
}
$('gameGrid').addEventListener('click', e => {
  const g = e.target.closest('[data-goto]'); if (g) return goSite(g.dataset.goto);
  const b = e.target.closest('[data-pick]'); if (b) send({ type: 'select', id: b.dataset.pick });
});
$('startBtn').addEventListener('click', () => send({ type: 'start' }));

function renderGame(m, prev) {
  show('play');
  const g = GAMES[m.gameId], n = names(m);
  $('gTitle').textContent = `${g.icon} ${g.title}`;
  $('gRoom').textContent = `이 방 ${m.score[m.seat]} : ${m.score[1 - m.seat]}${n.oppOn ? '' : ' · 상대 연결 끊김'}`;
  $('gameRoot').innerHTML = m.game ? RENDER[m.gameId](m.game, { me: m.seat, meName: n.me, oppName: n.opp, local }) : '';
  $('sideRoot').innerHTML = '';
  // 가로로 넓은 화면이면 판은 왼쪽, 상태·버튼·기록은 오른쪽(스크롤을 줄이려고)
  $('playBody').classList.toggle('wide', wide.matches);
  if (wide.matches) splitColumns(m.gameId, $('gameRoot'), $('sideRoot'));
  fitStage();
  armAuto();
  const over = m.phase === 'over';
  $('overBox').classList.toggle('hidden', !over);
  $('resignBtn').classList.toggle('hidden', over);
  if (over) {
    const r = m.result, w = r.winner;
    $('overText').textContent = w === m.seat ? '🎉 이겼어요!' : w === -1 ? '🤝 비겼어요' : '😵 졌어요';
    let line = r.resigned != null ? (r.resigned === m.seat ? '내가 기권했어요.' : '상대가 기권했어요.') : r.score ? `${n.me} ${r.score[m.seat]} : ${r.score[1 - m.seat]} ${n.opp} (${r.unit})` : '';
    if (r.tiebreak) line += ` — ${r.tiebreakWhy} ${r.tiebreak[m.seat]} : ${r.tiebreak[1 - m.seat]}`;
    if (r.reason) line += (line ? ' — ' : '') + r.reason;
    $('overScore').textContent = line;
  }
  // 내 차례가 새로 오면 진동
  if (prev && prev.phase === 'playing' && myTurnOf(m) && !myTurnOf(prev) && navigator.vibrate) navigator.vibrate(60);
}
const myTurnOf = m => !!(m.game && (m.game.myTurn || (m.game.bet && m.game.bet.myTurn) || (m.game.stage === 'pick' && m.game.myPick == null)));
$('rulesBtn').addEventListener('click', () => { const g = room && GAMES[room.gameId]; if (g) modal(`${g.icon} ${g.title}`, rulesHtml(g)); });
$('againBtn').addEventListener('click', () => send({ type: 'start' }));
$('otherBtn').addEventListener('click', () => send({ type: 'lobby' }));
$('resignBtn').addEventListener('click', () => { if (window.confirm('기권할까요? 이번 판은 상대가 이겨요.')) send({ type: 'resign' }); });

const wide = window.matchMedia(WIDE_QUERY);
wide.addEventListener('change', () => { if (room && room.phase !== 'lobby') renderGame(room, null); });
// 넓은 화면에서 판이 화면 높이보다 크면 화면 안에 들어오게 줄인다(폰 가로, 작은 노트북 창)
function fitStage() {
  const root = $('gameRoot');
  root.style.zoom = '';
  if (!wide.matches || $('play').classList.contains('hidden')) return;
  const top = root.getBoundingClientRect().top + window.scrollY;
  const avail = window.innerHeight - top - 12, h = root.scrollHeight;
  if (h > avail && avail > 100) root.style.zoom = String(Math.max(0.55, Math.floor((avail / h) * 100) / 100));
}
let fitTimer = null;
window.addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitStage, 120); });

// 게임 화면 버튼: data-send / data-local / data-send-local (판과 옆 칸 모두)
$('playBody').addEventListener('click', e => {
  const el = e.target.closest('[data-send],[data-local],[data-send-local]');
  if (!el || !room) return;
  if (el.dataset.local) { Object.assign(local, JSON.parse(el.dataset.local)); return renderGame(room, null); }
  if (el.dataset.send) return send(JSON.parse(el.dataset.send));
  const a = JSON.parse(el.dataset.sendLocal);
  for (const [k, v] of Object.entries(a)) {
    if (typeof v === 'string' && v.startsWith('$')) {
      const val = local[v.slice(1)];
      if (val === undefined || val === null) return toast('먼저 골라 주세요.');
      a[k] = val; delete local[v.slice(1)];
    }
  }
  send(a);
});
window.addEventListener('beforeunload', e => { if (room && room.phase === 'playing') { e.preventDefault(); e.returnValue = ''; } });

// 시간이 되면 자동으로 보내기(외우기 시간 등): <span class="countdown" data-auto-send='{"type":"ready"}' data-after-ms="20000" data-auto-key="memo-1"></span>
// 같은 키는 처음 보였을 때부터 한 번만 잰다. 시간이 됐을 때 그 요소가 화면에 없으면(단계가 이미 넘어감) 보내지 않는다. class="countdown"이면 남은 초를 적어 준다.
const autoTimers = new Map();
const autoKeyOf = el => localKey + '|' + (el.dataset.autoKey || el.dataset.autoSend);
const autoEls = () => [...$('playBody').querySelectorAll('[data-auto-send]')];
function armAuto() {
  for (const el of autoEls()) {
    const key = autoKeyOf(el);
    if (autoTimers.has(key)) continue;
    const ms = Math.min(Math.max(0, Number(el.dataset.afterMs) || 0), 10 * 60 * 1000);
    let a; try { a = JSON.parse(el.dataset.autoSend); } catch { continue; }
    const timer = setTimeout(() => { if (autoEls().some(e => autoKeyOf(e) === key)) send(a); }, ms);
    autoTimers.set(key, { at: Date.now() + ms, timer });
  }
  tickCountdowns();
}
function clearAuto() { for (const t of autoTimers.values()) clearTimeout(t.timer); autoTimers.clear(); }
function tickCountdowns() {
  for (const el of autoEls()) {
    const t = autoTimers.get(autoKeyOf(el));
    if (t && el.classList.contains('countdown')) el.textContent = String(Math.max(0, Math.ceil((t.at - Date.now()) / 1000)));
  }
}
setInterval(tickCountdowns, 250);

// 루미큐브에서 같이 넘어온 경우: 바로 방을 열거나 들어간다(모든 준비가 끝난 맨 끝에서)
const handoff = takeHandoff('duo');
if (handoff) {
  $('resumeBox').classList.add('hidden');
  $('name').value = handoff.name || '';
  if (handoff.role === 'host') startHost(null, handoff.code);
  else { $('code').value = handoff.code; join({ tries: 8 }); }
}

// 개발용 미리보기: ?preview=<게임 id>&steps=<무작위로 둘 수>&seed=<수> — 연결 없이 혼자 두 자리를 다 두고 화면만 본다
if (params.get('preview')) import('./preview.js').then(p => p.startPreview(params, { onRoom, setSession: s => { session = s; mode = 'host'; } }));
