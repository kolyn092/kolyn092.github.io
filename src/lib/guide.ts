import { ART, BREATH, GIANT, ISLAND, MOKOKO, NUKMAN, ORB, ORPHEUS, SEA } from './guideData';

export interface Source { title: string; url: string; when: string }
export interface Guide { how: string | null; sources: Source[] }

const tip = (id: number, title: string, when: string): Source => ({ title, url: `https://lostark.game.onstove.com/Library/Tip/Views/${id}`, when });
const ALL = tip(133790, '수집형 포인트 획득처 총정리 (공식 공략게시판)', '2022년 5월');
const ISLES = tip(127721, '섬의 마음 공략 및 팁 (공식 공략게시판)', '2019년 3월');
const inven = (path: string, title: string, when: string): Source => ({ title: `${title} (인벤)`, url: `https://www.inven.co.kr/${path}`, when });
const NUK = [
  inven('board/lostark/4821/108232', '누크만의 환영석 정리본', '2025년 9월'),
  inven('webzine/news/?news=309869&site=lostark', '누크만의 환영석 공략', '2025년 9월'),
];
const ORBS = inven('webzine/news/?news=289742&site=lostark', '기억의 오르골 6개 추가', '2023년 10월');
const BREATHS: Source = { title: 'Where to find all 18 Breaths of Life (인벤 글로벌, 영어)', url: 'https://www.invenglobal.com/articles/30542/lost-ark-part-2-where-to-find-all-18-breaths-of-life', when: '2부' };

const squash = (s: string) => s.replace(/\s+/g, '');
/** "갈망의 섬의 마음", "두키 섬의 마음"에서 섬 이름만 남긴다. */
const island = (s: string) => squash(s).replace(/(의섬의마음|섬의마음)$/, '');
const ORDINAL = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두', '열세', '열네', '열다섯'];
const ordinal = (s: string) => ORDINAL.indexOf(s.split(' ')[0] ?? '');
const number = (s: string) => Number(/#(\d+)/.exec(s)?.[1] ?? 0);

/** 수집품 종류와 항목 이름으로 획득 방법을 찾는다. 자료가 없으면 how가 null이다. */
export function guideOf(kind: string, name: string): Guide {
  const found = (how: string | null | undefined, ...sources: Source[]): Guide => (how ? { how, sources } : { how: null, sources: [] });
  switch (squash(kind)) {
    case '섬의마음': return found(ISLAND[island(name)], ISLES);
    case '항해모험물': return found(SEA[squash(name).replace(/^모험물:/, '')], ALL);
    case '거인의심장': return found(GIANT[ordinal(name)], ALL);
    case '위대한미술품': return found(ART[number(name) - 1], ALL);
    case '오르페우스의별': return found(ORPHEUS[number(name) - 1], ALL);
    case '누크만의환영석': return found(NUKMAN[ordinal(name)], ...NUK);
    case '기억의오르골': return found(ORB[number(name)], ORBS);
    case '생명의숨결': return found(BREATH[squash(name).replace(/생명의숨결.*$/, '')], BREATHS);
    case '세계수의잎': return found(number(name) === 1 ? '생활 수집품 가이드 퀘스트를 완료합니다.' : '채집, 벌목, 채광, 수렵, 낚시, 고고학을 하면 낮은 확률로 나옵니다.', ALL);
    case '이그네아의징표': return found(`${name.replace(/^.*:\s*/, '')} 모험의 서를 100% 완료하면 받습니다.`, ALL);
    case '모코코씨앗': {
      const url = MOKOKO[squash(name)];
      return found(url && '지역 지도에 씨앗 위치가 표시된 글을 아래에서 볼 수 있습니다.', { title: `${name} 모코코 씨앗 위치`, url: url ?? '', when: '2018~2022년' });
    }
    default: return found(null);
  }
}

/** 자료가 없거나 오래됐을 때 쓰는 검색 주소 */
export function searchLinks(kind: string, name: string): { label: string; url: string }[] {
  const q = encodeURIComponent(`로스트아크 ${squash(name).includes(squash(kind)) ? name : `${name} ${kind}`} 획득`);
  return [
    { label: '유튜브', url: `https://www.youtube.com/results?search_query=${q}` },
    { label: '구글', url: `https://www.google.com/search?q=${q}` },
    { label: '네이버', url: `https://search.naver.com/search.naver?query=${q}` },
  ];
}
