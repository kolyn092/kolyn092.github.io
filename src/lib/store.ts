import { useSyncExternalStore } from 'react';
import type { FetchedCharacter } from './api';
import { GOLD_CHARACTERS, bestPicks, recommend, type Mode, type RaidId } from './raids';
import { WEDNESDAY_TASKS, WEEKLY_TASKS, isCurrent, syncTasks, type Task } from './tasks';
import { dropExpired, periods, type Periods, type Reset } from './week';

export interface Character extends FetchedCharacter {
  /** 골드 획득 캐릭터(서버마다 6개) */
  gold: boolean;
  /** 골드 캐릭터가 아니어도 체크리스트에 표시 */
  tracked: boolean;
  manual?: boolean;
}

export type ListId = 'weekly' | 'wednesday';

export interface Data {
  characters: Character[];
  server: string;
  lastSearch: string;
  fetchedAt: number | null;
  mode: Mode;
  tasks: Record<ListId, Task[]>;
  /** 이미 보여 준 적이 있는 기본 항목. 새로 생긴 항목만 추가하려고 둔다. */
  known: string[];
  periods: Periods;
  /** 횟수. 레이드 항목은 받은 골드를 저장한다. */
  checks: Record<string, number>;
}

const KEY = 'loa-helper:v2';
const API_KEY = 'loa-helper:api-key';

export const DEFAULT_TASKS: Record<ListId, Task[]> = { weekly: WEEKLY_TASKS, wednesday: WEDNESDAY_TASKS };
const KNOWN = Object.values(DEFAULT_TASKS).flat().map((t) => t.id);

const initial = (): Data => ({
  characters: [], server: '', lastSearch: '', fetchedAt: null, mode: 'party',
  tasks: DEFAULT_TASKS, known: KNOWN,
  periods: periods(Date.now()), checks: {},
});

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 저장이 막힌 브라우저에서는 이번 방문 동안만 유지 */ } };

function load(): Data {
  try {
    const raw = read(KEY);
    if (raw) {
      const { week, ...s } = JSON.parse(raw) as Partial<Data> & { week?: number };
      const d = { ...initial(), ...s };
      // 첫 버전은 수요일 초기화 하나만 week로 저장했다.
      if (!s.periods && week !== undefined) d.periods = { ...d.periods, week };
      const sync = (l: ListId) => syncTasks(d.tasks[l], DEFAULT_TASKS[l], s.known);
      return { ...d, tasks: { weekly: sync('weekly'), wednesday: sync('wednesday') }, known: KNOWN };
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
export const listed = (d: Data) => rosterOf(d).filter((c) => c.gold || c.tracked);
export const charKey = (c: Character) => `${c.server}/${c.name}`;

/** 새로 불러온 목록에 기존 선택(골드, 표시, 직접 적은 전투력)을 이어 붙인다. */
export function mergeRoster(old: Character[], fetched: FetchedCharacter[]): Character[] {
  const prev = new Map(old.map((c) => [charKey(c), c]));
  const next: Character[] = fetched.map((f) => {
    const p = prev.get(`${f.server}/${f.name}`);
    return { ...f, power: f.power ?? p?.power ?? null, gold: p?.gold ?? false, tracked: p?.tracked ?? false };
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

/** 이번 주 레이드 계획: 이미 깬 레이드를 먼저 두고 남은 횟수를 추천으로 채운다. */
export function plan(d: Data, c: Character) {
  const all = bestPicks(c.power ?? 0, d.mode, c.gold).map((p) => ({ ...p, done: raidKey(c, p.tier.raid) in d.checks }));
  const done = all.filter((p) => p.done);
  return [...done, ...all.filter((p) => !p.done)].slice(0, Math.max(done.length, recommend(c.power ?? 0, d.mode, c.gold).length));
}

export const taskKey = (d: Data, list: ListId, t: Task, c?: Character) =>
  `${list}${t.reset && t.reset !== 'week' ? `@${t.reset}` : ''}|${c ? charKey(c) : d.server}|${t.id}`;
export const tasksOf = (d: Data, list: ListId) => d.tasks[list].filter((t) => isCurrent(t, Date.now()));

/** 아직 체크하지 않은 주간 항목 이름. 캐릭터 항목은 남은 개수를 붙인다. */
export function weeklyLeft(d: Data): string[] {
  const chars = listed(d);
  const undone = (t: Task, c?: Character) => (d.checks[taskKey(d, 'weekly', t, c)] ?? 0) < t.count;
  const raids = chars.flatMap((c) => plan(d, c)).filter((p) => !p.done).length;
  const tasks = tasksOf(d, 'weekly').flatMap((t) => {
    if (t.scope === 'roster') return undone(t) ? [t.label] : [];
    const n = chars.filter((c) => undone(t, c)).length;
    return n ? [`${t.label} ${n}캐릭터`] : [];
  });
  return raids ? [`레이드 ${raids}회`, ...tasks] : tasks;
}

export const setCheck = (key: string, value: number | null) => update((d) => {
  const checks = { ...d.checks };
  if (value === null || value === 0) delete checks[key];
  else checks[key] = value;
  return { ...d, checks };
});

export const patchCharacter = (key: string, patch: Partial<Character>) =>
  update((d) => ({ ...d, characters: d.characters.map((c) => (charKey(c) === key ? { ...c, ...patch } : c)) }));
