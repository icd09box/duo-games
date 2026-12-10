// 기억의 미로 컴퓨터(보통): 벽이 숨어 있어서 perfect: false. 화면에 보이는 벽·지나간 길과 mem에 적어 둔 벽만 쓴다.
// 부딪혀 알아낸 벽은 85%만 기억한다(가끔 잊고 같은 벽에 또 부딪힘). 아는 길은 싸게, 모르는 변은 출발점에서 깊을수록
// 비싸게(부딪히면 되돌아올 길이 길다) 쳐서 출구까지 가장 싼 길을 찾고 최대 걸음으로 간다. 두 배 기회는 출구까지 거의 아는 길로 닿을 때(또는 상대가 출구 가까울 때) 쓴다.
import { stepOf, edgeKey } from '../games/maze.js';

const REMEMBER = 0.85;   // 숨은 벽을 기억할 확률
const RISK = 0.35;       // 모르는 변이 벽일 확률 어림(≈ 1/3). 부딪히면 출발점부터 다시 와야 하니 깊을수록 비싸다
const DIRS = ['n', 'e', 's', 'w'];

/** 지금 보이는 벽을 mem.walls(키 → 기억하는지)에 적는다. 내 차례마다 한 번만 */
function learn(v, mem, rnd) {
  mem.walls = mem.walls || {};
  if (mem.at === v.myTurns) return;
  mem.at = v.myTurns;
  for (const w of v.walls) {
    const k = edgeKey(w);
    // 처음 본 벽이거나, 잊었던 벽에 방금 다시 부딪혔으면 기억할지 새로 정한다
    if (!(k in mem.walls) || (w.fresh && !mem.walls[k])) mem.walls[k] = rnd() < REMEMBER;
  }
}

/** 지금 칸에서 출구까지 가장 싼 길: [{ d, known }] (못 찾으면 []) */
function route(v, mem, rnd, risk) {
  const N = v.n, idx = (r, c) => r * N + c;
  const blocked = new Set(v.walls.map(edgeKey));
  for (const [k, on] of Object.entries(mem.walls)) if (on) blocked.add(k);
  const open = new Set(v.paths.map(edgeKey));
  // 출발점에서 아는 길로 몇 걸음인지(모르면 맨해튼 거리): 거기서 벽에 부딪히면 그만큼 되돌아와야 한다
  const depth = Array(N * N).fill(Infinity), q = [v.start];
  depth[idx(v.start[0], v.start[1])] = 0;
  while (q.length) {
    const [r, c] = q.shift();
    for (const d of DIRS) {
      const e = stepOf(r, c, d);
      if (!e || !open.has(edgeKey(e))) continue;
      const t = idx(e.to[0], e.to[1]);
      if (depth[t] === Infinity) { depth[t] = depth[idx(r, c)] + 1; q.push(e.to); }
    }
  }
  const dist = Array(N * N).fill(Infinity), prev = Array(N * N).fill(null), done = Array(N * N).fill(false);
  dist[idx(v.me[0], v.me[1])] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < N * N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break;
    done[u] = true;
    const r = Math.floor(u / N), c = u % N;
    if (r === v.exit[0] && c === v.exit[1]) break;
    for (const d of DIRS) {
      const e = stepOf(r, c, d);
      if (!e) continue;
      const k = edgeKey(e);
      if (blocked.has(k)) continue;
      const known = open.has(k);
      const dep = depth[u] < Infinity ? depth[u] : Math.abs(r - v.start[0]) + Math.abs(c - v.start[1]);
      const w = (known ? 1 : 1 + risk * (1 + dep)) + rnd() * 0.05;   // 같은 값이면 조금씩 다르게
      const t = idx(e.to[0], e.to[1]);
      if (dist[u] + w < dist[t]) { dist[t] = dist[u] + w; prev[t] = { from: u, d, known }; }
    }
  }
  const out = [];
  for (let t = idx(v.exit[0], v.exit[1]); prev[t]; t = prev[t].from) out.unshift({ d: prev[t].d, known: prev[t].known });
  return out;
}

export default {
  perfect: false,
  cands: false,   // 버튼 목록을 안 쓰고 수를 직접 만든다(화면 따라가기 건너뜀)
  pick(v, cands, { rnd, mem }) {
    if (!v || !v.myTurn || v.over) return null;
    learn(v, mem, rnd);
    // 상대가 출구에 가까우면 모르는 길도 덜 겁낸다
    const oppLeft = Math.abs(v.opp[0] - v.exit[0]) + Math.abs(v.opp[1] - v.exit[1]);
    const path = route(v, mem, rnd, oppLeft <= 3 ? RISK / 2 : RISK);
    if (!path.length) return null;
    let n = Math.min(v.maxSteps, path.length);
    if (v.myDouble && path.length > v.maxSteps) {
      const six = path.slice(0, v.doubleSteps), unknown = six.filter(s => !s.known).length;
      const reaches = path.length <= v.doubleSteps;
      if ((reaches && unknown <= 1) || unknown === 0 || (oppLeft <= 3 && unknown <= 2)) n = Math.min(v.doubleSteps, path.length);
    }
    const dirs = path.slice(0, n).map(s => s.d);
    return dirs.length > v.maxSteps ? { type: 'move', dirs, double: true } : { type: 'move', dirs };
  },
};
