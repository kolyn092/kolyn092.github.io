import type { Reset } from './week';

export interface Task {
  id: string;
  label: string;
  hint?: string;
  scope: 'char' | 'roster';
  count: number;
  /** 화면에서 묶는 제목 */
  group?: string;
  /** 비워지는 때. 없으면 수요일 오전 6시 */
  reset?: Reset;
  /** 이 시각이 지나면 보이지 않는다 */
  until?: string;
}

const BEFORE = '초기화 전에 끝내기';
const SHOP = '매주 사고 교환하기';
const REWARD = '지난주 보상 받기';
const DAILY = '매일';

// 2026-12-30 패치 기준. 출처: mokoko.co.kr/guide/homework, 인벤 '로요일 주간교환 리스트'(팁게 99606),
// 킹순이 '2부 매주 해야 하는 거 & 사야 하는 거'(youtube QZShX7s_Dlg),
// 로스트아크 샵 초기화는 공식 공지 13625, 드롭스 기간은 공식 이벤트 목록
export const DEFAULT_TASKS: Task[] = [
  { id: 'frontier', label: '가디언 프론티어', hint: '이번 주 최고 단계로 보상', scope: 'char', count: 1 },
  { id: 'heaven', label: '낙원 천상', scope: 'char', count: 1 },
  { id: 'worldboss', group: BEFORE, label: '월드 보스 에온', hint: '화·금·일 오전 11시 ~ 다음 날 오전 2시, 매시간. 들어가면 바로 횟수가 줄어드니 본캐로', scope: 'roster', count: 1 },
  { id: 'proof', group: BEFORE, label: '낙원 증명', hint: '랭킹 기록을 남겨야 다음 주 지옥 열쇠를 받음', scope: 'roster', count: 1 },
  { id: 'aldebaran', group: BEFORE, label: '알데바란 모험 상단', hint: '두키 포인트 1,000', scope: 'roster', count: 1 },
  { id: 'compass', group: BEFORE, label: '황금 나침반 미션', hint: '캐릭터 600점, 원정대 400점까지. 다음 주에 보상', scope: 'roster', count: 1 },
  { id: 'toypia-game', group: BEFORE, label: '토이피아 미니게임', hint: '주간 참가 보상 5회: 미스터리 구슬, 연극 무대 티켓', scope: 'roster', count: 1 },
  { id: 'toypia-stage', group: BEFORE, label: '로잘린의 연극 무대 응모', hint: '토이피아 11시 니시아, 전체 자동 선택', scope: 'roster', count: 1 },
  { id: 'toypia-chest', group: BEFORE, label: '토이피아 보물 상자 5개', scope: 'roster', count: 1 },
  { id: 'toypia-secret', group: BEFORE, label: '토이피아 비밀 상자', hint: '비밀번호는 매주 바뀜', scope: 'roster', count: 1 },
  { id: 'toypia-candy', group: BEFORE, label: '별사탕 무료 충전', hint: '1,000개 미만일 때 토이피아 후원에서 주 2회', scope: 'roster', count: 1 },
  { id: 'life', group: BEFORE, label: '생명의 기운 모두 쓰기', hint: '벌목·고고학 등. 번거로우면 영지 농장', scope: 'roster', count: 1 },
  { id: 'drops', group: BEFORE, label: '치지직 드롭스', hint: '1월 6일 오전 5시 59분까지. 보상 수령은 1월 24일까지', scope: 'roster', count: 1, until: '2027-01-06T05:59:00+09:00' },

  { id: 'guild-point', label: '길드 활동 100점 (수 오전 2시까지)', scope: 'char', count: 1, reset: 'guild' },
  { id: 'shop-medal', label: '성장 지원 상점', hint: '클리어 메달로 파괴석·수호석·융화 재료. 물물교환 탭도 확인', scope: 'char', count: 1 },
  { id: 'compass-char', label: '황금 나침반 보상 고르기', hint: '캐릭터마다 1종. 이번 주에 안 고르면 사라짐', scope: 'char', count: 1 },
  { id: 'guild', label: '길드 활동 보상 받기', hint: '지난주 활동 포인트 100점 이상', scope: 'char', count: 1 },

  { id: 'guild-attend', group: DAILY, label: '길드 출석', hint: '같은 길드 캐릭터는 한 번에 출석. 매일 오전 6시 초기화', scope: 'roster', count: 1, reset: 'day' },
  { id: 'island', group: DAILY, label: '모험 섬', hint: '매일 오전 6시 초기화', scope: 'roster', count: 1, reset: 'day' },
  { id: 'snow', group: DAILY, label: '눈꽃 축제 퀘스트 3개', hint: '페스티아 눈사람 3형제. 매일 오전 6시 초기화', scope: 'roster', count: 1, reset: 'day', until: '2027-03-17T06:00:00+09:00' },

  { id: 'shop-growth', group: SHOP, label: '성장 재료 교환', hint: '고대 조율석: 무기 5, 방어구 15 먼저. 여유 있으면 보구 5, 장신구 15', scope: 'roster', count: 1 },
  { id: 'shop-paradise', group: SHOP, label: '낙원 상점', hint: '천상 입장권 3,000골드. 낙원력이나 증명 랭킹이 필요할 때', scope: 'roster', count: 1 },
  { id: 'shop-estate', group: SHOP, label: '영지 인장 상점', hint: '무료 영지 활동 지원 상자 3개, 영겁의 정수, 카드 팩, 부활의 깃털, 펫 성장의 증표. 특수·펫 용품·꾸미기 탭도 확인', scope: 'roster', count: 1 },
  { id: 'shop-peyto', group: SHOP, label: '페이토 멤버스 상점', hint: '마력핵·조율석·실링 상자', scope: 'roster', count: 1 },
  { id: 'shop-fishing', group: SHOP, label: '바다 낚시 상점', hint: '미끼 탭에서 일반 미끼를 주간 한도까지(개당 1,000실링)', scope: 'roster', count: 1 },
  { id: 'shop-companion', group: SHOP, label: '동료 원정대 상점', hint: '주간 제한 각성의 비약. 가속칩은 물물교환', scope: 'roster', count: 1 },
  { id: 'shop-loa', group: SHOP, label: '로스트아크 샵', hint: '마력 제어기 2종, 중급 생명의 기운 물약. 월요일 0시 초기화', scope: 'roster', count: 1, reset: 'monday' },
  { id: 'shop-prestige', group: SHOP, label: '프레스티지 상점 주간', hint: '장신구 마력 제어기(실버 이상). 월요일 0시 초기화', scope: 'roster', count: 1, reset: 'monday' },
  { id: 'shop-prestige-month', group: SHOP, label: '프레스티지 상점 월간', hint: '보구 마력 제어기(골드 이상), 제어기 패키지(플래티넘 이상). 매월 1일 0시 초기화', scope: 'roster', count: 1, reset: 'month' },

  { id: 'compass-roster', group: REWARD, label: '황금 나침반 원정대 보상 고르기', hint: '원정대에서 1종. 가장 키우는 캐릭터로', scope: 'roster', count: 1 },
  { id: 'mail', group: REWARD, label: '낙원 증명 랭킹 보상 우편 받기', scope: 'roster', count: 1 },
];

/** 기본 항목 목록을 저장하지 않던 첫 버전에 있던 항목 */
const FIRST_IDS = ['frontier', 'heaven', 'worldboss', 'proof', 'aldebaran', 'compass', 'compass-char', 'guild', 'compass-roster', 'mail',
  'shop-growth', 'shop-paradise', 'shop-medal', 'shop-estate', 'shop-peyto', 'shop-fishing', 'shop-companion'];

/** 저장된 목록에 새 기본 항목과 바뀐 설명을 반영한다. 지운 항목은 되살리지 않고 직접 추가한 항목은 남긴다. */
export function syncTasks(stored: Task[], defaults: Task[], known: string[] = FIRST_IDS): Task[] {
  const kept = new Set(stored.map((t) => t.id));
  return [...defaults.filter((t) => kept.has(t.id) || !known.includes(t.id)), ...stored.filter((t) => t.id.startsWith('my-'))];
}

export const isCurrent = (t: Task, now: number) => !t.until || now < Date.parse(t.until);
