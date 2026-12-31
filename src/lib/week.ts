const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// 1970-01-01은 목요일. 수요일 06:00 KST(= 화요일 21:00 UTC)에 주가 바뀐다.
const SHIFT = 3 * HOUR + DAY;

export const weekIndex = (now: number) => Math.floor((now + SHIFT) / (7 * DAY));
export const nextReset = (now: number) => (weekIndex(now) + 1) * 7 * DAY - SHIFT;

export type Reset = 'week' | 'day' | 'monday' | 'guild' | 'month';
export type Periods = Record<Reset, number>;

/** 초기화 종류마다 지금이 몇 번째 기간인지. 값이 바뀌면 그 종류의 체크를 비운다. */
export function periods(now: number): Periods {
  const kst = new Date(now + 9 * HOUR);
  return {
    week: weekIndex(now),
    day: Math.floor((now + 3 * HOUR) / DAY), // 매일 06:00
    monday: Math.floor((now + 9 * HOUR + 3 * DAY) / (7 * DAY)), // 월요일 00:00
    guild: Math.floor((now + 7 * HOUR + DAY) / (7 * DAY)), // 수요일 02:00
    month: kst.getUTCFullYear() * 12 + kst.getUTCMonth(), // 매월 1일 00:00
  };
}

/** 체크 키는 `목록@초기화종류|...` 꼴이고, 종류가 없으면 수요일 초기화다. */
export function dropExpired(checks: Record<string, number>, from: Periods, to: Periods): Record<string, number> {
  return Object.fromEntries(Object.entries(checks).filter(([k]) => {
    const r = (/^[^|]*@(\w+)\|/.exec(k)?.[1] ?? 'week') as Reset;
    return from[r] === to[r];
  }));
}

export function untilReset(now: number): string {
  const min = Math.max(0, Math.floor((nextReset(now) - now) / 60_000));
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  if (d > 0) return `${d}일 ${h}시간`;
  return h > 0 ? `${h}시간 ${min % 60}분` : `${min}분`;
}
