// 같은 그림 찾기 화면: 6×4 카드. 내 차례에 엎어진 카드를 누르면 바로 뒤집기(data-send).
// 찾은 짝은 자리별 색 테두리(나: 노랑, 상대: 파랑), 짝이 아니었던 두 장은 빨간 점선으로 잠깐 보여 준다.
import { esc, sendAttr, scoreline, turnNote } from '../kit.js';

const meta = text => `<p class="meta">${esc(text)}</p>`;

function lastBanner(l, v) {
  if (!l || v.over || v.second) return '';   // 다음 사람이 첫 장을 뒤집으면 띠는 내린다
  if (l.match) return `<div class="last ${l.by === 'me' ? 'good' : 'bad'}"><div class="last-body">${l.by === 'me' ? '짝을 찾았어요! 한 번 더 해요.' : '상대가 짝을 찾았어요. 상대가 한 번 더 해요.'}</div></div>`;
  return `<div class="last"><div class="last-body">${l.by === 'me' ? '짝이 아니에요. 상대 차례예요.' : '상대가 뒤집은 두 장(빨간 점선)은 짝이 아니에요. 잘 봐 두세요!'}</div></div>`;
}

export default function render(v, c) {
  const me = c && c.me === 1 ? 1 : 0;
  let h = scoreline(c.meName, c.oppName, v.pts[me], v.pts[1 - me], '쌍');
  h += meta(v.over ? (v.reason || '모든 짝을 찾았어요.') : `남은 짝 ${v.left}쌍`);
  h += lastBanner(v.last, v);
  if (!v.over) h += turnNote(v.myTurn, v.second ? '두 번째 카드를 뒤집으세요.' : '뒤집을 첫 카드를 누르세요.', v.second ? '상대가 두 번째 카드를 고르는 중…' : '상대가 카드를 고르는 중…');

  h += `<div class="pairs-board${v.myTurn ? ' pairs-myturn' : ''}">${v.cards.map((x, i) => {
    const can = v.myTurn && (x.state === 'down' || (x.state === 'up' && x.miss));
    const cls = ['pairs-card'];
    let face = '';
    if (x.state === 'down') cls.push('pairs-down');
    else {
      face = `<span class="pairs-pic">${esc(x.pic)}</span>`;
      if (x.state === 'found') cls.push('pairs-found', x.by === 'me' ? 'pairs-me' : 'pairs-opp');
      else cls.push('pairs-up', x.miss ? 'pairs-miss' : 'pairs-now');
    }
    if (can) cls.push('pairs-can');
    const label = x.state === 'down' ? `${i + 1}번 엎어진 카드` : `${i + 1}번 ${x.pic}${x.state === 'found' ? (x.by === 'me' ? ' 내가 찾음' : ' 상대가 찾음') : ''}`;
    return `<div class="${cls.join(' ')}" ${can ? sendAttr({ type: 'flip', i }) : ''} aria-label="${esc(label)}">${face}</div>`;
  }).join('')}</div>`;
  h += '<p class="hint"><span class="pairs-key pairs-me"></span> 내가 찾은 짝 · <span class="pairs-key pairs-opp"></span> 상대가 찾은 짝</p>';
  return h;
}
