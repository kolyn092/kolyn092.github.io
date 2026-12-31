import { useSyncExternalStore } from 'react';
import type { FetchedCharacter } from './api';
import { GOLD_CHARACTERS, bestPicks, keepDone, recommend, type Mode, type RaidId } from './raids';
import { DEFAULT_TASKS, syncTasks, type Task } from './tasks';
import { dropExpired, periods, type Periods, type Reset } from './week';

export interface Character extends FetchedCharacter {
  /** 골드 획득 캐릭터(서버마다 6개) */
  gold: boolean;
  /** 예전 버전의 '체크리스트에도 표시'. inChecklist를 고르기 전까지만 쓴다. */
  tracked: boolean;
  /** 원정대 화면에 표시. 고른 적이 없으면 표시한다. */
  inRoster?: boolean;
  /** 체크리스트에 표시. 고른 적이 없으면 골드 캐릭터만 표시한다. */
  inChecklist?: boolean;
  manual?: boolean;
}

export interface Data {
  characters: Character[];
  server: string;
  lastSearch: string;
  fetchedAt: number | null;
  mode: Mode;
  tasks: Task[];
  /** 이미 보여 준 적이 있는 기본 항목. 새로 생긴 항목만 추가하려고 둔다. */
  known: string[];
  periods: Periods;
  /** 횟수. 레이드 항목은 받은 골드를 저장한다. */
  checks: Record<string, number>;
  /** 찾는 중인 수집품. favKey로 만든 값 */
  favorites: string[];
}

const KEY = 'loa-helper:v3';
/** 주간과 로요일 목록이 나뉘어 있던 버전 */
const OLD_KEY = 'loa-helper:v2';
const API_KEY = 'loa-helper:api-key';

const KNOWN = DEFAULT_TASKS.map((t) => t.id);

const initial = (): Data => ({
  characters: [], server: '', lastSearch: '', fetchedAt: null, mode: 'party',
  tasks: DEFAULT_TASKS, known: KNOWN,
  periods: periods(Date.now()), checks: {}, favorites: [],
});

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 저장이 막힌 브라우저에서는 이번 방문 동안만 유지 */ } };

type Stored = Partial<Data> & { week?: number };

/** 두 목록을 하나로 합치고 체크 키의 목록 이름도 맞춘다. */
function mergeLists({ tasks, checks, ...s }: Omit<Stored, 'tasks'> & { tasks?: Record<'weekly' | 'wednesday', Task[]> }): Stored {
  return {
    ...s,
    ...(tasks && { tasks: [...tasks.weekly, ...tasks.wednesday] }),
    checks: Object.fromEntries(Object.entries(checks ?? {}).map(([k, v]) => [k.replace(/^wednesday(?=[@|])/, 'weekly'), v])),
  };
}

function load(): Data {
  try {
    const raw = read(KEY);
    const old = raw ? null : read(OLD_KEY);
    if (raw || old) {
      const { week, ...s }: Stored = raw ? JSON.parse(raw) : mergeLists(JSON.parse(old!));
      const d = { ...initial(), ...s };
      // 첫 버전은 수요일 초기화 하나만 week로 저장했다.
      if (!s.periods && week !== undefined) d.periods = { ...d.periods, week };
      return { ...d, tasks: syncTasks(d.tasks, DEFAULT_TASKS, s.known), known: KNOWN };
    }
  } catch { /* 깨진 데이터는 버린다 */ }
  return initial();
}

const rollover = (d: Data): Data => {
  const now = periods(Date.now());
  return (Object.keys(now) as Reset[]).every((r) => d.periods[r] === now[r]) ? d : { ...d, periods: now, checks: dropExpired(d.checks, d.periods, now) };
};

let data = rollover(load());
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function update(fn: (d: Data) => Data) {
  const next = fn(rollover(data));
  if (next === data) return;
  data = next;
  write(KEY, JSON.stringify(data));
  emit();
}
export const checkWeek = () => update((d) => d);

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useData = () => useSyncExternalStore(subscribe, () => data);

// 다른 탭에서 바꾼 내용을 따라간다.
window.addEventListener('storage', (e) => { if (e.key === KEY) { data = rollover(load()); emit(); } });

export const getApiKey = () => read(API_KEY) ?? '';
export const setApiKey = (k: string) => { if (k) write(API_KEY, k); else { try { localStorage.removeItem(API_KEY); } catch { /* 무시 */ } } };

export const rosterOf = (d: Data) => d.characters.filter((c) => c.server === d.server);
export const shownInRoster = (c: Character) => c.inRoster ?? true;
export const shownInChecklist = (c: Character) => c.inChecklist ?? (c.gold || c.tracked);
export const charKey = (c: Character) => `${c.server}/${c.name}`;

/** 새로 불러온 목록에 기존 선택(골드, 표시, 직접 적은 전투력)을 이어 붙인다. */
export function mergeRoster(old: Character[], fetched: FetchedCharacter[]): Character[] {
  const prev = new Map(old.map((c) => [charKey(c), c]));
  const next: Character[] = fetched.map((f) => {
    const p = prev.get(`${f.server}/${f.name}`);
    return { ...f, power: f.power ?? p?.power ?? null, gold: p?.gold ?? false, tracked: p?.tracked ?? false, inRoster: p?.inRoster, inChecklist: p?.inChecklist };
  });
  const names = new Set(next.map(charKey));
  next.push(...old.filter((c) => c.manual && !names.has(charKey(c))));
  // 처음 불러온 서버는 예상 골드가 높은 6캐릭터를 골드 캐릭터로 잡아 준다.
  for (const server of new Set(next.map((c) => c.server))) {
    const mine = next.filter((c) => c.server === server);
    if (mine.some((c) => c.gold)) continue;
    mine.filter((c) => (c.power ?? 0) > 0).sort((a, b) => (b.power ?? 0) - (a.power ?? 0)).slice(0, GOLD_CHARACTERS).forEach((c) => { c.gold = true; });
  }
  return next;
}

export const raidKey = (c: Character, raid: RaidId) => `raid|${charKey(c)}|${raid}`;

/** 이번 주 레이드 계획: 깬 레이드와, 남은 횟수만큼의 추천 */
export function plan(d: Data, c: Character) {
  const all = bestPicks(c.power ?? 0, d.mode, c.gold).map((p) => ({ ...p, done: raidKey(c, p.tier.raid) in d.checks }));
  return keepDone(all, recommend(c.power ?? 0, d.mode, c.gold).length);
}

export const taskKey = (d: Data, t: Task, c?: Character) =>
  `weekly${t.reset && t.reset !== 'week' ? `@${t.reset}` : ''}|${c ? charKey(c) : d.server}|${t.id}`;

export const setCheck = (key: string, value: number | null) => update((d) => {
  const checks = { ...d.checks };
  if (value === null || value === 0) delete checks[key];
  else checks[key] = value;
  return { ...d, checks };
});

export const favKey = (kind: string, name: string) => `${kind}|${name}`;
export const toggleFavorite = (key: string) =>
  update((d) => ({ ...d, favorites: d.favorites.includes(key) ? d.favorites.filter((k) => k !== key) : [...d.favorites, key] }));

export const patchCharacter = (key: string, patch: Partial<Character>) =>
  update((d) => ({ ...d, characters: d.characters.map((c) => (charKey(c) === key ? { ...c, ...patch } : c)) }));
