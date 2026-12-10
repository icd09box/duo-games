// 화면 흐름: 처음(방 만들기·참가) → 대기방(게임 고르기) → 게임 → 결과(한 판 더·다른 게임)
import { GAME_LIST, GAMES } from '../games/index.js';
import { RENDER } from './games.js';
import { esc } from './kit.js';
import { HostSession, ClientSession, loadHostSave, clearHostSave, makeCode } from '../net.js';
import { goTo, takeHandoff } from '../handoff.js';
import { ORIGINS, originLong, originTitle, originSeason, SHOWS, showKey, showShort } from '../games/origins.js';
import { splitColumns, WIDE_QUERY } from './layout.js';
import { NAME_MAX } from '../room.js';
import { sfx, soundOn, setSound } from './sound.js';
// 컴퓨터 상대(js/bot.js + js/bots/ 43개 파일)는 처음 화면을 늦추지 않게 필요할 때 불러온다(쉬는 틈에 미리 받아 둠)
const LEVELS = { easy: '쉬움', normal: '보통' };
let botMod = null;
const loadBot = () => botMod || (botMod = import('../bot.js'));

const $ = id => document.getElementById(id);
let session = null, mode = null, room = null, local = {}, localKey = '';

// ---------- 공용 ----------
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id); document.body.dataset.screen = id; window.scrollTo(0, 0); chatShowBtn(); }
// 게임 아이콘: 그림(img/games/<id>.webp), 못 불러오면 원래 이모지
const gameIcon = (g, cls = 'gi') => `<img class="${cls}" src="img/games/${g.id}.webp" alt="" width="64" height="64" loading="lazy" data-emoji="${esc(g.icon)}">`;
document.addEventListener('error', e => { const t = e.target; if (t instanceof HTMLImageElement && t.dataset.emoji) { const s = document.createElement('span'); s.className = t.className + ' gi-emoji'; s.textContent = t.dataset.emoji; t.replaceWith(s); } }, true);
// 장르 태그(어느 방송 출신인지): 카드·고른 게임·게임 제목 옆에 같은 모양으로
const showTag = id => `<span class="tag show-${showKey(id)}">${esc(showShort(id))}</span>`;
const titleHtml = g => `${gameIcon(g, 'gi-title')}<span>${esc(g.title)}</span> ${showTag(g.id)}`;
const originLine = g => `<i class="origin">${showTag(g.id)} ${esc(originSeason(g.id))} · ${esc(g.kind)}</i>`;
// 장르 = 어느 방송 출신인지(더 지니어스 / 데블스 플랜 / 고전 놀이)로 묶어 보여 준다
const BY_SHOW = SHOWS.map(sh => ({ ...sh, games: GAME_LIST.filter(g => showKey(g.id) === sh.key) }));
const groupHead = sh => `<h3 class="group-title show-${sh.key}"><span class="show-badge">${esc(sh.title)}</span><small>${sh.games.length}개</small></h3>`;
const cardTitle = g => esc(g.tagline + ' — 출처: ' + originTitle(g.id));
// 목록 위 장르 태그: 누르면 그 방송 출신 게임만(다시 누르거나 '전체'면 다 보기). 고른 것은 기억해 둔다
let showPick = localStorage.getItem('duo-show') || 'all';
if (showPick !== 'all' && !SHOWS.some(s => s.key === showPick)) showPick = 'all';
function drawShowFilter() {
  const tags = [{ key: 'all', short: '전체', n: GAME_LIST.length }, ...BY_SHOW.map(s => ({ key: s.key, short: s.short === '고전' ? '고전 놀이' : s.short, n: s.games.length }))];
  for (const box of document.querySelectorAll('.show-filter')) {
    box.innerHTML = tags.map(t => `<button class="tag-btn show-${t.key}${showPick === t.key ? ' on' : ''}" data-show="${t.key}" aria-pressed="${showPick === t.key}">${esc(t.short)} <small>${t.n}</small></button>`).join('');
    const list = $(box.dataset.for); if (list) list.dataset.show = showPick;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('.show-filter [data-show]'); if (!b) return;
  showPick = b.dataset.show === showPick ? 'all' : b.dataset.show;
  localStorage.setItem('duo-show', showPick); drawShowFilter();
});
let toastTimer = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2600); }
function modal(title, html) { $('modalTitle').innerHTML = title; $('modalBody').innerHTML = html; $('modal').classList.remove('hidden'); }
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
$('homeGames').innerHTML = BY_SHOW.map(sh => groupHead(sh) + sh.games.map(g => `<button class="game-chip show-${sh.key}" data-rules="${g.id}" title="${cardTitle(g)}">${gameIcon(g)}<span><b>${esc(g.title)}</b><small>${esc(g.tagline)}</small>${originLine(g)}</span></button>`).join('')).join('');
drawShowFilter();
document.addEventListener('click', e => { const b = e.target.closest('[data-rules]'); if (b) { const g = GAMES[b.dataset.rules]; modal(titleHtml(g), rulesHtml(g)); } });

function myName() {
  const n = $('name').value.trim().slice(0, NAME_MAX);
  if (n) localStorage.setItem('duo-name', n);
  return n;
}
const handlers = {
  onRoom: m => onRoom(m),
  onChat: items => onChat(items),
  onError: e => toast(e),
  onStatus: setNet,
};
function startHost(restore = null, code = null) {
  const name = restore ? restore.name : myName() || '방장';
  mode = 'host'; local = {}; chatReset(true);
  session = new HostSession({ name, code, restore, ...handlers, onGotoAsk: app => goSite(app), onReady: c => { $('roomCode').textContent = c; drawInvite(c); } });
  $('roomCode').textContent = session.code;
}
$('hostBtn').addEventListener('click', () => startHost());
// 컴퓨터랑 하기: 연결 없이 이 브라우저 안에서 방을 열고 상대 자리에 컴퓨터(쉬움·보통)
const cpuLevel = () => (LEVELS[localStorage.getItem('duo-cpu')] ? localStorage.getItem('duo-cpu') : 'normal');
let cpuStarting = false;
async function startCpu() {
  if (cpuStarting) return;
  cpuStarting = true; $('cpuBtn').classList.add('loading');
  try {
    const { LocalSession } = await loadBot();
    const name = myName() || '나';
    mode = 'cpu'; local = {}; setNet('');
    session = new LocalSession({ name, level: cpuLevel(), onRoom: m => onRoom(m), onError: e => toast(e) });
  } catch { botMod = null; toast('컴퓨터를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); }
  finally { cpuStarting = false; $('cpuBtn').classList.remove('loading'); }
}
$('cpuBtn').addEventListener('click', startCpu);
(window.requestIdleCallback || (f => setTimeout(f, 2500)))(() => loadBot().catch(() => { botMod = null; }));
document.addEventListener('click', e => {
  const b = e.target.closest('[data-level]');
  if (!b || mode !== 'cpu' || !session) return;
  localStorage.setItem('duo-cpu', b.dataset.level); session.setLevel(b.dataset.level);
});
function join(opts = {}) {
  const code = $('code').value.trim().toUpperCase(), name = myName() || '손님';
  if (code.length < 4) return toast('방 코드를 넣어 주세요.');
  mode = 'client'; local = {}; chatReset(false);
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
  chatReset(true);
  show('home');
}
$('leaveBtn').addEventListener('click', () => leave());
// 위쪽 홈 버튼(로고·🏠): 방에 있으면 나가고 처음 화면으로. 게임 중이면 한 번 묻는다
function goHome() { if (!session) return show('home'); if (room && room.phase === 'playing' && !confirmLeave()) return; leave(); }
$('homeBtn').addEventListener('click', goHome);
$('homeBtn2').addEventListener('click', goHome);
$('exitBtn').addEventListener('click', () => { if (room && room.phase === 'playing' && !confirmLeave()) return; leave(); });
function confirmLeave() { return mode === 'cpu' || window.confirm('게임 중이에요. 나가면 상대가 기다려야 해요. 나갈까요?'); }   // 컴퓨터랑 할 땐 기다리는 사람이 없으니 바로

// ---------- 초대(링크·QR) ----------
const inviteUrl = code => `${location.origin}${location.pathname}?room=${code}`;
function drawInvite(code) {
  const box = $('qr'); box.innerHTML = '';
  if (typeof QRCode !== 'undefined') new QRCode(box, { text: inviteUrl(code), width: 128, height: 128 });
}
$('copyBtn').addEventListener('click', async () => { try { await navigator.clipboard.writeText(inviteUrl($('roomCode').textContent)); toast('링크를 복사했어요.'); } catch { toast(inviteUrl($('roomCode').textContent)); } });
$('shareBtn').addEventListener('click', async () => {
  const url = inviteUrl($('roomCode').textContent);
  if (navigator.share) { try { await navigator.share({ title: '1v1', text: '같이 하자! 방 코드 ' + $('roomCode').textContent, url }); } catch {} }
  else { try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } catch { toast(url); } }
});

// ---------- 방 상태가 올 때마다 ----------
function onRoom(m) {
  const prev = room; room = m;
  const key = `${m.gameId}|${m.phase === 'lobby' ? 'lobby' : 'game'}|${m.score.join(':')}|${m.phase === 'over'}`;
  if (key !== localKey) { localKey = key; local = {}; clearAuto(); }
  roomSound(prev, m);
  if (m.phase === 'lobby') return renderLobby(m);
  renderGame(m, prev);
}
function roomSound(prev, m) {
  if (!prev) return;
  if (m.players.length > prev.players.length) return sfx('join');
  if (m.phase === 'playing' && prev.phase !== 'playing') return sfx('start');
  if (m.phase === 'over' && prev.phase === 'playing') return sfx(m.result.winner === m.seat ? 'win' : m.result.winner === -1 ? 'draw' : 'lose');
  if (m.phase !== 'playing' || prev.phase !== 'playing' || m.gameId !== prev.gameId) return;
  if (myTurnOf(m) && !myTurnOf(prev)) sfx('turn');
  else if (JSON.stringify(m.game) !== JSON.stringify(prev.game)) sfx('move');   // 연결 상태만 바뀐 건 소리 없이
}
const drawSoundBtn = () => { $('soundBtn').textContent = soundOn() ? '🔊' : '🔇'; $('soundBtn').title = soundOn() ? '소리 끄기' : '소리 켜기'; };
drawSoundBtn();
$('soundBtn').addEventListener('click', () => { setSound(!soundOn()); drawSoundBtn(); });
const names = m => ({ me: m.players[m.seat]?.name || '나', opp: m.players[1 - m.seat]?.name || '상대', oppOn: !!m.players[1 - m.seat]?.connected });

let pickedShown = null;
function renderLobby(m) {
  show('lobby');
  const n = names(m), hasOpp = m.players.length > 1;
  $('inviteBox').classList.toggle('hidden', mode !== 'host' || hasOpp);
  const cpu = mode === 'cpu';
  $('roomLabel').textContent = cpu ? '컴퓨터랑 하기' : '방 코드';
  if (cpu) $('roomCode').textContent = '';
  $('toRummiBtn').classList.toggle('hidden', cpu);
  const lv = cpu ? (session ? session.level : cpuLevel()) : null;
  const oppHtml = cpu ? `🤖 컴퓨터 <span class="cpu-level">${Object.entries(LEVELS).map(([k, t]) => `<button data-level="${k}" class="${lv === k ? 'on' : ''}" aria-pressed="${lv === k}">${t}</button>`).join('')}</span>`
    : hasOpp ? `👤 ${esc(n.opp)}${n.oppOn ? '' : ' <small>끊김</small>'}` : '상대를 기다리는 중…';
  $('players').innerHTML = `<div class="p me">👤 ${esc(n.me)} <small>(나)</small></div><div class="p ${hasOpp ? '' : 'empty'}${cpu ? ' cpu' : ''}">${oppHtml}</div>${m.score[0] + m.score[1] ? `<div class="p room-score">${cpu ? '컴퓨터와 전적' : '이 방 전적'} ${m.score[m.seat]} : ${m.score[1 - m.seat]}</div>` : ''}`;
  $('gameGrid').innerHTML = BY_SHOW.map(sh => groupHead(sh) + sh.games.map(g => `<button class="game-card show-${sh.key} ${m.gameId === g.id ? 'picked' : ''}" data-pick="${g.id}" title="${cardTitle(g)}">${gameIcon(g)}<b>${esc(g.title)}</b><small>${esc(g.tagline)}</small>${originLine(g)}</button>`).join('')).join('');
  const g = m.gameId && GAMES[m.gameId];
  $('pickedBox').classList.toggle('hidden', !g);
  if (g) {
    $('pickedTitle').innerHTML = titleHtml(g);
    $('pickedRules').innerHTML = g.rules.map(r => `<li>${esc(r)}</li>`).join('');
    $('pickedOrigin').textContent = originLong(g.id);
    // 넓은 화면은 규칙을 펼쳐 두고, 폰은 접어서 시작 버튼이 바로 보이게(게임을 바꿀 때만 다시 정함)
    if (pickedShown !== g.id) { pickedShown = g.id; $('pickedMore').open = wide.matches; }
    $('startBtn').disabled = !hasOpp;
    $('startBtn').textContent = hasOpp ? '시작' : '상대가 들어오면 시작할 수 있어요';
  }
}
$('gameGrid').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) send({ type: 'select', id: b.dataset.pick }); });
$('toRummiBtn').addEventListener('click', () => goSite('rummikub'));
$('startBtn').addEventListener('click', () => send({ type: 'start' }));

function renderGame(m, prev) {
  show('play');
  const g = GAMES[m.gameId], n = names(m);
  $('gTitle').innerHTML = titleHtml(g);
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
$('rulesBtn').addEventListener('click', () => { const g = room && GAMES[room.gameId]; if (g) modal(titleHtml(g), rulesHtml(g)); });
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

// ---------- 채팅: 사람끼리 할 때만(대기방·게임·결과). 상대 말은 창이 닫혀 있어도 말풍선으로 잠깐 보인다 ----------
const QUICK = ['ㅋㅋㅋ', '진짜?', '뻥이지?', '믿어 봐', '고민되네', '😏', '🤔', '😱'];
let chatItems = [], chatLast = 0, chatPrimed = true, chatUnread = 0;
$('chatQuick').innerHTML = QUICK.map(q => `<button type="button" data-quick="${esc(q)}">${esc(q)}</button>`).join('');
const chatIsOpen = () => !$('chatPanel').classList.contains('hidden');
function chatShowBtn() {
  const on = !!session && mode !== 'cpu' && document.body.dataset.screen !== 'home';
  $('chatBtn').classList.toggle('hidden', !on);
  if (!on) $('chatPanel').classList.add('hidden');
}
/** primed: 지금까지 온 게 없다고 보고 다음부터 새 말로 친다. 참가자는 들어가자마자 오는 지난 대화를 새 말로 치지 않게 false로 시작 */
function chatReset(primed) { chatItems = []; chatLast = 0; chatPrimed = primed; chatUnread = 0; $('chatList').innerHTML = ''; $('chatPops').innerHTML = ''; drawBadge(); }
function drawBadge() { $('chatBadge').textContent = chatUnread > 9 ? '9+' : String(chatUnread); $('chatBadge').classList.toggle('hidden', !chatUnread); }
function onChat(items) {
  if (!Array.isArray(items)) return;
  const me = room ? room.seat : mode === 'host' ? 0 : 1;
  const fresh = chatPrimed ? items.filter(x => x.id > chatLast) : [];
  chatPrimed = true;
  chatItems = items; chatLast = items.length ? items[items.length - 1].id : chatLast;
  drawChat(me);
  for (const x of fresh) {
    if (x.seat === me) continue;
    if (!chatIsOpen()) { chatUnread++; popChat(x); }
    sfx('chat');
    if (navigator.vibrate) navigator.vibrate(30);
  }
  drawBadge();
}
function drawChat(me) {
  const list = $('chatList');
  list.innerHTML = chatItems.length ? chatItems.map(x => `<div class="msg ${x.seat === me ? 'mine' : 'theirs'}">${x.seat === me ? '' : `<small>${esc(x.name)}</small>`}<span>${esc(x.text)}</span></div>`).join('') : '<p class="muted chat-empty">아직 대화가 없어요. 아래 빠른 말도 눌러 보세요.</p>';
  list.scrollTop = list.scrollHeight;
}
function popChat(x) {
  const el = document.createElement('button');
  el.type = 'button'; el.className = 'chat-pop';
  el.innerHTML = `<small>${esc(x.name)}</small><span>${esc(x.text)}</span>`;
  el.addEventListener('click', () => openChat(true));
  const box = $('chatPops');
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 4500);
}
function openChat(on) {
  $('chatPanel').classList.toggle('hidden', !on);
  if (!on) return;
  chatUnread = 0; drawBadge(); $('chatPops').innerHTML = '';
  drawChat(room ? room.seat : 0);
  if (!matchMedia('(pointer: coarse)').matches) $('chatInput').focus();   // 폰은 키보드가 판을 가리니 누를 때만
}
$('chatBtn').addEventListener('click', () => openChat(!chatIsOpen()));
$('chatClose').addEventListener('click', () => openChat(false));
function sayChat(text) { if (session && text.trim()) session.dispatch({ type: 'chat', text }); }
$('chatForm').addEventListener('submit', e => { e.preventDefault(); const t = $('chatInput').value; $('chatInput').value = ''; sayChat(t); });
$('chatQuick').addEventListener('click', e => { const b = e.target.closest('[data-quick]'); if (b) sayChat(b.dataset.quick); });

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
