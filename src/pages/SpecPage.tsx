import { useEffect, useRef, useState } from 'react';
import { fetchSpec, sumOptions, type Collectible, type Gear, type Option, type Progress, type Section, type Spec } from '../lib/spec';
import { guideOf, searchLinks } from '../lib/guide';
import { charKey, favKey, getApiKey, rosterOf, shownInRoster, toggleFavorite, useData } from '../lib/store';
import { SearchForm, errorText } from './SearchForm';

const g = (n: number) => n.toLocaleString('ko-KR');
const MAIN_STATS = ['치명', '특화', '신속', '기량'];
const GEAR_ORDER = ['투구', '견갑', '어깨', '상의', '허리띠', '하의', '장갑', '무기', '완갑', '보주'];
const ACC_ORDER = ['목걸이', '귀걸이', '반지', '팔찌', '인장', '성물'];
const rankOf = (order: string[], slot: string) => { const i = order.findIndex((s) => slot.includes(s)); return i < 0 ? order.length : i; };
const isAcc = (x: Gear) => rankOf(ACC_ORDER, x.slot) < ACC_ORDER.length;

type Tab = '장비' | '스킬' | '내실' | '원정대';

/** 탭을 오가도 보던 캐릭터를 기억한다. */
let lastName = '';

export function SpecPage() {
  const d = useData();
  const roster = rosterOf(d).filter(shownInRoster).sort((a, b) => (b.power ?? -1) - (a.power ?? -1) || b.itemLevel - a.itemLevel);
  const [first] = useState(() => lastName || roster[0]?.name || '');
  const [entry, setEntry] = useState<{ at: number; spec: Spec } | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('장비');
  /** 원정대 탭에서 캐릭터를 고르면 직전에 보던 탭으로 돌아간다. */
  const back = useRef<Tab>('장비');
  const turn = useRef(0);
  const openTab = (t: Tab) => { if (t !== '원정대') back.current = t; setTab(t); };

  /** 여러 번 눌러도 마지막에 고른 캐릭터만 보여 준다. */
  async function load(name: string, key: string, fresh: boolean) {
    const mine = ++turn.current;
    setBusy(name);
    setError('');
    try {
      const r = await fetchSpec(name, key, fresh);
      if (mine === turn.current) { setEntry(r); lastName = r.spec.name; setTab(back.current); }
    } finally {
      if (mine === turn.current) setBusy('');
    }
  }
  const show = (name: string) => {
    const mine = turn.current + 1;
    load(name, getApiKey(), false).catch((e) => { if (mine === turn.current) setError(errorText(e)); });
  };
  useEffect(() => { if (first && getApiKey()) show(first); }, []);

  const spec = entry?.spec;
  const picker = (
    <section className="card roster"><h2>내 원정대</h2>
      {roster.length === 0
        ? <p className="muted"><a href="#/raids">이번주 어디를 갈까</a>에서 원정대를 불러오면 내 캐릭터를 여기서 고를 수 있습니다.</p>
        : <ul>{roster.map((c) => (
            <li key={charKey(c)}><button type="button" aria-pressed={(busy || spec?.name) === c.name} onClick={() => show(c.name)}>
              <span><b>{c.name}</b><small>{c.cls}</small></span>
              <span className="end"><b>전투력 {c.power === null ? '-' : g(c.power)}</b><small>아이템 레벨 {g(c.itemLevel)}</small></span>
            </button></li>
          ))}</ul>}
    </section>
  );
  return (
    <>
      <h1>원정대</h1>
      <SearchForm key={entry?.spec.name} initial={entry?.spec.name ?? first} action="스펙 보기" busy={busy && '불러오는 중'} onSearch={(n, k) => load(n, k, true)} />
      {error && <p className="error" role="alert">{error}</p>}
      {spec ? <SpecView spec={spec} at={entry!.at} tab={tab} onTab={openTab} roster={picker} /> : !busy && <>
        {!error && <p className="empty">캐릭터명을 검색하면 전투력, 각인, 장비, 보석, 아크 패시브, 아크 그리드가 나옵니다.</p>}
        {roster.length > 0 && picker}
      </>}
    </>
  );
}

function SpecView({ spec: s, at, tab, onTab, roster }: { spec: Spec; at: number; tab: Tab; onTab: (t: Tab) => void; roster: React.ReactNode }) {
  const rest = s.stats.filter((x) => !MAIN_STATS.includes(x.name));
  const gear = s.gear.filter((x) => !isAcc(x)).sort((a, b) => rankOf(GEAR_ORDER, a.slot) - rankOf(GEAR_ORDER, b.slot));
  const acc = s.gear.filter(isAcc).sort((a, b) => rankOf(ACC_ORDER, a.slot) - rankOf(ACC_ORDER, b.slot));
  const sums = sumOptions(s.gear);
  const count = (k: string) => s.gems.filter((x) => x.kind === k).length;
  const bySkill = [...new Set(s.gems.map((x) => x.skill))].map((skill) => ({ skill, gems: s.gems.filter((x) => x.skill === skill) })).sort((a, b) => b.gems.length - a.gems.length);
  const points = s.arkStats.reduce((a, x) => a + x.point, 0);
  const cores = s.grid.map((x) => { const [slot, name] = x.name.split(/\s*:\s*/, 2); return { ...x, slot: slot.replace('의 ', ' ').replace(/\s*코어$/, ''), name: name ?? slot }; });
  const sides = ['질서', '혼돈'].map((side) => ({ side, cores: cores.filter((x) => x.slot.startsWith(side)) })).filter((x) => x.cores.length > 0);

  return (
    <article className="spec" key={s.name}>
      <header className="hero">
        <div className="portrait">
          {s.image && <Img src={s.image} />}
          {s.emblems.length > 0 && <div className="emblems">{s.emblems.map((x, i) => <Img key={i} src={x} />)}</div>}
        </div>
        <div className="info">
          <p className="tags">{[s.server, s.cls, s.arkTitle].filter(Boolean).map((x) => <span key={x}>{x}</span>)}</p>
          <div className="nameline">{s.title && <p>{s.title}</p>}<h2>{s.name}</h2></div>
          <dl className="big">
            <div><dt>전투력</dt><dd>{s.power || '정보 없음'}</dd></div>
            <div><dt>아이템 레벨</dt><dd>{s.itemLevel || '정보 없음'}</dd></div>
          </dl>
          <dl className="facts">
            {s.expedition > 0 && <div><dt>원정대 레벨</dt><dd>{s.expedition}</dd></div>}
            {s.level > 0 && <div><dt>전투 레벨</dt><dd>{s.level}</dd></div>}
            {s.honor > 0 && <div><dt>명예</dt><dd>{g(s.honor)}</dd></div>}
            {s.guild && <div><dt>길드</dt><dd>{s.guild}</dd></div>}
            {s.town && <div><dt>영지</dt><dd>{s.town}</dd></div>}
            {rest.map((x) => <div key={x.name}><dt>{x.name}</dt><dd>{/^\d+$/.test(x.value) ? g(Number(x.value)) : x.value}</dd></div>)}
          </dl>
        </div>
      </header>

      <div className="tabs" role="group" aria-label="보여줄 정보">{(['장비', '스킬', '내실', '원정대'] as const).map((x) => (
        <button type="button" key={x} aria-pressed={tab === x} onClick={() => onTab(x)}>{x}</button>
      ))}</div>

      {tab === '원정대' ? roster : tab === '내실' ? <Collectibles spec={s} /> : tab === '스킬' ? (
        <section className="card"><div className="skhead"><h2>스킬{s.skillPoints && <small>스킬 포인트 {s.skillPoints.used} / {s.skillPoints.total}</small>}</h2>
          {/* 공식 홈페이지는 다른 사이트의 요청을 막아 코드를 직접 받아올 수 없다. */}
          <a className="codelink" href={`https://lostark.game.onstove.com/Profile/Character/${encodeURIComponent(s.name)}`} target="_blank" rel="noreferrer">스킬 코드 복사하러 가기</a>
          <small>열린 공식 전투정보실에서 "스킬 코드"를 누르세요.</small></div>{s.skills.length === 0 ? <None /> : <ul className="skills">{s.skills.map((x) => {
          const gems = s.gems.filter((y) => y.skill === x.name);
          return (
            <li key={x.name}><More detail={[...x.tripods.filter((t) => t.text).map((t) => ({ title: `${t.slot}. ${t.name}`, lines: t.text.split('\n') })), ...x.detail]} head={<>
              <span className="skname"><span className="skpic"><Img src={x.icon} /><b>{x.level}</b></span><span><b>{x.name}</b><small>{[x.type, x.tripods.length > 1 && x.tripods.map((t) => t.slot).join('-')].filter(Boolean).join(' · ')}</small></span></span>
              <span className="tripods">{x.tripods.map((t) => <span key={t.tier + t.name} className={`tp${t.tier}`}><Img src={t.icon} /><span><i>{t.slot}</i>{t.name}</span></span>)}</span>
              <span className="skgems">{gems.map((y) => <span key={y.kind} className={`tile ${y.kind}`}><Img src={y.icon} /><b>{y.level}</b><small>{y.kind}</small></span>)}</span>
            </>} /></li>
          );
        })}</ul>}</section>
      ) : <div className="body">
        <aside>
          <section className="card"><h2>각인</h2>
            {s.engravings.length === 0 ? <None /> : <ul className="engr">{s.engravings.map((e) => (
              <li key={e.name}><More detail={e.text ? [{ title: '', lines: e.text.split('\n') }] : []} head={<>
                <span><b>{e.name}</b><small className={`gr-${e.grade}`}>{e.grade} x{e.level}</small></span>
                <span className="end">{e.enhance}레벨<i className="pips7" aria-hidden="true">{Array.from({ length: MAX_ENGRAVING }, (_, i) => <i key={i} className={i < e.enhance ? 'on' : ''} />)}</i></span>
              </>} /></li>
            ))}</ul>}
          </section>
          <section className="card"><h2>아크 패시브</h2>
            <div className="ark">
              <div className="arkname">{(s.arkIcon || s.styles[0]) && <Img src={s.arkIcon || s.styles[0].icon} />}<p><small>직업 각인</small><b>{s.arkTitle || s.styles.map((x) => x.name).join(', ') || '정보 없음'}</b></p></div>
              {points > 0 && <div><p className="ptitle">전투 특성<span>{points} 포인트</span></p>
                <div className="barline" aria-hidden="true">{s.arkStats.map((x, i) => x.point > 0 && <i key={x.name} className={`st${i % 4}`} style={{ flexGrow: x.point }} />)}</div>
                <ul className="legend">{s.arkStats.map((x, i) => <li key={x.name}><i className={`st${i % 4}`} />{x.name} <b>{x.point}</b></li>)}</ul></div>}
            </div>
          </section>
          <section className="card"><h2>아크 그리드</h2>
            {sides.length === 0 && <None />}
            {sides.map(({ side, cores: list }) => <div key={side} className={`side ${side}`}><h3>{side}</h3><ul>{list.map((x) => (
              <li key={x.slot}><Img src={x.icon} /><small>{x.slot.replace(side, '').trim()}</small><b className={`gr-${x.grade}`}>{x.name}</b><span>{x.point}P</span></li>
            ))}</ul></div>)}
            {s.gridEffects.length > 0 && <><h3 className="rule">젬 효과</h3><ul className="effects">{s.gridEffects.map((x) => (
              <li key={x.name}><b>{x.name}</b><small>Lv.{x.level}</small><span>{/[+-]\s*[\d.]+\s*%?/.exec(x.text)?.[0] ?? ''}</span></li>
            ))}</ul></>}
          </section>
        </aside>

        <div className="main">
          <section className="card"><h2>보석<small>피해 {count('피해')} · 가속 {count('가속')}</small></h2>
            {s.gems.length === 0 ? <None /> : <ul className="gems">{bySkill.map(({ skill, gems }) => (
              <li key={skill} style={{ gridColumn: `span ${gems.length}` }}>
                <div>{gems.map((x) => <span key={x.kind} className={`tile ${x.kind}`}><Img src={x.icon} /><b>{x.level}</b><small>{x.kind}</small></span>)}</div>
                <p>{skill}</p>
              </li>
            ))}</ul>}
          </section>

          <div className="pair gearpair">
            <section><h2>장비</h2>{gear.length === 0 ? <None /> : <ul className="gears">{gear.map((x, i) => <li key={i}><GearCard x={x} /></li>)}</ul>}</section>
            <section><h2>장신구</h2>{acc.length === 0 ? <None /> : <ul className="gears">{acc.map((x, i) => <li key={i}><GearCard x={x} /></li>)}</ul>}
            </section>
          </div>
          {sums.length > 0 && <section className="card sums"><h2>옵션 합계</h2><dl>{sums.map((x) => <div key={x.name + x.percent}><dt>{x.name}</dt><dd>+{g(x.value)}{x.percent && '%'}</dd></div>)}</dl></section>}
        </div>
      </div>}
      <p className="hint">{new Date(at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}에 불러온 정보입니다. "스펙 보기"를 누르면 새로 불러옵니다.</p>
    </article>
  );
}

/** 각인 슬롯은 7단계까지 올린다(공식 공지 13608). */
const MAX_ENGRAVING = 7;

const isDone = (x: { point: number; max: number }) => x.max > 0 && x.point >= x.max;

/** 위에서 수집품을 고르면 아래에 획득 완료와 미획득 목록이 나온다. 처음에는 덜 모은 것부터 보여 준다. */
function Collectibles({ spec: s }: { spec: Spec }) {
  const [picked, setPicked] = useState('');
  const c = s.collectibles.find((x) => x.name === picked) ?? s.collectibles.find((x) => !isDone(x)) ?? s.collectibles[0];
  const { favorites } = useData();
  const [open, setOpen] = useState<Item | null>(null);
  /** 즐겨찾기 가운데 이 캐릭터가 아직 못 모은 것만 보여 준다. */
  const wanted = s.collectibles.flatMap((x) => x.parts.filter((p) => !isDone(p) && favorites.includes(favKey(x.name, p.name))).map((part) => ({ kind: x.name, part })));
  return <>
    <section className="card collect"><h2>수집품{c && <small>{s.collectibles.length}종 중 {s.collectibles.filter(isDone).length}종 완료</small>}</h2>
      {!c ? <None /> : <>
        <ul className="kinds">{s.collectibles.map((x) => (
          <li key={x.name}><button type="button" className={isDone(x) ? 'done' : ''} aria-pressed={x === c} onClick={() => setPicked(x.name)}>
            <Img src={x.icon} /><small>{x.name}</small>
            <span><b>{g(x.point)}</b> / <i><span className="sr">남은 개수 </span>{g(Math.max(0, x.max - x.point))}</i></span>
          </button></li>
        ))}</ul>
        {wanted.length > 0 && <div className="wanted"><h3>즐겨찾기 <small>{wanted.length}개</small></h3>
          <ul>{wanted.map((x) => <MissingRow key={favKey(x.kind, x.part.name)} item={x} fav showKind onOpen={setOpen} />)}</ul>
        </div>}
        <CollectList key={c.name} c={c} onOpen={setOpen} />
      </>}
    </section>
    {open && <GuideDialog item={open} fav={favorites.includes(favKey(open.kind, open.part.name))} onClose={() => setOpen(null)} />}
    {s.tendencies.length > 0 && <section className="card collect"><h2>성향</h2>
      <ul className="tend">{s.tendencies.map((t) => <li key={t.name}><p><b>{t.name}</b><span>{g(t.point)}{t.max > 0 && <small> / {g(t.max)}</small>}</span></p><Bar x={t} /></li>)}</ul>
    </section>}
  </>;
}

interface Item { kind: string; part: Progress }

const Star = ({ item, fav }: { item: Item; fav: boolean }) => (
  <button type="button" className="star" aria-pressed={fav} aria-label={`${item.part.name} 즐겨찾기`} onClick={() => toggleFavorite(favKey(item.kind, item.part.name))}>{fav ? '★' : '☆'}</button>
);

function MissingRow({ item, fav, showKind, onOpen }: { item: Item; fav: boolean; showKind?: boolean; onOpen: (x: Item) => void }) {
  const { kind, part } = item;
  return <li>
    <Star item={item} fav={fav} />
    <button type="button" className="name" aria-haspopup="dialog" onClick={() => onOpen(item)}>
      <span>{part.name}</span>
      {(showKind || part.max > 1) && <small>{showKind && kind}{showKind && part.max > 1 && ' '}{part.max > 1 && `${g(part.point)} / ${g(part.max)}`}</small>}
    </button>
  </li>;
}

function CollectList({ c, onOpen }: { c: Collectible; onOpen: (x: Item) => void }) {
  const { favorites } = useData();
  const isFav = (p: Progress) => favorites.includes(favKey(c.name, p.name));
  const got = c.parts.filter(isDone);
  /** 모코코 씨앗은 하나하나가 아니라 지역별로 온다. */
  const unit = c.parts.some((x) => x.max > 1) ? '곳' : '개';
  const left = c.parts.filter((x) => !isDone(x));
  return (
    <div className="parts" role="region" aria-label={c.name}>
      <h3>{c.name}</h3>
      <details className="got"><summary>획득 완료 <b>({got.length}{unit})</b></summary>
        {got.length > 0 && <ul tabIndex={0}>{got.map((x, i) => <li key={i}><span>{x.name}</span>{x.max > 1 && <small>{g(x.point)} / {g(x.max)}</small>}</li>)}</ul>}
      </details>
      <div className="left"><p>미획득 <b>({left.length}{unit})</b>{left.length > 0 && <small>이름을 누르면 공략이 열립니다</small>}</p>
        {left.length > 0
          ? <ul>{left.map((x, i) => <MissingRow key={i} item={{ kind: c.name, part: x }} fav={isFav(x)} onOpen={onOpen} />)}</ul>
          : <p className="alldone">{isDone(c) ? '모두 획득 완료!' : '정보 없음'}</p>}
      </div>
    </div>
  );
}

function GuideDialog({ item, fav, onClose }: { item: Item; fav: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const { kind, part } = item;
  const guide = guideOf(kind, part.name);
  const link = (url: string, label: string) => <a href={url} target="_blank" rel="noreferrer">{label}</a>;
  return (
    <dialog ref={ref} className="guide" aria-labelledby="guide-title" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div>
        <header><p><small>{kind}</small><b id="guide-title">{part.name}</b>{part.max > 1 && <small>{g(part.point)} / {g(part.max)}</small>}</p>
          <Star item={item} fav={fav} />
          <button type="button" onClick={() => ref.current?.close()}>닫기</button></header>
        <h3>획득 방법</h3>
        {guide.how ? <p className="how">{guide.how}</p> : <p className="muted">정리된 공략을 아직 찾지 못했습니다. 아래에서 검색해 보세요.</p>}
        {guide.sources.length > 0 && <>
          <h3>출처</h3>
          <ul>{guide.sources.map((x) => <li key={x.url}>{link(x.url, x.title)}<small>{x.when}</small></li>)}</ul>
          <p className="muted">글이 쓰인 뒤 게임이 바뀌어 지금과 다를 수 있습니다.</p>
        </>}
        <h3>검색해서 보기</h3>
        <p className="find">{searchLinks(kind, part.name).map((x) => <span key={x.label}>{link(x.url, x.label)}</span>)}</p>
      </div>
    </dialog>
  );
}

const Bar = ({ x }: { x: { point: number; max: number } }) => <span className={isDone(x) ? 'bar full' : 'bar'} aria-hidden="true"><i style={{ width: `${x.max > 0 ? Math.min(100, (x.point / x.max) * 100) : 0}%` }} /></span>;

const None = () => <p className="muted">정보 없음</p>;

function Img({ src }: { src: string }) {
  const [bad, setBad] = useState('');
  return bad === src || !src.startsWith('https://') ? null : <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(src)} />;
}

/** 장신구 카드는 칸이 좁아 긴 능력치 이름을 줄여 쓴다. */
const shortName = (n: string) => n.replace('힘 / 민첩 / 지능', '힘민지');
const Opts = ({ list }: { list: Option[] }) => <>{list.map((o, i) => <span key={i} className="opt1"><i className={`rk rk-${o.rank}`}>{o.rank}</i><span>{shortName(o.name)} +{g(o.value)}{o.percent && '%'}</span></span>)}</>;

/** 연마는 고대 등급부터 할 수 있고 옵션 칸이 다섯이다(로펙 표시 기준). */
const POLISH_SLOTS = 5;
const canPolish = (x: Gear) => ['고대', '에스더'].includes(x.grade) || x.polished.length > 0;

function Polish({ x }: { x: Gear }) {
  if (!canPolish(x)) return <span className="nopolish">연마 불가 장비</span>;
  const locked = Math.max(0, POLISH_SLOTS - x.polished.length);
  return <>
    <Opts list={x.polished} />
    {Array.from({ length: locked }, (_, i) => <span key={i} className="lock" aria-hidden="true"><svg viewBox="0 0 12 14" width="9" height="11"><path d="M3 6V4a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /><rect x="1" y="6" width="10" height="7.5" rx="1.5" fill="currentColor" /></svg></span>)}
    {locked > 0 && <span className="sr">연마 옵션 {POLISH_SLOTS}칸 중 {x.polished.length}칸 열림</span>}
  </>;
}

function GearCard({ x }: { x: Gear }) {
  const acc = isAcc(x);
  const orb = x.slot.includes('보주');
  const phase = x.enchant > 0 && <small>위상 {x.enchant}단계</small>;
  const polish = <small>{x.polish === null && x.polished.length > 0 ? '연마' : `연마 ${x.polish ?? 0}단계`}</small>;
  return <More detail={[{ title: x.name, lines: [] }, ...x.detail]} head={<>
    <span className="pic"><Img src={x.icon} /><small className={`gr-${x.grade}`}>{x.grade}</small><small>{x.itemLevel}</small></span>
    {acc ? <>
      <span className="opts"><span className="gname"><b>{x.slot}</b>{phase}</span><Opts list={x.infused} /></span>
      <span className="opts polish"><span className="gname">{polish}</span><Polish x={x} /></span>
    </> : <>
      <span className="what"><b>{x.slot}</b>{x.enhance > 0 && <small>슬롯 {x.enhance}단계</small>}{phase}{!orb && polish}{x.ella > 0 && <small>엘라 {x.ella}</small>}{orb && <small>{x.name}</small>}</span>
      {!orb && <span className="opts"><Opts list={x.infused} /><Polish x={x} /></span>}
    </>}
  </>} />;
}

function More({ head, detail }: { head: React.ReactNode; detail: Section[] }) {
  if (detail.length === 0) return <div className="row1">{head}</div>;
  return (
    <details><summary className="row1">{head}</summary>
      <div className="tip">{detail.map((s, i) => <div key={i}>{s.title && <h3>{s.title}</h3>}{s.lines.map((l, j) => <p key={j}>{l}</p>)}</div>)}</div>
    </details>
  );
}
