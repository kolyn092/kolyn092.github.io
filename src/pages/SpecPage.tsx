import { useEffect, useRef, useState } from 'react';
import { fetchSpec, sumOptions, type Gear, type Option, type Section, type Spec } from '../lib/spec';
import { charKey, getApiKey, rosterOf, shownInRoster, useData } from '../lib/store';
import { SearchForm, errorText } from './SearchForm';

const g = (n: number) => n.toLocaleString('ko-KR');
const MAIN_STATS = ['치명', '특화', '신속', '기량'];
const GEAR_ORDER = ['투구', '견갑', '어깨', '상의', '허리띠', '하의', '장갑', '무기', '완갑', '보주'];
const ACC_ORDER = ['목걸이', '귀걸이', '반지', '팔찌', '인장', '성물'];
const rankOf = (order: string[], slot: string) => { const i = order.findIndex((s) => slot.includes(s)); return i < 0 ? order.length : i; };
const isAcc = (x: Gear) => rankOf(ACC_ORDER, x.slot) < ACC_ORDER.length;

type Tab = '장비' | '스킬' | '원정대';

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
  const stat = (name: string) => s.stats.find((x) => x.name === name)?.value;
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
          <dl className="strip">{MAIN_STATS.map((x) => <div key={x}><dt>{x}</dt><dd>{stat(x) ?? '-'}</dd></div>)}</dl>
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

      <div className="tabs" role="group" aria-label="보여줄 정보">{(['장비', '스킬', '원정대'] as const).map((x) => (
        <button type="button" key={x} aria-pressed={tab === x} onClick={() => onTab(x)}>{x}</button>
      ))}</div>

      {tab === '원정대' ? roster : tab === '스킬' ? (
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

          <div className="pair">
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

const None = () => <p className="muted">정보 없음</p>;

function Img({ src }: { src: string }) {
  const [bad, setBad] = useState('');
  return bad === src || !src.startsWith('https://') ? null : <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(src)} />;
}

const Opts = ({ list }: { list: Option[] }) => <>{list.map((o, i) => <span key={i} className="opt1"><i className={`rk rk-${o.rank}`}>{o.rank}</i>{o.name} +{g(o.value)}{o.percent && '%'}</span>)}</>;

function GearCard({ x }: { x: Gear }) {
  const steps = [x.enhance > 0 && `슬롯 ${x.enhance}단계`, x.enchant > 0 && `위상 ${x.enchant}단계`, x.polish !== null && `연마 ${x.polish}단계`, x.ella > 0 && `엘라 ${x.ella}`].filter(Boolean);
  return <More detail={x.detail} head={<>
    <span className="pic"><Img src={x.icon} /><small className={`gr-${x.grade}`}>{x.grade}</small><small>{x.itemLevel}</small></span>
    <span className="what"><b>{x.slot}</b><small>{x.name}</small>{steps.map((t) => <small key={String(t)}>{t}</small>)}</span>
    <span className="opts">{isAcc(x)
      ? ([['마력 주입', x.infused], ['연마', x.polished]] as const).map(([name, list]) => list.length > 0 && <span key={name} className="optgroup"><small>{name}</small><Opts list={list} /></span>)
      : <><Opts list={x.infused} /><Opts list={x.polished} /></>}</span>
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
