// 2026-12-30 패치 기준. 입장은 최소 전투력으로만 판단한다.
// 출처: mokoko.co.kr/guide/gold, loagg.com/raid (두 표가 일치함을 확인)
export type Mode = 'party' | 'solo';
export type RaidId = 'belgardin' | 'serka' | 'cathedral';

export interface Tier {
  raid: RaidId;
  level: '노말' | '하드' | '마스터' | '나이트메어';
  power: number;
  gold: number;
  /** 파티 모드의 귀속 골드. null이면 파티 모드가 없다. */
  partyBound: number | null;
  /** 동료 모드가 있는지. 동료 모드 골드는 전액 귀속. */
  solo: boolean;
  more: number;
}

export const RAID_NAMES: Record<RaidId, string> = {
  belgardin: '벨가르딘',
  serka: '세르카',
  cathedral: '지평의 성당',
};

export const WEEKLY_RAIDS = 2;
export const GOLD_CHARACTERS = 6;

const t = (raid: RaidId, level: Tier['level'], power: number, gold: number, partyBound: number | null, solo: boolean, more: number): Tier =>
  ({ raid, level, power, gold, partyBound, solo, more });

export const TIERS: Tier[] = [
  t('belgardin', '나이트메어', 8800, 75000, 0, false, 24000),
  t('belgardin', '마스터', 5700, 62000, 15500, true, 19840),
  t('belgardin', '하드', 3400, 50000, 25000, true, 16000),
  t('belgardin', '노말', 2000, 40000, null, true, 12800),
  t('serka', '나이트메어', 6900, 64000, 16000, false, 20480),
  t('serka', '마스터', 4400, 50000, 25000, true, 16000),
  t('serka', '하드', 2650, 42000, 31500, true, 13440),
  t('serka', '노말', 1250, 30000, null, true, 9600),
  t('cathedral', '마스터', 3900, 50000, 50000, true, 16000),
  t('cathedral', '하드', 2350, 40000, 40000, true, 12800),
  t('cathedral', '노말', 1000, 30000, null, true, 9600),
];

export interface Pick {
  tier: Tier;
  mode: Mode;
  /** 이 캐릭터가 실제로 받는 골드 */
  gold: number;
  tradable: number;
}

/** 7번째 캐릭터부터는 귀속 골드만 받는다. */
function toPick(tier: Tier, mode: Mode, goldCharacter: boolean): Pick {
  const bound = mode === 'solo' ? tier.gold : tier.partyBound!;
  return { tier, mode, gold: goldCharacter ? tier.gold : bound, tradable: goldCharacter ? tier.gold - bound : 0 };
}

/** 레이드별로 이 전투력에서 골드를 가장 많이 받는 난이도. 골드가 같으면 거래 가능 골드가 많은 쪽. */
export function bestPicks(power: number, mode: Mode, goldCharacter: boolean): Pick[] {
  const best = new Map<RaidId, Pick>();
  for (const tier of TIERS) {
    if (power < tier.power) continue;
    const options: Pick[] = [];
    if (mode === 'party' && tier.partyBound !== null) options.push(toPick(tier, 'party', goldCharacter));
    if (tier.solo) options.push(toPick(tier, 'solo', goldCharacter));
    for (const o of options) {
      const cur = best.get(tier.raid);
      if (!cur || compare(o, cur) < 0) best.set(tier.raid, o);
    }
  }
  return [...best.values()].sort(compare);
}

/** 그 난이도를 골드 캐릭터가 파티로 깼을 때의 거래 가능 골드 */
const partyTradable = (t: Tier) => (t.partyBound === null ? 0 : t.gold - t.partyBound);

/** 골드 → 거래 가능 골드 순. 둘 다 같으면(동료 모드처럼 모두 귀속일 때) 거래 가능 골드가 많은 레이드를 앞에 둔다. */
const compare = (a: Pick, b: Pick) =>
  b.gold - a.gold || b.tradable - a.tradable || partyTradable(b.tier) - partyTradable(a.tier) || b.tier.power - a.tier.power;

export const recommend = (power: number, mode: Mode, goldCharacter: boolean) =>
  bestPicks(power, mode, goldCharacter).slice(0, WEEKLY_RAIDS);

/** 전투력을 올리면 다음으로 열리는 난이도 */
export function nextTier(power: number, mode: Mode): Tier | null {
  return TIERS.filter((x) => x.power > power && (mode === 'party' || x.solo)).sort((a, b) => a.power - b.power)[0] ?? null;
}

/** 깬 레이드는 모두 넣고 남은 자리를 앞에서부터 채운다. 체크해도 줄이 움직이지 않게 원래 순서를 지킨다. */
export function keepDone<T extends { done: boolean }>(all: T[], count: number): T[] {
  let room = count - all.filter((p) => p.done).length;
  return all.filter((p) => p.done || room-- > 0);
}
