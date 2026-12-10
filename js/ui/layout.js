// 가로로 넓은 화면에서 게임 화면을 두 칸으로 나눈다: 왼쪽은 판, 오른쪽은 상태·버튼·기록.
// STAGE[id]가 있는 게임은 그 요소만 왼쪽에 남기고 나머지를 오른쪽으로,
// 없는 게임(카드·숫자류)은 지난 판 기록·결과 띠(SIDE)만 오른쪽으로 보낸다.
export const STAGE = {
  cups: '.cups, .hand',
  morris: '.morris-board',
  tiger: '.tiger-board',
  janggi12: '.janggi12-wrap',
  walls: '.walls-board, .walls-legend',
  blindomok: '.blindomok-board',
  bidomok: '.bidomok-board',
  rail: '.rail-board',
  link: '.link-board',
  signal: '.signal-grid',
  maze: '.maze-board, .maze-legend',
  samenum: '.samenum-board',
  hexagon: '.hexagon-board',
  gyulhap: '.gyulhap-board, .gyulhap-actions',
  pairs: '.pairs-board',
  sunmoon: '.sunmoon-board',
  quattro: '.quattro-board',
  laser: '.laser-board',
  cardjang: '.cardjang-board',
  yut: '.yut-board',
  baseball: '.baseball-board',
  subs: '.subs-board',
  dots: '.dots-board',
  four: '.four-board',
  reversi: '.reversi-board',
  mancala: '.mancala-board',
  baduk: '.baduk-board',
  omok: '.omok-board',
  ttt9: '.ttt9-board',
  janggi: '.janggi-board',
  liardice: '.liardice-board',
  checkers: '.checkers-board',
};
export const SIDE = '.history, details, .last, .pyramid-found, .gyulhap-found';
export const WIDE_QUERY = '(min-width: 900px), (min-width: 640px) and (orientation: landscape)';

/** root의 바깥 요소 중 오른쪽 칸으로 갈 것을 side로 옮긴다. 옮긴 게 있으면 true */
export function splitColumns(id, root, side) {
  const stage = STAGE[id];
  let moved = false;
  for (const el of [...root.children]) {
    const toSide = stage ? !el.matches(stage) : el.matches(SIDE);
    if (toSide) { side.appendChild(el); moved = true; }
  }
  return moved;
}
