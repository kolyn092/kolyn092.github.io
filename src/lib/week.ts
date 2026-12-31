const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// 1970-01-01은 목요일. 수요일 06:00 KST(= 화요일 21:00 UTC)에 주가 바뀐다.
const SHIFT = 3 * HOUR + DAY;

export const weekIndex = (now: number) => Math.floor((now + SHIFT) / (7 * DAY));
export const nextReset = (now: number) => (weekIndex(now) + 1) * 7 * DAY - SHIFT;

export function untilReset(now: number): string {
  const min = Math.max(0, Math.floor((nextReset(now) - now) / 60_000));
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  if (d > 0) return `${d}일 ${h}시간`;
  return h > 0 ? `${h}시간 ${min % 60}분` : `${min}분`;
}
