// 컴퓨터 상대. 사람과 같은 정보만 쓴다: 컴퓨터 자리의 view로 화면(HTML 문자열)을 그려
// 누를 수 있는 버튼(data-send·data-local·data-send-local·data-auto-send)을 따라가며 완성된 행동을 모은다.
// 쉬움 = 그중 아무거나(통과·포기류는 되도록 뒤로), 보통 = 게임별 요령(js/bots/<id>.js)으로 순서를 매긴다.
// 숨긴 정보가 없는 게임(perfect: true)만 보통 요령에 sim(미리 둬 보기)을 준다.
import { Room } from './room.js';
import { GAMES } from './games/index.js';
import { RENDER } from './ui/games.js';
import { BOTS } from './bots/index.js';

export const LEVELS = { easy: '쉬움', normal: '보통' };
export const CPU_NAME = '컴퓨터';

const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const ATTR = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:'([^']*)'|"([^"]*)"|([^\s'">]+)))?/g;
const json = s => { try { return JSON.parse(unesc(s)); } catch { return null; } };

/** 그린 HTML에서 누를 수 있는 것: [{ send } | { sendLocal } | { local } | { auto }] (disabled는 뺀다) */
export function controls(html) {
  const out = [];
  for (const m of String(html).matchAll(/<[a-zA-Z][a-zA-Z0-9-]*\b([^>]*)>/g)) {
    const attrs = {};
    for (const a of m[1].matchAll(ATTR)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
    if ('disabled' in attrs) continue;
    if (attrs['data-send'] != null) { const v = json(attrs['data-send']); if (v) out.push({ send: v }); }
    else if (attrs['data-send-local'] != null) { const v = json(attrs['data-send-local']); if (v) out.push({ sendLocal: v }); }
    else if (attrs['data-local'] != null) { const v = json(attrs['data-local']); if (v) out.push({ local: v }); }
    else if (attrs['data-auto-send'] != null) { const v = json(attrs['data-auto-send']); if (v) out.push({ auto: v }); }
  }
  return out;
}

/** '$키'를 local 값으로 채운다(앱과 같은 규칙). 못 채우면 null */
function fill(a, local) {
  const r = { ...a };
  for (const [k, v] of Object.entries(r)) if (typeof v === 'string' && v.startsWith('$')) { const got = local[v.slice(1)]; if (got == null) return null; r[k] = got; }
  return r;
}

/**
 * 그 자리 화면에서 만들 수 있는 행동(중복 없이).
 * 1) 고르기(local)를 얕게 넓게 따라가고(maxStates 화면까지), 2) 숫자 여러 개 넣기·칸 여러 개 잇기처럼
 * 여러 번 눌러야 완성되는 행동은 무작위로 깊게 따라가(walks번, 한 번에 depth번까지) 찾는다.
 */
export function candidates(id, game, seat, { maxStates = 160, maxActions = 600, walks = 40, depth = 14, rnd = Math.random, budgetMs = 90 } = {}) {
  const render = RENDER[id];
  if (!render || !game) return [];
  // 큰 판(오목 15줄 등)은 화면을 수백 번 그리게 되니 시간을 넘기면 거기까지만(고르기 순서를 섞어 둬서 한쪽에 몰리지 않게)
  // 얕게 보기는 한도의 절반까지만 쓰고, 나머지는 깊게 따라가기에 남긴다(느린 폰에서도 여러 번 눌러야 하는 행동을 찾게). 깊게 따라가기는 최소 6갈래
  // 하나도 못 찾았으면 한도를 10배까지 늘려 준다(바쁜 기계에서 빈손으로 돌아오지 않게)
  const t0 = Date.now(), late = (part = 1) => Date.now() - t0 > budgetMs * (acts.size ? part : 10);
  const acts = new Map(), seen = new Set(), queue = [{}];
  const add = a => { if (a && typeof a.type === 'string' && a.type !== 'resign') { const k = JSON.stringify(a); if (!acts.has(k)) acts.set(k, a); } };
  const look = local => {
    let html;
    try { html = render(game, { me: seat, meName: CPU_NAME, oppName: '상대', local: { ...local } }); } catch { return []; }
    const next = [];
    for (const c of controls(html)) {
      if (c.send) add(c.send);
      else if (c.auto) add(c.auto);
      else if (c.sendLocal) add(fill(c.sendLocal, local));
      else if (c.local) next.push({ ...local, ...c.local });
    }
    return next;
  };
  while (queue.length && seen.size < maxStates && acts.size < maxActions && !late(0.5)) {
    const local = queue.shift(), key = JSON.stringify(local);
    if (seen.has(key)) continue;
    seen.add(key);
    queue.push(...shuffle(look(local), rnd));
  }
  if (queue.length) {   // 얕게 다 못 봤으면 깊게 몇 갈래 더
    for (let w = 0; w < walks && acts.size < maxActions && (w < 6 || !late()); w++) {
      let local = {};
      for (let d = 0; d < depth; d++) {
        const next = look(local);
        if (!next.length) break;
        local = next[Math.floor(rnd() * next.length)];
      }
    }
  }
  return [...acts.values()];
}

const PASSY = /pass|fold|give|skip|stop|quit|surrender/i;
function shuffle(list, rnd) { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; }

/**
 * 컴퓨터가 해 볼 행동들(앞에서부터 시도). room은 Room, seat는 컴퓨터 자리, mem은 이 판 동안 들고 있는 기억.
 * 보통 요령: BOTS[id].pick(view, cands, ctx) → 행동 하나 또는 선호 순서 배열
 */
export function chooseActions(room, seat, level, rnd = Math.random, mem = {}, { budgetMs } = {}) {
  const id = room.gameId, view = room.viewFor(seat).game;
  const bot = BOTS[id];
  // 보통 요령이 후보 목록 없이 스스로 수를 만드는 게임(cands: false, 큰 판)은 화면 따라가기를 건너뛴다.
  // 고른 수가 안 먹히면 LocalSession이 쉬움 목록으로 한 번 더 찾는다
  if (level === 'normal' && bot && bot.cands === false && typeof bot.pick === 'function') {
    const g = GAMES[id];
    const ctx = { rnd, seat, mem, candidates: (v, who = seat) => candidates(id, v, who, { rnd }) };
    if (bot.perfect) {
      ctx.state = () => JSON.parse(JSON.stringify(room.state));
      ctx.sim = (a, who = seat, from = room.state) => {
        const s = JSON.parse(JSON.stringify(from));
        let r;
        try { r = g.act(s, who, a, rnd); } catch { r = null; }
        if (!r || !r.ok) return { ok: false };
        return { ok: true, state: s, result: g.result(s), view: g.view(s, seat), oppView: g.view(s, 1 - seat) };
      };
    }
    let picked = null;
    try { picked = bot.pick(view, [], ctx); } catch {}
    const pref = (picked == null ? [] : Array.isArray(picked) ? picked : [picked]).filter(a => a && typeof a.type === 'string');
    if (pref.length) return pref;
  }
  const cands = candidates(id, view, seat, { rnd, budgetMs });
  // 화면 버튼으로 만들기 어려운 행동(수식 맞히기 등)은 게임별 요령이 더 준다(쉬움·보통 모두)
  if (bot && typeof bot.extra === 'function') { try { cands.push(...(bot.extra(view, { rnd, seat, mem }) || [])); } catch {} }
  shuffle(cands, rnd);
  if (!cands.length) return [];
  // 쉬움: 통과·포기류는 다른 수가 있으면 되도록 뒤로
  const easy = [...cands.filter(a => !PASSY.test(a.type) || rnd() < 0.12), ...cands.filter(a => PASSY.test(a.type))];
  const uniq = list => { const s = new Set(); return list.filter(a => { const k = JSON.stringify(a); if (s.has(k)) return false; s.add(k); return true; }); };
  if (level !== 'normal' || !bot || typeof bot.pick !== 'function') return uniq(easy);
  const g = GAMES[id];
  const ctx = { rnd, seat, mem, candidates: (v, who = seat) => candidates(id, v, who, { rnd }) };
  if (bot.perfect) {
    // 미리 둬 보기: 지금 판(또는 sim이 돌려준 state)에 행동 a를 둔 뒤의 결과. 진짜 판은 건드리지 않는다
    ctx.state = () => JSON.parse(JSON.stringify(room.state));
    ctx.sim = (a, who = seat, from = room.state) => {
      const s = JSON.parse(JSON.stringify(from));
      let r;
      try { r = g.act(s, who, a, rnd); } catch { r = null; }
      if (!r || !r.ok) return { ok: false };
      return { ok: true, state: s, result: g.result(s), view: g.view(s, seat), oppView: g.view(s, 1 - seat) };
    };
  }
  let picked;
  try { picked = bot.pick(view, cands.slice(), ctx); } catch (e) { picked = null; }
  const pref = picked == null ? [] : Array.isArray(picked) ? picked : [picked];
  return uniq([...pref.filter(a => a && typeof a.type === 'string'), ...easy]);
}

/** 혼자 하는 방: 자리 0 = 사람, 자리 1 = 컴퓨터. 앱은 HostSession처럼 쓴다(dispatch·destroy)
 *  게임별 요령이 줄 수 있는 것(js/bots/<id>.js):
 *  - delay(view, level) → [최소, 최대] ms: 생각 시간(빨리 하기 게임은 사람이 따라올 수 있게 길게)
 *  - observe(view, ctx): 차례가 아닐 때도 화면이 바뀔 때마다 본다(상대 차례에 엎어지는 카드 기억 등) */
export class LocalSession {
  constructor({ name, level = 'normal', onRoom, onError, rng = Math.random, delay = null }) {
    this.level = LEVELS[level] ? level : 'normal';
    this.onRoom = onRoom || (() => {}); this.onError = onError || (() => {});
    this.rnd = rng; this.fixedDelay = delay; this.destroyed = false; this.timer = null; this.timerKey = ''; this.mem = {}; this.memKey = '';
    this.room = new Room((seat, msg) => this.deliver(seat, msg), { rng });
    this.room.addHost(name);
    this.room.join(this.cpuName(), 'cpu');
  }
  cpuName() { return `${CPU_NAME}(${LEVELS[this.level]})`; }
  setLevel(level) {
    if (!LEVELS[level] || this.destroyed) return;
    this.level = level;
    if (this.room.seats[1]) this.room.seats[1].name = this.cpuName();
    this.room.changed();
  }
  /** 이 판 동안 쓰는 기억(판이 바뀌면 새로) */
  memory() {
    const key = `${this.room.gameId}|${this.room.score.join(':')}|${this.room.phase === 'lobby' ? 'lobby' : 'game'}`;
    if (key !== this.memKey) { this.memKey = key; this.mem = {}; }
    return this.mem;
  }
  deliver(seat, msg) {
    if (this.destroyed) return;
    if (seat === 0) { this.onRoom(msg); return; }
    const bot = BOTS[this.room.gameId];
    if (this.level === 'normal' && bot && typeof bot.observe === 'function' && msg.game) {
      try { bot.observe(msg.game, { rnd: this.rnd, seat: 1, mem: this.memory() }); } catch {}
    }
    this.schedule();
  }
  delayFor(view) {
    if (this.fixedDelay) return this.fixedDelay;
    const bot = BOTS[this.room.gameId];
    if (bot && bot.delay) {
      try { const d = typeof bot.delay === 'function' ? bot.delay(view, this.level) : bot.delay; if (Array.isArray(d) && d.length === 2) return d; } catch {}
    }
    return [550, 1100];
  }
  /** 잠깐 뒤에 생각한다(사람처럼 보이게, 그리고 화면이 먼저 그려지게).
   *  이미 기다리는 중이고 판의 단계·라운드가 그대로면 시계를 다시 맞추지 않는다 — 빨리 하기 게임에서 사람이 계속 눌러도 컴퓨터가 멈추지 않게 */
  schedule() {
    if (this.destroyed || this.room.phase !== 'playing') { clearTimeout(this.timer); this.timer = null; return; }
    const v = this.room.viewFor(1).game || {};
    const key = `${v.stage ?? ''}|${v.round ?? ''}|${v.target ?? ''}|${v.myTurn ? 1 : 0}`;
    if (this.timer && key === this.timerKey) return;
    clearTimeout(this.timer);
    this.timerKey = key;
    const [lo, hi] = this.delayFor(v);
    this.timer = setTimeout(() => { this.timer = null; this.think(); }, lo + Math.floor(this.rnd() * Math.max(0, hi - lo)));
  }
  /** 한 번 생각해서 한 행동. 둔 게 있으면 true */
  think() {
    if (this.destroyed || this.room.phase !== 'playing') return false;
    const mem = this.memory();
    const mine = this.room.viewFor(1).game, his = this.room.viewFor(0).game;
    if (!mine) return false;
    // 내 차례가 아니면 쉰다. 둘 다 차례가 아닌데 판이 멈춰 있으면(확인 단계 등) 누를 게 있으면 누른다
    if (!mine.myTurn && (!his || his.myTurn)) return false;
    const budgetMs = 90 * 3 ** (this.stuck || 0);   // 못 찾으면 다음엔 더 오래 찾는다
    for (const level of this.level === 'normal' ? ['normal', 'easy'] : ['easy']) {
      for (const a of chooseActions(this.room, 1, level, this.rnd, mem, { budgetMs })) {
        const r = this.room.act(1, a);
        if (r && r.ok) { this.stuck = 0; return true; }
      }
    }
    // 둘 수를 못 찾았으면 조금 뒤 다시(세 번까지), 그래도 안 되면 알린다
    if (mine.myTurn) {
      this.stuck = (this.stuck || 0) + 1;
      if (this.stuck <= 3) { clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = null; this.think(); }, 1500); }
      else this.onError('컴퓨터가 둘 수를 못 찾았어요. 기권하고 다른 게임을 해 주세요.');
    }
    return false;
  }
  dispatch(a) { const r = this.room.act(0, a); if (!r.ok) this.onError(r.error); return r; }
  destroy() { this.destroyed = true; clearTimeout(this.timer); this.timer = null; }
}
