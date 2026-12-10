// 점과 상자 화면: SVG로 점·선·상자를 그리고, 선 자리마다 마름모 모양 투명 버튼을 얹는다.
// 마름모는 선 양옆 상자의 삼각형 조각을 합친 모양이라 판을 빈틈없이 덮어서 누르기 쉽다. 누르면 바로 긋는다.
// 화면 상태(c.local)는 쓰지 않는다.
import { esc, sendAttr, scoreline, turnNote } from '../kit.js';
import { freeLines, wouldClose } from '../../games/dots.js';

const meta = text => `<p class="meta">${esc(text)}</p>`;
const PAD = 6;                       // 판 가장자리 여백(%)
const f = x => +x.toFixed(2);
const key = l => `${l.d}${l.r},${l.c}`;
const initial = name => esc([...String(name || '')][0] || '?');

export default function render(v, c) {
  const n = v.size, STEP = (100 - PAD * 2) / n;
  const X = col => f(PAD + col * STEP), Y = X, S = f(STEP);
  // 선 양 끝 좌표
  const ends = l => (l.d === 'h' ? [X(l.c), Y(l.r), X(l.c + 1), Y(l.r)] : [X(l.c), Y(l.r), X(l.c), Y(l.r + 1)]);
  const recent = new Set(v.recent.map(key));
  const lastKey = v.last ? key(v.last) : null;
  const free = v.myTurn ? freeLines(v) : [];
  const takes = new Set(free.filter(l => wouldClose(v, l.d, l.r, l.c) > 0).map(key));
  const freshBoxes = new Set(v.recent.flatMap(l => l.took.map(b => `${b[0]},${b[1]}`)));   // 가장 최근 차례에 닫힌 상자
  const me = c && c.me === 1 ? 1 : 0;

  let h = scoreline(c.meName, c.oppName, v.myBoxes, v.oppBoxes, '상자');
  if (!v.over) {
    let info = `남은 선 ${v.linesLeft}개`;
    if (v.myTurn && v.recentMine === false && v.recent.length) {
      const got = v.recent.reduce((t, l) => t + l.took.length, 0);
      info = (got ? `상대가 방금 선 ${v.recent.length}개를 그어 상자 ${got}개를 가져갔어요.` : '상대가 방금 선을 그었어요.') + ` · ${info}`;
    }
    h += meta(info);
    const mine = v.again ? '상자를 가져왔어요! 한 번 더 그으세요.' : '그을 선 자리를 누르세요.';
    h += turnNote(v.myTurn, mine, v.again && v.recentMine === false ? '상대가 상자를 가져가고 한 번 더 긋는 중…' : '상대가 생각 중…');
  } else h += `<p class="hint">${v.iWon ? '상자를 더 많이 가져왔어요!' : '상대가 상자를 더 많이 가져갔어요.'}</p>`;

  // ---- 판(SVG): 상자 → 빈 선 자리 → 그은 선 → 점 순서로 겹친다 ----
  let svg = `<svg class="dots-svg" viewBox="0 0 100 100" aria-hidden="true">`;
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) {
    const who = v.boxes[r][col];
    if (who === -1) continue;
    const tone = who === me ? 'me' : 'opp', in1 = 1.4;
    svg += `<rect class="dots-box ${tone}${freshBoxes.has(`${r},${col}`) ? ' fresh' : ''}" x="${f(X(col) + in1)}" y="${f(Y(r) + in1)}" width="${f(STEP - in1 * 2)}" height="${f(STEP - in1 * 2)}" rx="1.5"/>`;
    svg += `<text class="dots-mark ${tone}" x="${f(X(col) + STEP / 2)}" y="${f(Y(r) + STEP / 2)}" text-anchor="middle" dominant-baseline="central">${initial(who === me ? c.meName : c.oppName)}</text>`;
  }
  const lines = [];
  v.hLines.forEach((row, r) => row.forEach((who, col) => lines.push({ d: 'h', r, c: col, who })));
  v.vLines.forEach((row, r) => row.forEach((who, col) => lines.push({ d: 'v', r, c: col, who })));
  for (const l of lines) {
    const [x1, y1, x2, y2] = ends(l), k = key(l);
    let cls;
    if (l.who === -1) cls = v.myTurn ? `dots-free can${takes.has(k) ? ' take' : ''}` : 'dots-free';
    else {
      cls = 'dots-line';
      if (recent.has(k)) cls += ` recent ${v.recentMine ? 'me' : 'opp'}`;
      if (k === lastKey) cls += ' last';
    }
    svg += `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  for (let r = 0; r <= n; r++) for (let col = 0; col <= n; col++) svg += `<circle class="dots-dot" cx="${X(col)}" cy="${Y(r)}" r="1.7"/>`;
  svg += '</svg>';

  // ---- 누르는 자리: 선 가운데에 놓인 마름모 버튼(내 차례에 빈 선만) ----
  let hits = '';
  for (const l of free) {
    const [x1, y1, x2, y2] = ends(l);
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const label = l.d === 'h' ? `가로선 ${l.r + 1}번째 줄 ${l.c + 1}번째` : `세로선 ${l.r + 1}번째 줄 ${l.c + 1}번째`;
    hits += `<div class="dots-hit ${l.d}${takes.has(key(l)) ? ' take' : ''}" style="left:${f(cx - STEP / 2)}%;top:${f(cy - STEP / 2)}%;width:${S}%;height:${S}%" role="button" aria-label="${esc(label)}" ${sendAttr({ type: 'line', d: l.d, r: l.r, c: l.c })}></div>`;
  }
  h += `<div class="dots-board">${svg}${hits}</div>`;

  if (v.myTurn && takes.size) h += '<p class="hint">초록 점선은 그으면 상자가 닫히는 자리예요.</p>';
  else if (!v.over && v.myTurn) h += '<p class="hint">세 변이 그어진 상자는 상대가 바로 가져가요.</p>';
  return h;
}
