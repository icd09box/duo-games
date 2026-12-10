// 게임 목록. 새 게임은 여기(GROUPS의 묶음)와 js/ui/games.js의 RENDER에 한 줄씩 더한다.
import tiles from './tiles.js';
import bid99 from './bid99.js';
import tilebet from './tilebet.js';
import indian from './indian.js';
import holdem from './holdem.js';
import twoface from './twoface.js';
import bigsmall from './bigsmall.js';
import cups from './cups.js';
import morris from './morris.js';
import tiger from './tiger.js';
import janggi12 from './janggi12.js';
import walls from './walls.js';
import blindomok from './blindomok.js';
import bidomok from './bidomok.js';
import rail from './rail.js';
import link from './link.js';
import samenum from './samenum.js';
import hexagon from './hexagon.js';
import liar from './liar.js';
import truth from './truth.js';
import signal from './signal.js';
import maze from './maze.js';
import pyramid from './pyramid.js';
import gyulhap from './gyulhap.js';
import pairs from './pairs.js';
import sunmoon from './sunmoon.js';
import quattro from './quattro.js';
import laser from './laser.js';
import cardjang from './cardjang.js';
import yut from './yut.js';
import baseball from './baseball.js';
import subs from './subs.js';
import dots from './dots.js';
import four from './four.js';
import reversi from './reversi.js';
import mancala from './mancala.js';
import baduk from './baduk.js';
import omok from './omok.js';
import ttt9 from './ttt9.js';
import janggi from './janggi.js';
import liardice from './liardice.js';
import checkers from './checkers.js';

export const GROUPS = [
  { title: '카드·숫자 심리전', games: [tiles, bid99, tilebet, indian, holdem, twoface, bigsmall, cups, sunmoon, quattro] },
  { title: '판 위 전략', games: [morris, tiger, janggi12, walls, blindomok, bidomok, rail, link, laser, cardjang, yut] },
  { title: '추리·기억·계산', games: [liar, truth, signal, maze, samenum, hexagon, pyramid, gyulhap, pairs] },
  { title: '고전 2인 놀이', games: [baseball, subs, dots, four, reversi, mancala, omok, baduk, janggi, checkers, ttt9, liardice] },
];
export const GAME_LIST = GROUPS.flatMap(g => g.games);
export const GAMES = Object.fromEntries(GAME_LIST.map(g => [g.id, g]));
