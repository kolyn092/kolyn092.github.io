import { useState, type FormEvent } from 'react';
import { ApiError, cleanKey, fetchRoster } from '../lib/api';
import { GOLD_CHARACTERS, RAID_NAMES, bestPicks, nextTier, recommend, type Mode } from '../lib/raids';
import { charKey, getApiKey, mergeRoster, patchCharacter, rosterOf, setApiKey, shownInRoster, update, useData, type Character } from '../lib/store';
import { CharacterPicker } from './CharacterPicker';

const g = (n: number) => n.toLocaleString('ko-KR');

export function RosterPage() {
  const d = useData();
  const [name, setName] = useState(d.lastSearch);
  const [key, setKey] = useState(getApiKey);
  const [keyOpen, setKeyOpen] = useState(!key);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const roster = rosterOf(d);
  const servers = [...new Set(d.characters.map((c) => c.server))];
  const goldCount = roster.filter((c) => c.gold).length;
  const sorted = roster.filter(shownInRoster).sort((a, b) => Number(b.gold) - Number(a.gold) || (b.power ?? -1) - (a.power ?? -1) || b.itemLevel - a.itemLevel);
  const totals = roster.filter((c) => c.gold).flatMap((c) => recommend(c.power ?? 0, d.mode, true));

  async function search(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    const k = cleanKey(key);
    if (!k) { setKeyOpen(true); setError('먼저 API 키를 붙여 넣으세요.'); return; }
    if (!n) { setError('캐릭터명을 입력하세요.'); return; }
    setError('');
    setBusy('원정대를 찾는 중');
    setApiKey(k);
    try {
      const { list, server } = await fetchRoster(n, k, (done, total) => setBusy(`전투력 확인 중 ${done}/${total}`));
      update((x) => ({ ...x, characters: mergeRoster(x.characters, list), server, lastSearch: n, fetchedAt: Date.now() }));
      setKeyOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '불러오지 못했습니다. 잠시 뒤 다시 시도하세요.');
      if (err instanceof ApiError && err.message.includes('API 키')) setKeyOpen(true);
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <h1>이번 주 어디를 갈까</h1>
      <form className="search" onSubmit={search}>
        <label className="grow">캐릭터명
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" enterKeyHint="search" />
        </label>
        <button className="primary" disabled={!!busy}>{busy || '원정대 불러오기'}</button>
        <button type="button" onClick={() => setKeyOpen(!keyOpen)} aria-expanded={keyOpen}>API 키</button>
      </form>
      {keyOpen && (
        <div className="keybox">
          <label>로스트아크 API 키
            <input type="password" value={key} autoComplete="off" onChange={(e) => setKey(e.target.value)} onBlur={() => setApiKey(cleanKey(key))} />
          </label>
          <p><a href="https://developer-lostark.game.onstove.com" target="_blank" rel="noreferrer">공식 개발자 사이트</a>에 로그인해 클라이언트를 만들면 키가 나옵니다. 키는 이 브라우저에만 저장되고 로스트아크 서버로만 보냅니다.</p>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="bar">
        <fieldset className="seg"><legend>플레이 방식</legend>
          {([['party', '파티'], ['solo', '동료(혼자)']] as [Mode, string][]).map(([m, l]) => (
            <label key={m}><input type="radio" name="mode" checked={d.mode === m} onChange={() => update((x) => ({ ...x, mode: m }))} />{l}</label>
          ))}
        </fieldset>
        {servers.length > 1 && (
          <label className="inline">서버
            <select value={d.server} onChange={(e) => update((x) => ({ ...x, server: e.target.value }))}>{servers.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        )}
        {totals.length > 0 && (
          <p className="sum">골드 캐릭터 {goldCount}/{GOLD_CHARACTERS} · 주간 최대 <b>{g(totals.reduce((a, p) => a + p.gold, 0))}G</b> <span>(거래 가능 {g(totals.reduce((a, p) => a + p.tradable, 0))}G)</span></p>
        )}
      </div>

      <CharacterPicker field="inRoster" isShown={shownInRoster} />
      {sorted.length === 0
        ? <p className="empty">{roster.length > 0 ? '위에서 보여줄 캐릭터를 선택하세요.' : '캐릭터명으로 원정대를 불러오면 캐릭터마다 갈 수 있는 레이드가 여기에 나옵니다. API 키가 없으면 아래에서 직접 추가하세요.'}</p>
        : <ul className="roster">{sorted.map((c) => <Row key={charKey(c)} c={c} mode={d.mode} goldFull={goldCount >= GOLD_CHARACTERS} />)}</ul>}
      <AddCharacter />
    </>
  );
}

function Row({ c, mode, goldFull }: { c: Character; mode: Mode; goldFull: boolean }) {
  const [open, setOpen] = useState(false);
  const k = charKey(c);
  const power = c.power ?? 0;
  const picks = recommend(power, mode, c.gold);
  const next = nextTier(power, mode);
  return (
    <li className={c.gold ? 'char gold' : 'char'} onClick={(e) => {
      // 입력칸과 펼친 내용은 빼고 줄 어디를 눌러도 펼친다. 글자를 끌어 선택한 때는 그대로 둔다.
      if ((e.target as Element).closest('input, label, .detail') || getSelection()?.toString()) return;
      setOpen(!open);
    }}>
      <div className="who">
        <button type="button" className="name" aria-expanded={open}><strong>{c.name}</strong></button>
        <span>{[c.cls, c.itemLevel ? `Lv. ${g(c.itemLevel)}` : ''].filter(Boolean).join(' · ')}</span>
      </div>
      <label className="power">전투력
        <input inputMode="decimal" defaultValue={c.power ?? ''} key={c.power} placeholder="입력"
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          onBlur={(e) => { const v = Number(e.target.value.replace(/,/g, '')); if (Number.isFinite(v) && v !== power) patchCharacter(k, { power: v > 0 ? v : null }); }} />
      </label>
      <div className="picks">
        {picks.map((p) => (
          <div key={p.tier.raid} className="pick">
            <b>{RAID_NAMES[p.tier.raid]} <span className={`lv-${p.tier.level}`}>{p.tier.level}</span></b>
            <span>{p.mode === 'solo' ? '동료' : '파티'} · {g(p.gold)}G{p.tradable > 0 && ` (거래 가능 ${g(p.tradable)})`}</span>
          </div>
        ))}
        {picks.length === 0 && <span className="muted">{c.power === null ? '전투력을 입력하면 레이드를 추천합니다' : '전투력 1,000부터 갈 수 있습니다'}</span>}
      </div>
      <div className="flags">
        <label title="골드 획득 캐릭터는 6개까지"><input type="checkbox" checked={c.gold} disabled={!c.gold && goldFull} onChange={(e) => patchCharacter(k, { gold: e.target.checked })} />골드</label>
        <span className="chev" aria-hidden="true" />
      </div>
      {open && (
        <div className="detail">
          <table>
            <thead><tr><th>갈 수 있는 레이드</th><th>받는 골드</th><th>거래 가능</th><th>더보기 비용</th></tr></thead>
            <tbody>{bestPicks(power, mode, c.gold).map((p) => (
              <tr key={p.tier.raid}><td>{RAID_NAMES[p.tier.raid]} {p.tier.level} ({p.mode === 'solo' ? '동료' : '파티'})</td><td>{g(p.gold)}</td><td>{g(p.tradable)}</td><td>{g(p.tier.more)}</td></tr>
            ))}</tbody>
          </table>
          {next && <p>전투력 {g(Math.ceil((next.power - power) * 100) / 100)}을 더 올리면 <b>{RAID_NAMES[next.raid]} {next.level}</b>에 갈 수 있습니다 (기준 {g(next.power)}).</p>}
          {c.manual && <button type="button" onClick={() => update((x) => ({ ...x, characters: x.characters.filter((y) => charKey(y) !== k) }))}>캐릭터 삭제</button>}
        </div>
      )}
    </li>
  );
}

function AddCharacter() {
  const d = useData();
  const [msg, setMsg] = useState('');
  return (
    <details className="add">
      <summary>캐릭터 직접 추가</summary>
      <form onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const name = String(f.get('name')).trim();
        const power = Number(String(f.get('power')).replace(/,/g, ''));
        if (!name || !(power > 0)) { setMsg('이름과 전투력을 모두 입력하세요.'); return; }
        const server = d.server || '직접 추가';
        if (d.characters.some((c) => c.server === server && c.name === name)) { setMsg('이미 있는 캐릭터입니다.'); return; }
        update((x) => ({
          ...x, server,
          characters: [...x.characters, { name, server, cls: '', itemLevel: 0, power, manual: true, tracked: false, gold: x.characters.filter((c) => c.server === server && c.gold).length < GOLD_CHARACTERS }],
        }));
        setMsg('');
        e.currentTarget.reset();
      }}>
        <label>이름<input name="name" autoComplete="off" /></label>
        <label>전투력<input name="power" inputMode="decimal" autoComplete="off" /></label>
        <button>추가</button>
      </form>
      {msg && <p className="error" role="alert">{msg}</p>}
    </details>
  );
}
