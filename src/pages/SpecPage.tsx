import { useEffect, useRef, useState } from 'react';
import { fetchSpec, type Gear, type Section, type Spec } from '../lib/spec';
import { charKey, getApiKey, rosterOf, shownInRoster, useData } from '../lib/store';
import { SearchForm, errorText } from './SearchForm';

const g = (n: number) => n.toLocaleString('ko-KR');
const MAIN_STATS = ['치명', '특화', '신속', '기량'];
const GEAR_GROUPS: [string, string[]][] = [
  ['장신구', ['목걸이', '귀걸이', '반지', '팔찌']],
  ['보구', ['인장', '성물', '보주']],
];
const groupOf = (slot: string) => GEAR_GROUPS.find(([, slots]) => slots.some((s) => slot.includes(s)))?.[0] ?? '무기·방어구';

/** 탭을 오가도 보던 캐릭터를 기억한다. */
let lastName = '';

export function SpecPage() {
  const d = useData();
  const roster = rosterOf(d).filter(shownInRoster).sort((a, b) => (b.power ?? -1) - (a.power ?? -1) || b.itemLevel - a.itemLevel);
  const [first] = useState(() => lastName || roster[0]?.name || '');
  const [entry, setEntry] = useState<{ at: number; spec: Spec } | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const turn = useRef(0);

  /** 여러 번 눌러도 마지막에 고른 캐릭터만 보여 준다. */
  async function load(name: string, key: string, fresh: boolean) {
    const mine = ++turn.current;
    setBusy(name);
    setError('');
    try {
      const r = await fetchSpec(name, key, fresh);
      if (mine === turn.current) { setEntry(r); lastName = r.spec.name; }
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
  return (
    <>
      <h1>원정대</h1>
      <SearchForm key={entry?.spec.name} initial={entry?.spec.name ?? first} action="스펙 보기" busy={busy && '불러오는 중'} onSearch={(n, k) => load(n, k, true)} />
      {error && <p className="error" role="alert">{error}</p>}
      {roster.length > 0
        ? <div className="chips" role="group" aria-label="내 원정대">{roster.map((c) => (
            <button type="button" key={charKey(c)} aria-pressed={(busy || spec?.name) === c.name} onClick={() => show(c.name)}>{c.name}{c.power !== null && <small>{g(c.power)}</small>}</button>
          ))}</div>
        : <p className="hint"><a href="#/raids">이번주 어디를 갈까</a>에서 원정대를 불러오면 내 캐릭터를 여기서 바로 고를 수 있습니다.</p>}
      {spec ? <SpecView spec={spec} at={entry!.at} /> : !busy && !error && <p className="empty">캐릭터명을 검색하면 전투력, 각인, 장비, 보석, 아크 패시브, 아크 그리드가 나옵니다.</p>}
    </>
  );
}

function SpecView({ spec: s, at }: { spec: Spec; at: number }) {
  const main = s.stats.filter((x) => MAIN_STATS.includes(x.name));
  const rest = s.stats.filter((x) => !MAIN_STATS.includes(x.name));
  const gears = ['무기·방어구', '장신구', '보구'].map((name) => ({ name, items: s.gear.filter((x) => groupOf(x.slot) === name) })).filter((x) => x.items.length > 0);
  const styles = s.styles.filter((x) => x.icon || x.name !== s.arkTitle);
  const count = (k: string) => s.gems.filter((x) => x.kind === k).length;
  return (
    <article className="spec" key={s.name}>
      <header>
        {s.image && <Img src={s.image} className="portrait" />}
        <div className="idline">
          <h2>{s.name}</h2>
          <p>{[s.server, s.cls, s.arkTitle].filter(Boolean).join(' · ')}</p>
          {(s.title || s.guild) && <p>{[s.title, s.guild && `길드 ${s.guild}`].filter(Boolean).join(' · ')}</p>}
        </div>
        <dl className="big">
          <div><dt>전투력</dt><dd>{s.power || '정보 없음'}</dd></div>
          <div><dt>아이템 레벨</dt><dd>{s.itemLevel || '정보 없음'}</dd></div>
        </dl>
        <dl className="facts">
          {main.map((x) => <div key={x.name}><dt>{x.name}</dt><dd>{x.value}</dd></div>)}
          {rest.map((x) => <div key={x.name}><dt>{x.name}</dt><dd>{x.value}</dd></div>)}
          {s.level > 0 && <div><dt>전투 레벨</dt><dd>{s.level}</dd></div>}
          {s.expedition > 0 && <div><dt>원정대 레벨</dt><dd>{s.expedition}</dd></div>}
          {s.honor > 0 && <div><dt>명예</dt><dd>{g(s.honor)}</dd></div>}
          {s.town && <div><dt>영지</dt><dd>{s.town}</dd></div>}
        </dl>
      </header>

      <div className="cols">
        <section><h2>각인</h2>
          {s.engravings.length === 0 ? <None /> : <ul className="lines">{s.engravings.map((e) => (
            <li key={e.name}><More head={<><b>{e.name}</b><Grade g={e.grade} /><span className="end">{e.level}레벨{e.enhance > 0 && ` · 강화 ${e.enhance}`}</span></>} detail={e.text ? [{ title: '', lines: e.text.split('\n') }] : []} /></li>
          ))}</ul>}
        </section>
        <section><h2>아크 패시브{s.arkTitle && <small>{s.arkTitle}</small>}</h2>
          {styles.length + s.arkStats.length === 0 ? <None /> : <>
            {s.arkStats.length > 0 && <dl className="points">{s.arkStats.map((x) => <div key={x.name}><dt><Img src={x.icon} className="icon small" />{x.name}</dt><dd>{x.point}</dd></div>)}</dl>}
            {styles.length > 0 && <ul className="styles">{styles.map((x) => <li key={x.name}><Img src={x.icon} className="icon" />{x.name}</li>)}</ul>}
          </>}
        </section>
      </div>

      {gears.length === 0 && <section><h2>장비</h2><None /></section>}
      <div className="cols">
        {gears.map(({ name, items }) => (
          <section key={name}><h2>{name}</h2><ul className="lines">{items.map((x, i) => <li key={i}><GearRow x={x} /></li>)}</ul></section>
        ))}
        <section><h2>보석<small>피해 {count('피해')} · 가속 {count('가속')}</small></h2>
          {s.gems.length === 0 ? <None /> : <ul className="lines">{s.gems.map((x, i) => (
            <li key={i}><div className="row1"><Img src={x.icon} className="icon" /><b className="gemlv">{x.level}</b><span>{x.kind}</span><span className="end">{x.skill}</span></div></li>
          ))}</ul>}
        </section>
      </div>

      <div className="cols">
        <section><h2>아크 그리드</h2>
          {s.grid.length === 0 ? <None /> : <ul className="lines">{s.grid.map((x, i) => (
            <li key={i}><More head={<><Img src={x.icon} className="icon" /><b>{x.name}</b><Grade g={x.grade} /><span className="end">{x.point}P · 젬 {x.active}/{x.gems}</span></>} detail={x.detail} /></li>
          ))}</ul>}
        </section>
        <section><h2>젬 효과</h2>
          {s.gridEffects.length === 0 ? <None /> : <ul className="lines">{s.gridEffects.map((x) => (
            <li key={x.name}><div className="row1"><b>{x.name}</b><span className="muted">{x.text}</span><span className="end">Lv.{x.level}</span></div></li>
          ))}</ul>}
        </section>
      </div>

      {s.skills.length > 0 && <section><h2>스킬</h2><ul className="lines two">{s.skills.map((x) => (
        <li key={x.name}><div className="row1"><Img src={x.icon} className="icon" /><b>{x.name}</b><span className="muted">{x.tripods.join(', ')}</span><span className="end">Lv.{x.level}</span></div></li>
      ))}</ul></section>}
      <p className="hint">{new Date(at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}에 불러온 정보입니다. "스펙 보기"를 누르면 새로 불러옵니다.</p>
    </article>
  );
}

const None = () => <p className="muted">정보 없음</p>;
const Grade = ({ g: grade }: { g: string }) => (grade ? <span className={`gr gr-${grade}`}>{grade}</span> : null);

function Img({ src, className }: { src: string; className: string }) {
  const [bad, setBad] = useState(false);
  return bad || !src.startsWith('https://') ? null : <img src={src} alt="" className={className} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />;
}

function GearRow({ x }: { x: Gear }) {
  return <More detail={x.detail} head={<>
    <Img src={x.icon} className="icon" />
    <span className="slot">{x.slot}</span><b className={`gr-${x.grade}`}>{x.name}</b>
    <span className="end">{[x.itemLevel, x.enhance > 0 && `강화 ${x.enhance}`, x.enchant > 0 && `마력 주입 ${x.enchant}`].filter(Boolean).join(' · ')}</span>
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
