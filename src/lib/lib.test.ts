import { guideOf, searchLinks } from './guide';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { advise, setTable, Solver, type GemState, type Goal } from './gem';
import { bestPicks, nextTier, recommend, keepDone } from './raids';
import { dropExpired, nextReset, periods, weekIndex } from './week';
import { DEFAULT_TASKS, isCurrent, syncTasks } from './tasks';
import { options, plain, sumOptions, toSpec, tooltip } from './spec';
import { cleanKey, fetchRoster } from './api';

const goal = (g: Partial<Goal>): Goal => ({ will: 1, point: 1, core: 2, total: 4, useful: 0, ...g });
const hero = (o: Partial<GemState> = {}): GemState => ({ lv: [1, 1, 1, 1], useful: [false, false], left: 9, rerolls: 2, cost: 0, ...o });

describe('젬 가공', () => {
  it('네 개 묶음의 확률 합은 1, 주변 확률 합은 4', () => {
    const t = setTable([11.65, 4.4, 1.75, 0.45, 3, 3.25, 3.25, 1.75]);
    expect(t.prob.reduce((a, b) => a + b)).toBeCloseTo(1, 10);
    expect(t.marginal.reduce((a, b) => a + b)).toBeCloseTo(4, 10);
  });

  it('영웅 젬 처음 상태의 확률이 공개 계산기(4/4 약 32%, 5/5 약 11%)와 맞는다', () => {
    const p44 = new Solver(goal({ will: 4, point: 4 })).value(hero(), true);
    const p55 = new Solver(goal({ will: 5, point: 5 })).value(hero(), true);
    expect(p44).toBeCloseTo(0.32, 1.5);
    expect(p55).toBeCloseTo(0.11, 1.5);
  });

  it('마지막 1회는 직접 계산과 같다', () => {
    const s = hero({ lv: [4, 5, 1, 1], left: 1, rerolls: 0 });
    const a = advise(s, [{ k: 'stat', stat: 0, d: 1 }, { k: 'stat', stat: 2, d: 1 }, { k: 'hold' }, { k: 'stat', stat: 1, d: -1 }], goal({ will: 5, point: 5 }), '영웅');
    expect(a.process).toBe(0.25);
    expect(a.best).toBe('process');
  });

  it('쓸모없는 항목만 뜨면 다시 보고, 목표를 이뤘으면 멈춘다', () => {
    const bad = [{ k: 'hold' }, { k: 'stat', stat: 0, d: -1 }, { k: 'stat', stat: 1, d: -1 }, { k: 'change', which: 0 }] as const;
    expect(advise(hero({ lv: [4, 4, 2, 2], left: 1, rerolls: 1 }), [...bad], goal({ core: 9 }), '영웅').best).toBe('reroll');
    expect(advise(hero({ lv: [5, 4, 2, 2], left: 1, rerolls: 1 }), [...bad], goal({ core: 9 }), '영웅').best).toBe('finish');
  });

  it('첫 가공 전에는 다른 항목 보기를 권하지 않는다', () => {
    expect(advise(hero(), [{ k: 'hold' }, { k: 'cost', d: 1 }, { k: 'change', which: 0 }, { k: 'change', which: 1 }], goal({ total: 16 }), '영웅').reroll).toBeNull();
  });
});

describe('레이드 추천', () => {
  it('기사 예시: 전투력 4,000이면 벨가르딘 하드와 성당 마스터', () => {
    expect(recommend(4000, 'party', true).map((p) => [p.tier.raid, p.tier.level])).toEqual([['belgardin', '하드'], ['cathedral', '마스터']]);
  });
  it('골드 캐릭터가 아니면 귀속 골드가 많은 동료 모드를 고른다', () => {
    const p = recommend(5700, 'party', false);
    expect(p[0]).toMatchObject({ gold: 62000, mode: 'solo', tradable: 0 });
  });
  it('동료 모드에서는 나이트메어를 권하지 않는다', () => {
    expect(bestPicks(9999, 'solo', true).some((p) => p.tier.level === '나이트메어')).toBe(false);
  });
  it('파티 모드에서 골드가 같으면 파티로 표시한다', () => {
    expect(recommend(4000, 'party', true).every((p) => p.mode === 'party')).toBe(true);
  });
  it('골드가 같으면 거래 가능 골드가 많은 레이드를 고른다', () => {
    // 전투력 5,000: 세르카 마스터, 벨가르딘 하드, 성당 마스터가 모두 50,000G이고 성당만 전액 귀속
    for (const [mode, gold] of [['party', true], ['solo', true], ['party', false], ['solo', false]] as const)
      expect(recommend(5000, mode, gold).map((p) => p.tier.raid).sort()).toEqual(['belgardin', 'serka']);
  });
  it('체크해도 레이드 순서가 바뀌지 않는다', () => {
    const week = (...done: string[]) => keepDone(['a', 'b', 'c'].map((id) => ({ id, done: done.includes(id) })), 2).map((p) => p.id).join('');
    expect([week(), week('a'), week('b'), week('a', 'b')]).toEqual(['ab', 'ab', 'ab', 'ab']);
    expect([week('c'), week('a', 'b', 'c')]).toEqual(['ac', 'abc']);
  });
  it('경계값과 다음 난이도', () => {
    expect(recommend(999, 'party', true)).toEqual([]);
    expect(recommend(1000, 'party', true)).toHaveLength(1);
    expect(nextTier(3400, 'party')?.power).toBe(3900);
    expect(nextTier(9000, 'party')).toBeNull();
  });
});

describe('주간 초기화', () => {
  it('수요일 오전 6시(KST)에 바뀐다', () => {
    const before = Date.parse('2026-12-30T05:59:59+09:00');
    const at = Date.parse('2026-12-30T06:00:00+09:00');
    expect(weekIndex(at)).toBe(weekIndex(before) + 1);
    expect(nextReset(before)).toBe(at);
    expect(weekIndex(Date.parse('2027-01-06T05:59:00+09:00'))).toBe(weekIndex(at));
  });
});

describe('항목별 초기화', () => {
  const at = (s: string) => periods(Date.parse(`${s}+09:00`));
  it.each([
    ['day', '2026-12-31T06:00:00', '2027-01-01T05:59:59', '2027-01-01T06:00:00'],
    ['monday', '2026-12-28T00:00:00', '2027-01-03T23:59:59', '2027-01-04T00:00:00'],
    ['guild', '2026-12-30T02:00:00', '2027-01-06T01:59:59', '2027-01-06T02:00:00'],
    ['month', '2026-12-01T00:00:00', '2026-12-31T23:59:59', '2027-01-01T00:00:00'],
  ] as const)('%s', (r, start, last, next) => {
    expect(at(last)[r]).toBe(at(start)[r]);
    expect(at(next)[r]).toBe(at(start)[r] + 1);
  });
  it('기간이 바뀐 종류만 비운다', () => {
    const checks = { 'weekly|s|mail': 1, 'raid|s/a|serka': 50000, 'weekly@monday|s|shop-loa': 1, 'weekly@month|s|p': 1 };
    expect(Object.keys(dropExpired(checks, at('2027-01-03T12:00:00'), at('2027-01-04T12:00:00')))).toEqual(['weekly|s|mail', 'raid|s/a|serka', 'weekly@month|s|p']);
    expect(Object.keys(dropExpired(checks, at('2027-01-05T12:00:00'), at('2027-01-06T12:00:00')))).toEqual(['weekly@monday|s|shop-loa', 'weekly@month|s|p']);
  });
});

describe('기본 항목 갱신', () => {
  it('새 항목은 넣고, 지운 항목은 되살리지 않고, 직접 추가한 항목은 남긴다', () => {
    const mine = { id: 'my-1', label: '내 일', scope: 'roster', count: 1 } as const;
    const old = [{ id: 'mail', label: '옛 이름', scope: 'roster', count: 1 } as const, mine];
    const r = syncTasks(old, DEFAULT_TASKS);
    expect(r.find((t) => t.id === 'mail')?.label).toBe('낙원 증명 랭킹 보상 우편 받기');
    expect(r.some((t) => t.id === 'toypia-game')).toBe(true);
    expect(r.some((t) => t.id === 'shop-peyto')).toBe(false);
    expect(r.at(-1)).toEqual(mine);
    expect(syncTasks([], DEFAULT_TASKS, DEFAULT_TASKS.map((t) => t.id))).toEqual([]);
  });
  it('id가 겹치지 않고 끝난 이벤트는 숨긴다', () => {
    const all = DEFAULT_TASKS;
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    const drops = all.find((t) => t.id === 'drops')!;
    expect(isCurrent(drops, Date.parse('2027-01-05T00:00:00+09:00'))).toBe(true);
    expect(isCurrent(drops, Date.parse('2027-01-06T06:00:00+09:00'))).toBe(false);
  });
});

describe('API', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('키 앞뒤 정리', () => expect(cleanKey(' bearer abc.def\n')).toBe('abc.def'));
  it('원정대와 프로필을 합친다', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const u = decodeURIComponent(url);
      const body = u.endsWith('/siblings')
        ? [{ CharacterName: '나', ServerName: '루페온', CharacterClassName: '바드', ItemAvgLevel: '1,740.00' }, { CharacterName: '너', ServerName: '카단', CharacterClassName: '도화가', ItemAvgLevel: '1,750.00' }]
        : u.includes('/나/') ? { CombatPower: '4,012.33' } : null;
      return new Response(JSON.stringify(body));
    });
    const r = await fetchRoster('나', 'k');
    expect(r.server).toBe('루페온');
    expect(r.list.map((c) => [c.name, c.power])).toEqual([['너', null], ['나', 4012.33]]);
  });
  it('없는 캐릭터와 잘못된 키', async () => {
    vi.stubGlobal('fetch', async () => new Response('null'));
    await expect(fetchRoster('x', 'k')).rejects.toThrow('찾지 못했습니다');
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }));
    await expect(fetchRoster('x', 'k')).rejects.toThrow('API 키');
  });
});

describe('캐릭터 스펙', () => {
  const tip = JSON.stringify({
    Element_000: { type: 'NameTagBox', value: '<P>이름</P>' },
    Element_001: { type: 'ItemTitle', value: { leftStr0: '<FONT>고대 무기</FONT>', leftStr2: '<FONT>아이템 레벨 1,805</FONT>', slotData: { iconPath: 'https://x/가.png' } } },
    Element_002: { type: 'ItemPartBox', value: { Element_000: '<FONT>기본 효과</FONT>', Element_001: '무기 공격력 +1<BR>힘 +2' } },
    Element_003: null,
  });
  it('툴팁을 글자만 남겨 묶는다', () => {
    expect(tooltip(tip)).toEqual([{ title: '', lines: ['고대 무기', '아이템 레벨 1,805'] }, { title: '기본 효과', lines: ['무기 공격력 +1', '힘 +2'] }]);
    expect(tooltip('<b>공격력</b> 증가')).toEqual([{ title: '', lines: ['공격력 증가'] }]);
    expect([tooltip(null), tooltip('{}'), tooltip('null')]).toEqual([[], [], []]);
    expect(plain('&lt;img&gt;<img src=x onerror=1>')).toBe('<img>');
  });
  it('공식 문서 V11 필드를 읽는다', () => {
    const s = toSpec({
      ArmoryProfile: { CharacterName: '나', CombatPower: '13,890.95', TownLevel: 70, TownName: '섬' },
      ArmoryEquipment: [{ Type: '무기', Name: '검', Grade: '고대', EnhanceLevel: 5, EnchantLevel: 11, Tooltip: tip }],
      ArmorySkills: [
        { Name: '베기', Level: 14, Tripods: [{ Name: '강타', IsSelected: true }, { Name: '회피', IsSelected: false }], DamageGem: { Name: '보석', Level: 'Lv.12', Grade: '고대', Icon: 'https://x/g.png' }, HasteGem: null },
        { Name: '안 씀', Level: 1, Tripods: null, DamageGem: null, HasteGem: null },
      ],
      ArkPassive: { Title: '직업', Styles: [{ Name: '가', IsLearned: true }, { Name: '나', IsLearned: false }], Stats: [{ Name: '치명', Point: 16 }] },
    })!;
    expect(s).toMatchObject({ power: '13,890.95', town: '섬 Lv.70', styles: [{ name: '가', icon: '' }], arkStats: [{ name: '치명', point: 16 }], engravings: [], grid: [] });
    expect(s.gear[0]).toMatchObject({ itemLevel: '1,805', enhance: 5, enchant: 11 });
    expect(s.gems).toEqual([{ kind: '피해', level: 12, grade: '고대', skill: '베기', icon: 'https://x/g.png' }]);
    expect(s.skills).toEqual([{ name: '베기', icon: '', level: 14, type: '', tripods: [{ name: '강타', icon: '', tier: 0, slot: 0, text: '' }], detail: [] }]);
  });
  it('글자색으로 옵션 등급을 읽고 같은 옵션을 더한다', () => {
    const t = JSON.stringify({
      Element_005: { type: 'ItemPartBox', value: { Element_000: '마력 주입 효과', Element_001: "기본 공격력 +0.78%<BR><FONT COLOR='#CE43FC'>스킬 위력 +0.92%</FONT><BR><FONT COLOR='#FE9600'>스킬 위력 +1.25%</FONT><BR><FONT COLOR='#91FE02'>힘 / 민첩 / 지능 +8,000</FONT>" } },
      Element_006: { type: 'ItemPartBox', value: { Element_000: '연마 1단계', Element_001: "무기 공격력 <FONT color='fe9600'>+0.30%</FONT>" } },
    });
    const o = options(t);
    expect(o.infused.map((x) => [x.name, x.value, x.percent, x.rank])).toEqual([['스킬 위력', 0.92, true, '상'], ['스킬 위력', 1.25, true, '최상'], ['힘 / 민첩 / 지능', 8000, false, '하']]);
    expect(o.polished).toEqual([{ name: '무기 공격력', value: 0.3, percent: true, rank: '최상' }]);
    const s = toSpec({ ArmoryProfile: { CharacterName: '나' }, ArmoryEquipment: [{ Type: '목걸이', Tooltip: t }, { Type: '반지', Tooltip: '깨진 값' }] })!;
    expect(s.gear.map((x) => x.polish)).toEqual([1, null]);
    expect(sumOptions(s.gear)[0]).toEqual({ name: '스킬 위력', value: 2.17, percent: true });
  });
  it('수집품과 성향을 읽는다', () => {
    const s = toSpec({
      ArmoryProfile: { CharacterName: '나', Tendencies: [{ Type: '지성', Point: 700, MaxPoint: 1000 }] },
      Collectibles: [{ Type: '섬의 마음', Icon: 'https://x/i.png', Point: 1, MaxPoint: 2, CollectiblePoints: [{ PointName: '하모니 섬의 마음\r\n', Point: 1, MaxPoint: 1 }, { PointName: '두키 섬의 마음', Point: 0, MaxPoint: 1 }] }],
    })!;
    expect(s.collectibles).toEqual([{ name: '섬의 마음', icon: 'https://x/i.png', point: 1, max: 2, parts: [{ name: '하모니 섬의 마음', point: 1, max: 1 }, { name: '두키 섬의 마음', point: 0, max: 1 }] }]);
    expect(s.tendencies).toEqual([{ name: '지성', point: 700, max: 1000 }]);
  });
  it('비어 있는 응답을 견딘다', () => {
    expect(toSpec({ ArmoryProfile: null })).toBeNull();
    expect(toSpec({ ArmoryProfile: { CharacterName: '나' }, ArmoryEquipment: null, ArkGrid: null })?.gear).toEqual([]);
  });
});

describe('수집품 공략', () => {
  it('이름 표기가 달라도 획득 방법을 찾는다', () => {
    expect(guideOf('섬의 마음', '갈망의 섬의 마음').how).toContain('세티노');
    expect(guideOf('섬의 마음', '두키 섬의 마음').how).toContain('두키 왕');
    expect(guideOf('항해 모험물', '모험물 : 유령 가오리').how).toContain('난파선');
    expect(guideOf('항해 모험물', '모험물 : 크레바스').how).toContain('샐리');
    expect(guideOf('거인의 심장', '열네 번째 거인의 심장').how).toContain('니나브');
    expect(guideOf('위대한 미술품', '위대한 미술품 #58').how).toContain('35층');
    expect(guideOf('생명의 숨결', '블랙킵 생명의 숨결#2').how).toContain('히든');
    expect(guideOf('모코코 씨앗', '욘').sources[0]?.url).toContain('138849');
  });
  it('자료가 없으면 지어내지 않고 검색만 준다', () => {
    expect(guideOf('섬의 마음', '우르누잔의 섬의 마음')).toEqual({ how: null, sources: [] });
    expect(guideOf('위대한 미술품', '위대한 미술품 #60').how).toBeNull();
    expect(searchLinks('모코코 씨앗', '욘')[0]?.url).toContain(encodeURIComponent('욘 모코코 씨앗'));
  });
});
