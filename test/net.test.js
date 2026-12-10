// PeerJS를 메모리 안 가짜로 바꿔 방장↔참가자 흐름 검증(루미큐브 net 테스트와 같은 방식)
import { test } from 'node:test';
import assert from 'node:assert/strict';

const peers = new Map();
class FakeConn {
  constructor() { this.h = {}; this.open = false; this.peerSide = null; }
  on(ev, fn) { (this.h[ev] ||= []).push(fn); }
  emit(ev, ...a) { (this.h[ev] || []).forEach(f => f(...a)); }
  send(msg) { const m = JSON.parse(JSON.stringify(msg)); queueMicrotask(() => this.peerSide.emit('data', m)); }
  close() { if (!this.open) return; this.open = false; this.peerSide.open = false; const o = this.peerSide; queueMicrotask(() => { this.emit('close'); o.emit('close'); }); }
}
class FakePeer {
  constructor(id) {
    this.id = id || 'anon' + Math.random(); this.h = {}; this.disconnected = false;
    if (id && peers.has(id)) { queueMicrotask(() => this.emit('error', { type: 'unavailable-id' })); return; }
    peers.set(this.id, this); queueMicrotask(() => this.emit('open'));
  }
  on(ev, fn) { (this.h[ev] ||= []).push(fn); }
  emit(ev, ...a) { (this.h[ev] || []).forEach(f => f(...a)); }
  connect(id) {
    const a = new FakeConn(), b = new FakeConn(); a.peerSide = b; b.peerSide = a;
    queueMicrotask(() => { const host = peers.get(id); if (!host) { this.emit('error', { type: 'peer-unavailable' }); return; } a.open = b.open = true; host.emit('connection', b); a.emit('open'); });
    return a;
  }
  reconnect() { this.disconnected = false; }
  destroy() { if (peers.get(this.id) === this) peers.delete(this.id); }
}
globalThis.Peer = FakePeer;
globalThis.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const tick = (n = 30) => new Promise(r => { let i = 0; const f = () => (++i >= n ? r() : queueMicrotask(f)); f(); });

const { HostSession, ClientSession, loadHostSave } = await import('../js/net.js');

function mkHost(storage = mem()) {
  const h = { rooms: [], errors: [] };
  h.s = new HostSession({ name: '방장', storage, onRoom: m => h.rooms.push(m), onError: e => h.errors.push(e) });
  return h;
}
function mkClient(code, name, token) {
  const c = { rooms: [], errors: [], closed: null, seat: -1 };
  c.s = new ClientSession({ code, name, token, onRoom: m => c.rooms.push(m), onError: e => c.errors.push(e), onJoined: j => { c.seat = j.seat; }, onClosed: m => { c.closed = m; } });
  return c;
}
function rawConn(code) {
  const p = new FakePeer(); const got = [];
  const conn = p.connect('duo-games-ko-' + code);
  conn.on('data', m => got.push(m));
  return { conn, got, send: m => conn.send(m) };
}

test('참가 → 게임 고르기·시작 → 서로 번갈아 두면 양쪽 화면이 같이 바뀐다', async () => {
  const h = mkHost(); await tick();
  const b = mkClient(h.s.code, '비'); await tick(60);
  assert.equal(b.seat, 1);
  assert.deepEqual(b.rooms.at(-1).players.map(p => p.name), ['방장', '비']);
  b.s.dispatch({ type: 'select', id: 'cups' }); await tick();
  assert.equal(h.rooms.at(-1).gameId, 'cups');
  h.s.dispatch({ type: 'start' }); await tick();
  const first = h.rooms.at(-1).game.myTurn ? h.s : b.s, second = first === h.s ? b.s : h.s;
  first.dispatch({ type: 'place', n: 9, cup: 0 }); await tick();
  assert.equal(b.rooms.at(-1).game.cups[0].mine.length + b.rooms.at(-1).game.cups[0].oppCount, 1);
  second.dispatch({ type: 'place', n: 1, cup: 0 }); await tick();
  assert.equal(h.rooms.at(-1).game.cups[0].oppCount, 1);
  assert.equal(h.rooms.at(-1).game.cups[0].opp, null, '상대 숫자는 공개 전 안 보임');
  b.s.destroy(); h.s.destroy();
});

test('채팅: 양쪽에 같은 대화가 가고(판은 다시 안 그림), 다시 들어오면 지난 대화를 받고, 빈 말·연타는 막는다', async () => {
  const hc = [], h = mkHost(); h.s.onChat = items => hc.push(items); await tick();
  const bc = [], b = mkClient(h.s.code, '비'); b.s.onChat = items => bc.push(items); await tick(60);
  assert.deepEqual(bc.at(-1), []);   // 들어가자마자 지난 대화(아직 없음)
  const rooms = b.rooms.length;
  b.s.dispatch({ type: 'chat', text: '  뻥이지?   진짜로 ' }); await tick();
  assert.deepEqual(hc.at(-1).map(x => [x.seat, x.name, x.text]), [[1, '비', '뻥이지? 진짜로']]);
  assert.deepEqual(bc.at(-1), hc.at(-1));
  assert.equal(b.rooms.length, rooms);   // 채팅으로 방 화면을 다시 보내지 않는다
  b.s.dispatch({ type: 'chat', text: '또' }); await tick();
  assert.ok(b.errors.some(e => e.includes('너무 빨리')));
  h.s.dispatch({ type: 'chat', text: '   ' });
  assert.ok(h.errors.some(e => e.includes('보낼 내용')));
  h.s.room.chatAt[0] = 0; h.s.dispatch({ type: 'chat', text: 'x'.repeat(200) }); await tick();
  assert.equal(hc.at(-1).at(-1).text.length, 80);
  const token = b.s.token; b.s.destroy(); await tick();
  const cc = [], c = mkClient(h.s.code, '비', token); c.s.onChat = items => cc.push(items); await tick(60);   // 다시 들어오면
  assert.equal(c.seat, 1);
  assert.deepEqual(cc.at(-1).map(x => x.text.slice(0, 4)), ['뻥이지?', 'xxxx']);
  c.s.destroy(); h.s.destroy();
});

test('보안: 토큰 host로 못 들어가고, 연결 하나로 자리 여럿 못 잡고, 셋째는 거절', async () => {
  const h = mkHost(); await tick();
  const x = rawConn(h.s.code); await tick();
  x.send({ t: 'join', name: '침입', token: 'host' }); await tick();
  const j = x.got.find(m => m.t === 'joined');
  assert.equal(j.seat, 1); assert.notEqual(j.token, 'host');
  assert.equal(h.s.room.seats[0].token, 'host');
  x.send({ t: 'join', name: '또', token: 'zzz' }); await tick();
  assert.equal(h.s.room.seats.length, 2);
  const c = mkClient(h.s.code, '셋째'); await tick(60);
  assert.match(c.closed, /꽉 찼/);
  x.send({ t: 'act', a: { type: 'start' } }); await tick();
  x.send({ t: 'act', a: null }); x.send({ t: 'act', a: { type: 'select', id: 'constructor' } }); await tick();
  assert.equal(h.s.room.phase, 'lobby');
  h.s.destroy();
});

test('게임 중 끊기면 같은 토큰으로 다시 붙어 이어서 하고, 방장 새로고침은 저장본으로 되살린다', async () => {
  const storage = mem();
  const h = mkHost(storage); await tick();
  const b = mkClient(h.s.code, '비'); await tick(60);
  h.s.dispatch({ type: 'select', id: 'tiles' }); h.s.dispatch({ type: 'start' }); await tick();
  b.s.conn.close(); await tick();
  assert.equal(h.s.room.seats[1].connected, false);
  await new Promise(r => setTimeout(r, 1700)); await tick(60);   // 자동 재접속(1.5초 뒤)
  assert.equal(h.s.room.seats[1].connected, true);
  assert.equal(b.rooms.at(-1).phase, 'playing');
  const save = loadHostSave(storage);
  assert.equal(save.code, h.s.code); assert.equal(save.room.gameId, 'tiles');
  b.s.destroy(); h.s.destroy();
});

test('루미큐브로 같이 넘어가기: 방장이 넘기면 참가자에게 새 코드가 가고, 참가자 부탁은 방장에게만 간다', async () => {
  const storage = mem();
  const h = mkHost(storage); const asks = [];
  h.s.onGotoAsk = app => asks.push(app);
  await tick();
  const gotos = [];
  const b = mkClient(h.s.code, '비'); b.s.onGoto = m => gotos.push(m); await tick(60);
  b.s.askGoto('rummikub'); await tick();
  assert.deepEqual(asks, ['rummikub']);
  // 자리 없는 연결의 부탁은 무시
  const x = rawConn(h.s.code); await tick();
  x.send({ t: 'goto-ask', app: 'rummikub' }); await tick();
  assert.deepEqual(asks, ['rummikub']);
  h.s.dispatch({ type: 'select', id: 'cups' }); await tick();
  assert.ok(loadHostSave(storage), '넘기기 전엔 저장본이 있다');
  h.s.handoff('rummikub', 'ABCDE'); await tick();
  assert.deepEqual(gotos.map(m => [m.t, m.app, m.code]), [['goto', 'rummikub', 'ABCDE']]);
  assert.equal(loadHostSave(storage), null, '넘긴 방은 이어하기로 남지 않는다');
  b.s.destroy();
});

test('넘어온 참가자는 방장이 늦게 열려도 몇 번 더 찾아 들어간다', async () => {
  const code = 'LATE2';
  const c = { rooms: [], closed: null };
  c.s = new ClientSession({ code, name: '비', tries: 8, onRoom: m => c.rooms.push(m), onClosed: m => { c.closed = m; } });
  c.s.scheduleReconnect = function () { if (this.destroyed || this.reconnectTimer) return; this.reconnectTimer = setTimeout(() => { this.reconnectTimer = null; this.reconnectNow(); }, 5); };
  await tick(20);
  await new Promise(r => setTimeout(r, 12));
  assert.equal(c.closed, null, '두 번 못 찾아도 아직 포기하지 않는다');
  const h = { rooms: [] };
  h.s = new HostSession({ name: '방장', code, storage: mem(), onRoom: m => h.rooms.push(m) });
  assert.equal(h.s.code, code, '받은 코드 그대로 방을 연다');
  for (let i = 0; i < 20 && !c.rooms.length; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(c.closed, null);
  assert.deepEqual(c.rooms.at(-1).players.map(p => p.name), ['방장', '비']);
  c.s.destroy(); h.s.destroy();
});

test('방장이 나가면(destroy) 참가자 연결이 끊겨도 방장 화면을 다시 그리거나 저장본을 다시 쓰지 않는다', async () => {
  const storage = mem();
  const h = mkHost(storage); await tick();
  const b = mkClient(h.s.code, '비'); await tick(60);
  h.s.dispatch({ type: 'select', id: 'cups' }); h.s.dispatch({ type: 'start' }); await tick();
  assert.ok(loadHostSave(storage), '게임 중엔 저장본이 있다');
  const before = h.rooms.length;
  h.s.destroy(); await tick(60);
  assert.equal(b.closed, '방장이 나가서 방이 닫혔어요.');
  for (const c of h.s.conns.values()) c.close();   // 참가자 쪽이 끊기며 방장 쪽 'close'가 온다
  await tick(60);
  assert.equal(h.rooms.length, before, '나간 뒤에 방장 화면이 다시 그려지면 안 된다(그만하기를 두 번 눌러야 하던 원인)');
  assert.equal(loadHostSave(storage), null, '나간 뒤 저장본이 되살아나면 안 된다');
});
