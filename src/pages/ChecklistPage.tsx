import { useState } from 'react';
import { RAID_NAMES } from '../lib/raids';
import { DEFAULT_TASKS, charKey, listed, plan, raidKey, setCheck, taskKey, tasksOf, update, useData, weeklyLeft, type Character, type ListId } from '../lib/store';
import { isCurrent, type Task } from '../lib/tasks';

const g = (n: number) => n.toLocaleString('ko-KR');

export function ChecklistPage({ list }: { list: ListId }) {
  const d = useData();
  const [editing, setEditing] = useState(false);
  const chars = [...listed(d)].sort((a, b) => (b.power ?? 0) - (a.power ?? 0));
  const tasks = tasksOf(d, list);
  const perChar = tasks.filter((t) => t.scope === 'char');
  const perRoster = tasks.filter((t) => t.scope === 'roster');
  const groupOf = (t: Task) => t.group ?? (list === 'weekly' ? '원정대' : '직접 추가한 항목');
  const groups = [...new Set(perRoster.map(groupOf))];
  const weekly = list === 'wednesday' ? weeklyLeft(d) : [];
  const remove = (t: Task) => update((x) => ({ ...x, tasks: { ...x.tasks, [list]: x.tasks[list].filter((y) => y.id !== t.id) } }));
  const removeButton = (t: Task) => editing && <button type="button" className="remove" aria-label={`${t.label} 삭제`} onClick={() => remove(t)}>삭제</button>;
  const keyOf = (t: Task, c?: Character) => taskKey(d, list, t, c);

  const plans = list === 'weekly' ? chars.map((c) => ({ c, picks: plan(d, c) })) : [];
  const allRaids = plans.flatMap((p) => p.picks.map((k) => ({ ...k, key: raidKey(p.c, k.tier.raid) })));
  const earned = allRaids.reduce((a, r) => a + (d.checks[r.key] ?? 0), 0);
  const left = allRaids.filter((r) => !r.done).reduce((a, r) => a + r.gold, 0);

  const units = [...perRoster.map((t) => ({ t, key: keyOf(t) })), ...chars.flatMap((c) => perChar.map((t) => ({ t, key: keyOf(t, c) })))];
  const total = units.length + allRaids.length;
  const done = units.filter((u) => (d.checks[u.key] ?? 0) >= u.t.count).length + allRaids.filter((r) => r.done).length;

  return (
    <>
      <div className="title">
        <h1>{list === 'weekly' ? '주간 체크리스트' : '로요일 체크리스트'}</h1>
        <button type="button" onClick={() => setEditing(!editing)} aria-pressed={editing}>{editing ? '삭제 끝내기' : '항목 삭제'}</button>
      </div>
      <p className="lede">{list === 'weekly' ? '수요일 오전 6시에 모두 비워집니다.' : '매주 끝낼 일과 살 것입니다. 초기화 시각이 따로 적힌 항목은 그때, 나머지는 수요일 오전 6시에 비워집니다.'}</p>
          <div className="progress"><progress max={total || 1} value={done} aria-label="진행" /><p><b>{done}</b>/{total} 완료{list === 'weekly' && allRaids.length > 0 && <> · 받은 골드 <b>{g(earned)}G</b>, 남은 골드 {g(left)}G</>}</p></div>
          {weekly.length > 0 && <p className="left"><a href="#/weekly">주간 체크리스트</a>에 남은 일: {weekly.join(', ')}</p>}
          {groups.map((name) => (
            <section key={name}><h2>{name}</h2>
              <ul className="tasks">{perRoster.filter((t) => groupOf(t) === name).map((t) => <li key={t.id}><Check t={t} k={keyOf(t)} n={d.checks[keyOf(t)] ?? 0} withLabel />{removeButton(t)}</li>)}</ul>
            </section>
          ))}
          <section><h2>캐릭터</h2>
            {chars.length === 0
              ? <p className="empty"><a href="#/">원정대</a>에서 캐릭터를 불러오면 캐릭터별 항목이 나옵니다.</p>
              : <div className="scroll"><table className="grid">
                  <thead><tr><th scope="col">캐릭터</th>{list === 'weekly' && <th scope="col">레이드 (주 2회)</th>}{perChar.map((t) => <th scope="col" key={t.id} title={t.hint}>{t.label}{removeButton(t)}</th>)}</tr></thead>
                  <tbody>{chars.map((c, i) => (
                    <tr key={charKey(c)}>
                      <th scope="row">{c.name}<small>{c.power === null ? '전투력 없음' : g(c.power)}</small></th>
                      {list === 'weekly' && <td className="raids">{plans[i].picks.map((p) => (
                        <label key={p.tier.raid} className={p.done ? 'done' : ''}>
                          <input type="checkbox" checked={p.done} onChange={(e) => setCheck(raidKey(c, p.tier.raid), e.target.checked ? p.gold : null)} />
                          <span>{RAID_NAMES[p.tier.raid]} <b className={`lv-${p.tier.level}`}>{p.tier.level}</b></span>
                        </label>
                      ))}{plans[i].picks.length === 0 && <span className="muted">갈 수 있는 레이드 없음</span>}</td>}
                      {perChar.map((t) => <td key={t.id}><Check t={t} k={keyOf(t, c)} n={d.checks[keyOf(t, c)] ?? 0} name={`${c.name} ${t.label}`} /></td>)}
                    </tr>
                  ))}</tbody>
                </table></div>}
          </section>
      <AddTask list={list} />
    </>
  );
}

/** 이보다 많은 횟수는 체크박스 대신 누를 때마다 1씩 느는 버튼으로 보여 준다. */
const MAX_BOXES = 7;

function Check({ t, k, n, withLabel, name }: { t: Task; k: string; n: number; withLabel?: boolean; name?: string }) {
  const full = n >= t.count;
  const label = name ?? t.label;
  const text = withLabel && <span className={full ? 'done' : ''}>{t.label}{t.hint && <small>{t.hint}</small>}</span>;
  if (t.count === 1) return <label className="check"><input type="checkbox" checked={full} aria-label={withLabel ? undefined : name} onChange={() => setCheck(k, full ? null : 1)} />{text}</label>;
  return (
    <div className="check">
      {t.count <= MAX_BOXES
        ? <span className="boxes" role="group" aria-label={`${label} ${n}/${t.count}`}>{Array.from({ length: t.count }, (_, i) => (
            <input key={i} type="checkbox" checked={i < n} aria-label={`${label} ${i + 1}회`} onChange={() => setCheck(k, i < n ? i : i + 1)} />
          ))}</span>
        : <button type="button" className={full ? 'count full' : 'count'} aria-label={`${label} ${n}/${t.count}, 누르면 1회 추가`} onClick={() => setCheck(k, full ? null : n + 1)}>{n}/{t.count}</button>}
      {text}
    </div>
  );
}

function AddTask({ list }: { list: ListId }) {
  const d = useData();
  const tasks = d.tasks[list];
  const add = (more: Task[]) => update((x) => ({ ...x, tasks: { ...x.tasks, [list]: [...x.tasks[list], ...more] } }));
  const missing = DEFAULT_TASKS[list].filter((t) => isCurrent(t, Date.now()) && !tasks.some((x) => x.id === t.id));
  return (
    <section>
      <h2>항목 추가</h2>
      <form className="newtask" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const label = String(f.get('label')).trim();
        if (!label) return;
        add([{ id: `my-${Date.now()}`, label, scope: f.get('scope') as Task['scope'], count: Math.max(1, Math.min(99, Number(f.get('count')) || 1)) }]);
        e.currentTarget.reset();
      }}>
        <label className="grow">할 일<input name="label" autoComplete="off" required /></label>
        <label>단위<select name="scope"><option value="roster">원정대</option><option value="char">캐릭터마다</option></select></label>
        <label>횟수<input name="count" type="number" min="1" max="99" defaultValue="1" /></label>
        <button className="primary">추가</button>
      </form>
      {missing.length > 0 && <button type="button" onClick={() => add(missing)}>지운 기본 항목 {missing.length}개 되돌리기</button>}
    </section>
  );
}
