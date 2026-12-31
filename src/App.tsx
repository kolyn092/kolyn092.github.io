import { useEffect, useRef, useState } from 'react';
import { checkWeek } from './lib/store';
import { untilReset } from './lib/week';
import { RaidPage } from './pages/RaidPage';
import { SpecPage } from './pages/SpecPage';
import { ChecklistPage } from './pages/ChecklistPage';
import { GemPage } from './pages/GemPage';

const PAGES = [
  { hash: '#/', label: '원정대' },
  { hash: '#/raids', label: '이번주 어디를 갈까' },
  { hash: '#/checklist', label: '체크리스트' },
  { hash: '#/gem', label: '젬 가공' },
];

/** 합치기 전 화면 주소. 즐겨찾기가 계속 열리게 한다. */
const OLD_HASHES = ['#/weekly', '#/wednesday'];

export function App() {
  const [hash, setHash] = useState(location.hash);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const onHash = () => { setHash(location.hash); window.scrollTo(0, 0); };
    const tick = () => { setNow(Date.now()); checkWeek(); };
    const timer = setInterval(tick, 30_000);
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); window.removeEventListener('hashchange', onHash); document.removeEventListener('visibilitychange', tick); };
  }, []);

  /** 상단 탭 바로 아래에 붙는 요소들이 쓰도록 탭 높이를 알려 준다. */
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = top.current;
    if (!el) return;
    const o = new ResizeObserver(() => document.documentElement.style.setProperty('--top', `${el.offsetHeight}px`));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const page = PAGES.find((p) => p.hash === (OLD_HASHES.includes(hash) ? '#/checklist' : hash)) ?? PAGES[0];
  useEffect(() => { document.title = `${page.label} · 로스트아크 도우미`; }, [page]);

  return (
    <>
      <header className="top" ref={top}>
        <nav aria-label="메뉴">
          {PAGES.map((p) => <a key={p.hash} href={p.hash} aria-current={p === page ? 'page' : undefined}>{p.label}</a>)}
        </nav>
        <p className="reset">초기화까지 <b>{untilReset(now)}</b></p>
      </header>
      <main>
        {page.hash === '#/' && <SpecPage />}
        {page.hash === '#/raids' && <RaidPage />}
        {page.hash === '#/checklist' && <ChecklistPage />}
        {page.hash === '#/gem' && <GemPage />}
      </main>
    </>
  );
}
