// 게임별 '보통' 컴퓨터 요령. 각 파일은 export default { perfect, pick(view, cands, ctx), extra?(view, ctx) }.
// extra: 화면 버튼으로 만들기 어려운 행동을 더 줄 때(쉬움에도 쓰임).
// delay(view, level) → [ms, ms]: 생각 시간, observe(view, ctx): 차례가 아닐 때도 화면을 본다(LocalSession).
// cands: false: 보통에서 후보 목록을 안 쓰는 요령(큰 판) — 화면 따라가기를 건너뛰어 빠르다.
// perfect: 숨긴 정보·동시 행동이 없는 게임만 true(그때만 ctx.sim으로 미리 둬 볼 수 있다).
// 42개 게임 전부 있다. 없는 게임이 생기면 그 게임은 쉬움(아무거나)으로 둔다.
import signal from './signal.js';
import four from './four.js';
import reversi from './reversi.js';
import dots from './dots.js';
import mancala from './mancala.js';
import morris from './morris.js';
import tiger from './tiger.js';
import walls from './walls.js';
import omok from './omok.js';
import baduk from './baduk.js';
import janggi from './janggi.js';
import checkers from './checkers.js';
import ttt9 from './ttt9.js';
import maze from './maze.js';
import samenum from './samenum.js';
import hexagon from './hexagon.js';
import pyramid from './pyramid.js';
import gyulhap from './gyulhap.js';
import pairs from './pairs.js';
import baseball from './baseball.js';
import janggi12 from './janggi12.js';
import laser from './laser.js';
import rail from './rail.js';
import link from './link.js';
import cardjang from './cardjang.js';
import yut from './yut.js';
import blindomok from './blindomok.js';
import bidomok from './bidomok.js';
import tiles from './tiles.js';
import bid99 from './bid99.js';
import tilebet from './tilebet.js';
import indian from './indian.js';
import holdem from './holdem.js';
import twoface from './twoface.js';
import bigsmall from './bigsmall.js';
import cups from './cups.js';
import sunmoon from './sunmoon.js';
import quattro from './quattro.js';
import liar from './liar.js';
import truth from './truth.js';
import liardice from './liardice.js';
import subs from './subs.js';

export const BOTS = { signal, four, reversi, dots, mancala, morris, tiger, walls, omok, baduk, janggi, checkers, ttt9,
  maze, samenum, hexagon, pyramid, gyulhap, pairs, baseball, janggi12, laser, rail, link, cardjang, yut, blindomok, bidomok,
  tiles, bid99, tilebet, indian, holdem, twoface, bigsmall,
  cups, sunmoon, quattro, liar, truth, liardice, subs };
