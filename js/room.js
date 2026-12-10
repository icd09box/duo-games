// 방(방장 브라우저에서만 돈다): 자리 2개, 게임 고르기·시작·다시 하기, 행동 검증, 자리마다 다른 화면 데이터.
// 네트워크와 무관해서 node 테스트로 검증한다. 자리 0 = 방장.
import { GAMES } from './games/index.js';

const OK = { ok: true };
const err = error => ({ ok: false, error });
export const NAME_MAX = 10;
export const CHAT_MAX = 80;

export class Room {
  /** send(seat, msg): 그 자리에 화면 데이터를 보낸다 */
  constructor(send, { rng = Math.random } = {}) {
    this.send = send; this.rng = rng;
    this.seats = [];          // { name, token, connected }
    this.gameId = null;       // 고른 게임
    this.state = null;        // 게임 상태
    this.phase = 'lobby';     // lobby | playing | over
    this.result = null;
    this.score = [0, 0];      // 이 방에서 이긴 판 수
    this.first = 0;           // 다음 판 먼저 하는 자리(판마다 바뀜)
    this.onPersist = null;
    this.chat = [];           // { id, seat, name, text, at } 최근 50개(저장은 안 함)
    this.chatSeq = 0;
    this.chatAt = {};         // 자리마다 마지막으로 보낸 시각
  }
  addHost(name) { this.seats = [{ name, token: 'host', connected: true }]; this.changed(); return 0; }
  /** 참가: 같은 토큰이면 그 자리로, 끊긴 자리는 같은 이름으로도 되찾는다. 자리가 없으면 -1 */
  join(name, token) {
    let i = this.seats.findIndex(s => s.token === token);
    if (i < 0) i = this.seats.findIndex(s => s.token !== 'host' && !s.connected && s.name === name);
    if (i >= 0) { Object.assign(this.seats[i], { token, connected: true }); this.changed(); return i; }
    if (this.seats.length >= 2) return -1;
    this.seats.push({ name, token, connected: true });
    this.changed();
    return this.seats.length - 1;
  }
  /** 연결이 끊김: 대기 중이면 자리를 비우고, 게임 중이면 자리를 남겨 둔다(다시 들어오면 이어서) */
  disconnect(seat) {
    const s = this.seats[seat]; if (!s || seat === 0) return;
    if (this.phase === 'lobby') this.seats.splice(seat, 1); else s.connected = false;
    this.changed();
  }
  select(seat, id) {
    if (this.phase === 'playing') return err('게임 중엔 바꿀 수 없어요.');
    if (typeof id !== 'string' || !Object.hasOwn(GAMES, id)) return err('없는 게임이에요.');
    this.gameId = id; this.phase = 'lobby'; this.state = null; this.result = null;
    this.changed(); return OK;
  }
  start() {
    if (this.phase === 'playing') return err('이미 게임 중이에요.');
    if (!this.gameId) return err('게임을 먼저 골라 주세요.');
    if (this.seats.length < 2) return err('상대가 들어오면 시작할 수 있어요.');
    this.state = GAMES[this.gameId].create(this.rng, this.first);
    this.first = 1 - this.first;
    this.phase = 'playing'; this.result = null;
    this.changed(); return OK;
  }
  toLobby() { if (this.phase === 'playing') return err('게임 중이에요. 그만두려면 기권하세요.'); this.phase = 'lobby'; this.state = null; this.result = null; this.changed(); return OK; }
  resign(seat) {
    if (this.phase !== 'playing') return err('게임 중이 아니에요.');
    this.finish({ winner: 1 - seat, score: null, unit: '', resigned: seat });
    this.changed(); return OK;
  }
  finish(res) {
    this.phase = 'over'; this.result = res;
    if (res.winner === 0 || res.winner === 1) this.score[res.winner]++;
  }
  /** 채팅: 대기방·게임 중·결과 어디서나. 자리마다 0.5초에 한 번, CHAT_MAX자까지. 판을 다시 그리지 않게 방 화면과 따로 보낸다 */
  say(seat, text, now = Date.now()) {
    const s = this.seats[seat];
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
    if (!s || !text) return err('보낼 내용이 없어요.');
    if (now - (this.chatAt[seat] || 0) < 500) return err('너무 빨리 보내고 있어요.');
    this.chatAt[seat] = now;
    this.chat.push({ id: ++this.chatSeq, seat, name: s.name, text, at: now });
    if (this.chat.length > 50) this.chat.shift();
    this.seats.forEach((_, i) => this.send(i, this.chatMsg()));
    return OK;
  }
  chatMsg() { return { t: 'chat', items: this.chat }; }
  /** 참가자·방장이 보낸 행동 하나 */
  act(seat, a) {
    if (!a || typeof a !== 'object' || typeof a.type !== 'string') return err('잘못된 요청');
    if (a.type === 'chat') return this.say(seat, a.text);
    if (a.type === 'select') return this.select(seat, a.id);
    if (a.type === 'start') return this.start();
    if (a.type === 'lobby') return this.toLobby();
    if (a.type === 'resign') return this.resign(seat);
    if (this.phase !== 'playing') return err('게임 중이 아니에요.');
    const g = GAMES[this.gameId];
    let r;
    try { r = g.act(this.state, seat, a, this.rng); } catch { r = err('잘못된 요청'); }
    if (!r || !r.ok) return r || err('잘못된 요청');
    const res = g.result(this.state);
    if (res) this.finish(res);
    this.changed();
    return OK;
  }
  viewFor(seat) {
    const g = this.gameId ? GAMES[this.gameId] : null;
    return {
      t: 'room', seat,
      players: this.seats.map(s => ({ name: s.name, connected: s.connected })),
      score: this.score, gameId: this.gameId, phase: this.phase, result: this.result,
      game: this.state && g ? g.view(this.state, seat) : null,
    };
  }
  changed() {
    this.seats.forEach((s, i) => this.send(i, this.viewFor(i)));
    if (this.onPersist) this.onPersist(this.serialize());
  }
  serialize() { return JSON.parse(JSON.stringify({ seats: this.seats, gameId: this.gameId, state: this.state, phase: this.phase, result: this.result, score: this.score, first: this.first })); }
  /** 방장 새로고침 뒤 되살리기: 참가자는 다시 접속할 때까지 끊김 */
  restore(d) {
    Object.assign(this, { gameId: d.gameId, state: d.state, phase: d.phase, result: d.result, score: d.score, first: d.first });
    this.seats = d.seats.map(s => ({ ...s, connected: s.token === 'host' }));
    if (this.phase === 'lobby') this.seats = this.seats.slice(0, 1);
    this.changed();
  }
}
