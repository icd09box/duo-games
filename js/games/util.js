// 게임 규칙 모듈 공용 도구
export const OK = { ok: true };
export const err = error => ({ ok: false, error });
export const other = seat => 1 - seat;
export const isSeat = n => n === 0 || n === 1;
export const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
/** 짝수 = 검정, 홀수 = 흰색 */
export const tileColor = n => (n % 2 === 0 ? 'black' : 'white');
/** 남은 판을 다 이겨도 못 따라잡으면 끝 */
export const decided = (pts, left) => Math.abs(pts[0] - pts[1]) > left;
export const winnerByPoints = pts => (pts[0] === pts[1] ? -1 : pts[0] > pts[1] ? 0 : 1);
