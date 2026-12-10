// 게임 목록. 새 게임은 여기와 js/ui/games.js에 한 줄씩 더한다.
import tiles from './tiles.js';
import bid99 from './bid99.js';
import tilebet from './tilebet.js';
import indian from './indian.js';
import holdem from './holdem.js';
import twoface from './twoface.js';
import bigsmall from './bigsmall.js';
import cups from './cups.js';

export const GAME_LIST = [tiles, bid99, tilebet, indian, holdem, twoface, bigsmall, cups];
export const GAMES = Object.fromEntries(GAME_LIST.map(g => [g.id, g]));
