// PeerJS 연결 층(루미큐브 net.js를 2인용으로 줄인 것). 방장: 방 코드 발급 + 참가자 1명 받기. 참가자: 코드로 접속, 끊기면 자동 재접속.
import { Room, NAME_MAX } from './room.js';
import { APP_VERSION } from './version.js';

export const HOST_GONE_MS = 60 * 1000;
export const JOIN_TIMEOUT_MS = 20 * 1000;
const PREFIX = 'duo-games-ko-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeCode(len = 5) { let s = ''; for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)]; return s; }
export function makeToken() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }

// STUN만으로는 LTE/5G·회사 와이파이 사이에 직결이 안 되기도 해서 공개 TURN 중계를 함께 둔다
export const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
];
function newPeer(id) {
  if (typeof Peer === 'undefined') throw new Error('연결 모듈을 못 불러왔어요 (인터넷 확인)');
  const opts = { debug: 1, config: { iceServers: ICE_SERVERS } };
  return id ? new Peer(id, opts) : new Peer(opts);
}

const SAVE_KEY = 'duo-host-save';
export function loadHostSave(storage = globalThis.localStorage) {
  try {
    const d = JSON.parse((storage && storage.getItem(SAVE_KEY)) || 'null');
    return d && d.code && d.room && Date.now() - (d.at || 0) < 2 * 3600 * 1000 ? d : null;
  } catch { return null; }
}
export function clearHostSave(storage = globalThis.localStorage) { try { storage && storage.removeItem(SAVE_KEY); } catch {} }

/** 방장: 자리 0. 연결은 토큰으로 자리에 묶는다 */
export class HostSession {
  constructor({ name, code = null, restore = null, onRoom, onChat, onError, onReady, onStatus, onGotoAsk, storage = globalThis.localStorage }) {
    this.name = name; this.storage = storage; this.onChat = onChat || (() => {});
    this.code = restore ? restore.code : (code || makeCode());
    this.onGotoAsk = onGotoAsk || (() => {});
    this.restoring = !!restore;
    this.onRoom = onRoom; this.onError = onError || (() => {}); this.onStatus = onStatus || (() => {});
    this.conns = new Map();   // token -> DataConnection
    this.destroyed = false;
    this.room = new Room((seat, msg) => this.deliver(seat, msg));
    this.room.onPersist = data => this.save(data);
    if (restore) this.room.restore(restore.room); else this.room.addHost(name);
    this.openPeer(onReady);
  }
  save(room) {
    if (this.destroyed || !this.storage) return;
    try { this.storage.setItem(SAVE_KEY, JSON.stringify({ code: this.code, name: this.name, room, at: Date.now() })); } catch {}
  }
  openPeer(onReady) {
    this.peer = newPeer(PREFIX + this.code);
    this.peer.on('open', () => { this.onStatus('ok'); onReady && onReady(this.code); });
    this.peer.on('error', e => {
      if (e.type === 'unavailable-id') {
        // 새로고침 직후엔 옛 연결이 서버에 잠깐 남아 있어서 같은 코드로 몇 번 더 시도한다
        if (this.restoring && (this.retries = (this.retries || 0) + 1) <= 3) { this.peer.destroy(); setTimeout(() => !this.destroyed && this.openPeer(onReady), 2000); return; }
        this.code = makeCode(); this.peer.destroy(); this.openPeer(onReady);
      } else this.onError(e.type || String(e));
    });
    this.peer.on('disconnected', () => { if (!this.destroyed) { this.onStatus('reconnecting'); setTimeout(() => !this.destroyed && this.peer.reconnect(), 1000); } });
    this.peer.on('connection', conn => this.accept(conn));
  }
  seatOf(token) { return this.room.seats.findIndex(s => s.token === token); }
  accept(conn) {
    let token = null;
    conn.on('data', msg => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'join') {
        if (token) return;   // 연결 하나에 자리 하나
        token = String(msg.token || '').slice(0, 64);
        if (!token || token === 'host') token = makeToken();
        if (msg.v && msg.v !== APP_VERSION) conn.send({ t: 'version', host: APP_VERSION, mine: msg.v });
        const old = this.conns.get(token);
        if (old && old !== conn) { try { old.close(); } catch {} }
        const seat = this.room.join(String(msg.name || '').trim().slice(0, NAME_MAX) || '손님', token);
        if (seat < 0) { conn.send({ t: 'denied', msg: '방이 꽉 찼어요 (2명).' }); setTimeout(() => conn.close(), 300); token = null; return; }
        this.conns.set(token, conn);
        conn.send({ t: 'joined', seat, token });
        conn.send(this.room.viewFor(seat));
        conn.send(this.room.chatMsg());   // 다시 들어와도 지난 대화가 보이게
      } else if (msg.t === 'act' && token) {
        const seat = this.seatOf(token); if (seat < 0) return;
        let r; try { r = this.room.act(seat, msg.a); } catch { r = { ok: false, error: '잘못된 요청' }; }
        if (!r.ok) conn.send({ t: 'error', msg: r.error });
      } else if (msg.t === 'ping' && token) conn.send({ t: 'pong' });
      else if (msg.t === 'goto-ask' && token && this.seatOf(token) >= 0) this.onGotoAsk(String(msg.app || ''));
    });
    conn.on('close', () => {
      // 방장이 이미 나갔으면(destroy) 무시: 여기서 room.disconnect가 화면을 다시 그리고 저장본을 되살리면
      // '그만하기/나가기'를 두 번 눌러야 하고 홈에 '이어하기'가 남는다
      if (this.destroyed) return;
      if (token && this.conns.get(token) === conn) { this.conns.delete(token); const seat = this.seatOf(token); if (seat >= 0) this.room.disconnect(seat); }
    });
    conn.on('error', () => {});
  }
  deliver(seat, msg) {
    if (this.destroyed) return;
    if (seat === 0) { if (msg.t === 'chat') this.onChat(msg.items); else if (this.onRoom) this.onRoom(msg); return; }
    const s = this.room.seats[seat], c = s && this.conns.get(s.token);
    if (c && c.open) { try { c.send(msg); } catch {} }
  }
  dispatch(a) { const r = this.room.act(0, a); if (!r.ok) this.onError(r.error); return r; }
  /** 다른 사이트(루미큐브)로 같이 넘어가기: 참가자에게 새 방 코드를 알리고, 이 방은 저장본 없이 닫는다 */
  handoff(app, code) {
    for (const c of this.conns.values()) { try { c.open && c.send({ t: 'goto', app, code }); } catch {} }
    this.destroyed = true; clearHostSave(this.storage);
  }
  destroy() {
    this.destroyed = true; clearHostSave(this.storage);
    for (const c of this.conns.values()) { try { c.open && c.send({ t: 'closed' }); } catch {} }
    const t = setTimeout(() => { try { this.peer.destroy(); } catch {} }, this.conns.size ? 400 : 0);
    if (t && t.unref) t.unref();
  }
}

/** 참가자: 연결이 끊기면 같은 토큰으로 자동 재접속 */
export class ClientSession {
  constructor({ code, name, token, tries = 2, onRoom, onChat, onError, onJoined, onStatus, onVersion, onClosed, onGoto }) {
    this.tries = tries; this.onGoto = onGoto || (() => {}); this.onChat = onChat || (() => {});
    this.code = code.toUpperCase().trim(); this.name = name; this.token = token || makeToken();
    this.onRoom = onRoom; this.onError = onError || (() => {}); this.onJoined = onJoined; this.onStatus = onStatus || (() => {});
    this.onVersion = onVersion; this.onClosed = onClosed || (() => {});
    this.everJoined = false; this.lostAt = 0; this.destroyed = false; this.attempt = 0;
    this.peer = newPeer();
    this.peer.on('open', () => this.connect());
    this.peer.on('disconnected', () => { if (!this.destroyed) setTimeout(() => !this.destroyed && this.peer.reconnect(), 1000); });
    this.peer.on('error', e => {
      if (e.type === 'peer-unavailable') {
        if (!this.everJoined && this.attempt >= this.tries) return this.close('없는 방이거나 이미 닫힌 방이에요.');
        if (this.giveUpIfLost()) return;
        this.onStatus('reconnecting'); this.scheduleReconnect();
      } else this.onError(e.type || String(e));
    });
    this.onVisible = () => { if (document.visibilityState === 'visible' && !this.isOpen()) this.reconnectNow(); };
    document.addEventListener('visibilitychange', this.onVisible);
    this.joinTimer = setTimeout(() => { if (!this.everJoined) this.close('없는 방이거나 이미 닫힌 방이에요.'); }, JOIN_TIMEOUT_MS);
    if (this.joinTimer && this.joinTimer.unref) this.joinTimer.unref();
    this.pingTimer = setInterval(() => { if (this.isOpen()) { try { this.conn.send({ t: 'ping' }); } catch {} } else this.giveUpIfLost(); }, 15000);
    if (this.pingTimer && this.pingTimer.unref) this.pingTimer.unref();
  }
  giveUpIfLost() { if (this.lostAt && Date.now() - this.lostAt > HOST_GONE_MS) { this.close('방장이 나가서 방이 닫혔어요.'); return true; } return false; }
  close(msg) { if (this.destroyed) return; this.destroy(); this.onClosed(msg); }
  isOpen() { return !!(this.conn && this.conn.open); }
  connect() {
    if (this.destroyed) return;
    this.attempt++;
    this.onStatus(this.attempt > 1 ? 'reconnecting' : 'connecting');
    const conn = this.peer.connect(PREFIX + this.code, { reliable: true });
    this.conn = conn;
    conn.on('open', () => conn.send({ t: 'join', name: this.name, token: this.token, v: APP_VERSION }));
    conn.on('data', msg => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'joined') { this.token = msg.token; this.attempt = 1; this.everJoined = true; this.lostAt = 0; this.onStatus('ok'); this.onJoined && this.onJoined(msg); }
      else if (msg.t === 'room') this.onRoom(msg);
      else if (msg.t === 'chat') this.onChat(msg.items);
      else if (msg.t === 'closed') this.close('방장이 나가서 방이 닫혔어요.');
      else if (msg.t === 'denied') this.close(msg.msg);
      else if (msg.t === 'error') this.onError(msg.msg);
      else if (msg.t === 'version') this.onVersion && this.onVersion(msg);
      else if (msg.t === 'goto') this.onGoto(msg);
    });
    conn.on('close', () => { if (this.conn === conn) this.scheduleReconnect(); });
    conn.on('error', () => { if (this.conn === conn) this.scheduleReconnect(); });
  }
  scheduleReconnect() {
    if (this.destroyed || this.reconnectTimer) return;
    if (this.everJoined && !this.lostAt) this.lostAt = Date.now();
    this.onStatus('reconnecting');
    this.reconnectTimer = setTimeout(() => { this.reconnectTimer = null; this.reconnectNow(); }, Math.min(1500 * Math.max(1, this.attempt), 8000));
  }
  reconnectNow() {
    if (this.destroyed) return;
    if (this.peer.disconnected) { this.peer.reconnect(); setTimeout(() => this.connect(), 800); } else this.connect();
  }
  dispatch(a) {
    if (!this.isOpen()) { this.onError('연결이 끊겨 다시 연결하는 중이에요. 잠시 후 다시 눌러 주세요.'); this.reconnectNow(); return; }
    try { this.conn.send({ t: 'act', a }); } catch { this.onError('보내기에 실패했어요. 다시 눌러 주세요.'); this.scheduleReconnect(); }
  }
  /** 다른 사이트로 같이 가자고 방장에게 부탁(방장 쪽에서 실제로 넘긴다) */
  askGoto(app) { if (this.isOpen()) { try { this.conn.send({ t: 'goto-ask', app }); } catch {} } }
  destroy() {
    this.destroyed = true;
    clearInterval(this.pingTimer); clearTimeout(this.reconnectTimer); clearTimeout(this.joinTimer);
    document.removeEventListener('visibilitychange', this.onVisible);
    try { this.peer.destroy(); } catch {}
  }
}
