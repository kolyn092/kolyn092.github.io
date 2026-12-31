import { useEffect, useState } from 'react';
import { checkWeek } from './lib/store';
import { untilReset } from './lib/week';
import { RosterPage } from './pages/RosterPage';
import { ChecklistPage } from './pages/ChecklistPage';
import { GemPage } from './pages/GemPage';

const PAGES = [
  { hash: '#/', label: '원정대' },
  { hash: '#/weekly', label: '주간' },
  { hash: '#/wednesday', label: '로요일' },
  { hash: '#/gem', label: '젬 가공' },
];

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

  const page = PAGES.find((p) => p.hash === hash) ?? PAGES[0];
  useEffect(() => { document.title = `${page.label} · 로스트아크 도우미`; }, [page]);

  return (
    <>
      <header className="top">
        <nav aria-label="메뉴">
          {PAGES.map((p) => <a key={p.hash} href={p.hash} aria-current={p === page ? 'page' : undefined}>{p.label}</a>)}
        </nav>
        <p className="reset">초기화까지 <b>{untilReset(now)}</b></p>
      </header>
      <main>
        {page.hash === '#/' && <RosterPage />}
        {page.hash === '#/weekly' && <ChecklistPage key="weekly" list="weekly" />}
        {page.hash === '#/wednesday' && <ChecklistPage key="wednesday" list="wednesday" />}
        {page.hash === '#/gem' && <GemPage />}
      </main>
    </>
  );
}
