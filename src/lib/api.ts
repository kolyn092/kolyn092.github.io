const BASE = 'https://developer-lostark.game.onstove.com';

export interface FetchedCharacter {
  name: string;
  server: string;
  cls: string;
  itemLevel: number;
  power: number | null;
}

export class ApiError extends Error {}

export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

export async function call<T>(path: string, key: string): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(BASE + path, { headers: { accept: 'application/json', authorization: `bearer ${key}` } });
  } catch {
    throw new ApiError('로스트아크 API에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 불러오세요.');
  }
  if (res.status === 401 || res.status === 403) throw new ApiError('API 키가 올바르지 않습니다. 키를 다시 붙여 넣으세요.');
  if (res.status === 429) throw new ApiError('1분에 보낼 수 있는 요청 수를 넘었습니다. 1분 뒤에 다시 불러오세요.');
  if (res.status === 503) throw new ApiError('로스트아크가 점검 중입니다. 점검이 끝나면 다시 불러오세요.');
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(`로스트아크 API가 오류를 돌려줬습니다 (${res.status}). 잠시 뒤 다시 불러오세요.`);
  return (await res.json()) as T | null;
}

type Raw = Record<string, unknown>;

/** 키를 'bearer xxx' 형태로 붙여 넣어도 동작하게 한다. */
export const cleanKey = (raw: string) => raw.replace(/^\s*bearer\s+/i, '').replace(/\s+/g, '');

/** 분당 100회 제한 안에 들도록 아이템 레벨이 높은 순으로 이만큼만 전투력을 조회한다. */
const MAX_PROFILES = 80;

export async function fetchRoster(name: string, key: string, onProgress?: (done: number, total: number) => void) {
  const siblings = await call<Raw[]>(`/characters/${encodeURIComponent(name)}/siblings`, key);
  if (!siblings?.length) throw new ApiError(`'${name}' 캐릭터를 찾지 못했습니다. 캐릭터명을 확인하세요.`);

  const list: FetchedCharacter[] = siblings
    .map((s) => ({
      name: String(s.CharacterName),
      server: String(s.ServerName ?? ''),
      cls: String(s.CharacterClassName ?? ''),
      itemLevel: num(s.ItemAvgLevel ?? s.ItemMaxLevel) ?? 0,
      power: num(s.CombatPower),
    }))
    .sort((a, b) => b.itemLevel - a.itemLevel);

  // 전투력은 캐릭터별 프로필에만 있다.
  const queue = list.filter((c) => c.power === null).slice(0, MAX_PROFILES);
  const total = queue.length;
  let done = 0;
  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const p = await call<Raw>(`/armories/characters/${encodeURIComponent(c.name)}/profiles`, key);
      c.power = num(p?.CombatPower);
      onProgress?.(++done, total);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  const server = list.find((c) => c.name.toLowerCase() === name.toLowerCase())?.server ?? list[0].server;
  return { list, server };
}
