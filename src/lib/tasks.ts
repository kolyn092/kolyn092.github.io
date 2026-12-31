export interface Task {
  id: string;
  label: string;
  hint?: string;
  scope: 'char' | 'roster';
  count: number;
}

// 2026-12-30 패치 기준. 출처: mokoko.co.kr/guide/homework, 인벤 '로요일 주간교환 리스트'(팁게 99606)
export const WEEKLY_TASKS: Task[] = [
  { id: 'frontier', label: '가디언 프론티어', hint: '이번 주 최고 단계로 보상', scope: 'char', count: 1 },
  { id: 'heaven', label: '낙원 천상', scope: 'char', count: 1 },
  { id: 'worldboss', label: '월드 보스', hint: '화·금·일 오전 11시 ~ 다음 날 오전 2시, 매시간', scope: 'roster', count: 1 },
  { id: 'proof', label: '낙원 증명', hint: '참여해야 다음 주 지옥 열쇠를 받음', scope: 'roster', count: 1 },
  { id: 'aldebaran', label: '알데바란 모험 상단', hint: '두키 포인트 1,000', scope: 'roster', count: 1 },
  { id: 'compass', label: '황금 나침반 미션', hint: '이번 주에 채우면 다음 주에 보상', scope: 'roster', count: 1 },
];

export const WEDNESDAY_TASKS: Task[] = [
  { id: 'compass-char', label: '황금 나침반 보상 고르기', hint: '캐릭터마다 1종. 이번 주에 안 고르면 사라짐', scope: 'char', count: 1 },
  { id: 'guild', label: '길드 활동 보상 받기', hint: '지난주 활동 포인트 100점 이상', scope: 'char', count: 1 },
  { id: 'compass-roster', label: '황금 나침반 원정대 보상 고르기', hint: '원정대에서 1종', scope: 'roster', count: 1 },
  { id: 'mail', label: '낙원 증명 랭킹 보상 우편 받기', scope: 'roster', count: 1 },
  { id: 'shop-growth', label: '성장 재료 교환', hint: '고대 조율석: 무기 5, 방어구 15, 보구 5, 장신구 15', scope: 'roster', count: 1 },
  { id: 'shop-paradise', label: '낙원 상점', hint: '천상 도전 횟수 +1', scope: 'roster', count: 1 },
  { id: 'shop-medal', label: '성장 지원 상점', hint: '클리어 메달로 파괴석·수호석·융화 재료', scope: 'roster', count: 1 },
  { id: 'shop-estate', label: '영지 인장 상점', hint: '영겁의 정수, 카드 팩, 부활의 깃털, 펫 성장의 증표', scope: 'roster', count: 1 },
  { id: 'shop-peyto', label: '페이토 멤버스 상점', hint: '마력핵·조율석·실링 상자', scope: 'roster', count: 1 },
  { id: 'shop-fishing', label: '바다 낚시 상점', hint: '견습 낚시꾼의 미끼 상자 5개', scope: 'roster', count: 1 },
  { id: 'shop-companion', label: '동료 원정대 상점', hint: '주간 제한 각성의 비약', scope: 'roster', count: 1 },
];
