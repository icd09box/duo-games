// 게임마다 참고한 방송 게임(출처). 이름·화면·세부 규칙은 2인용에 맞게 새로 만들었다.
// show: 프로그램, seasons: 나온 시즌, name: 방송 속 게임 이름, when: 어떤 판에서 나왔는지(알려진 것만)
const G = '더 지니어스', D = '데블스 플랜';
export const ORIGINS = {
  tiles: { show: G, seasons: '시즌2·4', name: '흑과 백', when: '데스매치' },
  bid99: { show: G, seasons: '시즌3', name: '흑과 백 2', when: '데스매치' },
  tilebet: { show: G, seasons: '시즌3', name: '베팅 흑과 백', when: '데스매치' },
  indian: { show: G, seasons: '시즌1·4', name: '인디언 포커', when: '데스매치' },
  holdem: { show: G, seasons: '시즌2', name: '인디언 홀덤', when: '데스매치·결승' },
  twoface: { show: G, seasons: '시즌3·4', name: '양면 포커', when: '데스매치' },
  bigsmall: { show: D, seasons: '시즌2', name: '빅 스몰', when: '결승' },
  cups: { show: D, seasons: '시즌3', name: '그라데이션', when: '감옥 매치' },
  morris: { show: D, seasons: '시즌1', name: '나인 멘스 모리스', when: '결승' },
  tiger: { show: D, seasons: '시즌2', name: '바그 찰', when: '결승' },
  janggi12: { show: G, seasons: '시즌3·4', name: '십이장기', when: '데스매치·결승' },
  walls: { show: D, seasons: '시즌2·3', name: '벽 바둑(Wall Go)', when: '감옥 매치' },
  blindomok: { show: D, seasons: '시즌1', name: '블라인드 오목', when: '비밀의 방' },
  bidomok: { show: D, seasons: '시즌3', name: '포인트 오목', when: '탈락 매치' },
  rail: { show: G, seasons: '시즌3·4', name: '모노레일', when: '데스매치' },
  link: { show: D, seasons: '시즌3', name: '컬러 링크', when: '결승' },
  liar: { show: G, seasons: '시즌2', name: '진실 탐지기', when: '결승' },
  truth: { show: D, seasons: '시즌2', name: '질문과 진실', when: '결승' },
  signal: { show: D, seasons: '시즌3', name: '수식 신호등', when: '결승' },
  maze: { show: G, seasons: '시즌3', name: '기억의 미로', when: '데스매치' },
  samenum: { show: G, seasons: '시즌3·4', name: '같은 숫자 찾기', when: '데스매치·결승' },
  hexagon: { show: D, seasons: '시즌1', name: '헥사곤', when: '결승' },
  pyramid: { show: D, seasons: '시즌2', name: '수식 피라미드', when: '감옥 매치' },
  gyulhap: { show: G, seasons: '시즌1·2·4', name: '결! 합!', when: '결승·데스매치' },
  pairs: { show: G, seasons: '시즌1·2·4', name: '같은 그림 찾기', when: '데스매치' },
  // 4차: 방송에선 구경꾼·팀원이 있어야 했거나 시판 보드게임과 비슷해서, 둘이 하게 규칙을 바꾼 것
  laser: { show: G, seasons: '시즌2', name: '레이저 체스', when: '데스매치' },
  cardjang: { show: D, seasons: '시즌3', name: '카드 장기', when: '결승' },
  yut: { show: G, seasons: '시즌1·4', name: '전략 윷놀이', when: '데스매치' },
  sunmoon: { show: G, seasons: '시즌2', name: '해, 달, 별', when: '데스매치' },
  quattro: { show: G, seasons: '시즌2·4', name: '콰트로', when: '데스매치·결승' },
};
/** 카드에 쓰는 짧은 출처: "지니어스 2·4 · 흑과 백" */
export const originShort = id => { const o = ORIGINS[id]; return o ? `${o.show.replace('더 ', '')} ${o.seasons.replace('시즌', '')} · ${o.name}` : ''; };
/** 마우스를 올리면 보이는 출처: "더 지니어스 시즌2·4 〈흑과 백〉" */
export const originTitle = id => { const o = ORIGINS[id]; return o ? `${o.show} ${o.seasons} 〈${o.name}〉` : ''; };
/** 규칙 창에 쓰는 긴 출처 */
export const originLong = id => { const o = ORIGINS[id]; return o ? `출처: ${o.show} ${o.seasons} ${o.when} 〈${o.name}〉을 참고해 2인용으로 다시 만든 게임이에요.` : ''; };
