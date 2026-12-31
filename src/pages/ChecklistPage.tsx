import { useRef, useState } from 'react';
import { RAID_NAMES } from '../lib/raids';
import { charKey, plan, raidKey, rosterOf, setCheck, shownInChecklist, taskKey, update, useData, type Character } from '../lib/store';
import { DEFAULT_TASKS, isCurrent, type Task } from '../lib/tasks';
import { CharacterPicker } from './CharacterPicker';

const g = (n: number) => n.toLocaleString('ko-KR');

export function ChecklistPage() {
  const d = useData();
  const [editing, setEditing] = useState(false);
  const chars = rosterOf(d).filter(shownInChecklist).sort((a, b) => (b.power ?? 0) - (a.power ?? 0));
  const tasks = d.tasks.filter((t) => isCurrent(t, Date.now()));
  const perChar = tasks.filter((t) => t.scope === 'char');
  const perRoster = tasks.filter((t) => t.scope === 'roster');
  const groupOf = (t: Task) => t.group ?? '직접 추가한 항목';
  const groups = [...new Set(perRoster.map(groupOf))];
  const remove = (t: Task) => update((x) => ({ ...x, tasks: x.tasks.filter((y) => y.id !== t.id) }));
  const removeButton = (t: Task) => editing && <button type="button" className="remove" aria-label={`${t.label} 삭제`} onClick={() => remove(t)}>삭제</button>;
  const keyOf = (t: Task, c?: Character) => taskKey(d, t, c);

  /** 제목 줄은 화면 위에 붙여 두려고 표와 나눠 그린다. 옆으로 민 위치와 칸 너비는 서로 맞춘다. */
  const head = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const follow = (from: HTMLElement, to: HTMLElement | null) => { if (to && to.scrollLeft !== from.scrollLeft) to.scrollLeft = from.scrollLeft; };
  const cols = <colgroup><col className="c-name" /><col className="c-raid" />{perChar.map((t) => <col key={t.id} />)}</colgroup>;
  const width = { minWidth: `${20.5 + perChar.length * 6.2}rem` };

  const plans = chars.map((c) => ({ c, picks: plan(d, c) }));
  const allRaids = plans.flatMap((p) => p.picks.map((k) => ({ ...k, key: raidKey(p.c, k.tier.raid) })));
  const earned = allRaids.reduce((a, r) => a + (d.checks[r.key] ?? 0), 0);
  const left = allRaids.filter((r) => !r.done).reduce((a, r) => a + r.gold, 0);

  const units = [...perRoster.map((t) => ({ t, key: keyOf(t) })), ...chars.flatMap((c) => perChar.map((t) => ({ t, key: keyOf(t, c) })))];
  const total = units.length + allRaids.length;
  const done = units.filter((u) => (d.checks[u.key] ?? 0) >= u.t.count).length + allRaids.filter((r) => r.done).length;

  return (
    <>
      <div className="title">
        <h1>체크리스트</h1>
        <button type="button" onClick={() => setEditing(!editing)} aria-pressed={editing}>{editing ? '삭제 끝내기' : '항목 삭제'}</button>
      </div>
      <p className="lede">초기화 시각이 따로 적힌 항목은 그때, 나머지는 수요일 오전 6시에 비워집니다.</p>
          <div className="progress"><progress max={total || 1} value={done} aria-label="진행" /><p><b>{done}</b>/{total} 완료{allRaids.length > 0 && <> · 받은 골드 <b>{g(earned)}G</b>, 남은 골드 {g(left)}G</>}</p></div>
          <section><h2>캐릭터</h2>
            <CharacterPicker field="inChecklist" isShown={shownInChecklist} />
            {chars.length === 0
              ? <p className="empty">{rosterOf(d).length > 0 ? '위에서 보여줄 캐릭터를 선택하세요.' : <><a href="#/raids">이번주 어디를 갈까</a>에서 캐릭터를 불러오면 캐릭터별 항목이 나옵니다.</>}</p>
              : <div>
                <div className="gridhead" ref={head} onScroll={(e) => follow(e.currentTarget, body.current)}><table className="grid" role="presentation" style={width}>{cols}
                  <tbody><tr><td>캐릭터</td><td>레이드 (주 2회)</td>{perChar.map((t) => <td key={t.id} title={t.hint}>{t.label}{removeButton(t)}</td>)}</tr></tbody>
                </table></div>
                <div className="scroll" ref={body} onScroll={(e) => follow(e.currentTarget, head.current)}><table className="grid" style={width}>{cols}
                  <thead><tr>{['캐릭터', '레이드', ...perChar.map((t) => t.label)].map((x, i) => <th scope="col" key={i}><span className="sr">{x}</span></th>)}</tr></thead>
                  <tbody>{chars.map((c, i) => (
                    <tr key={charKey(c)}>
                      <th scope="row">{c.name}<small>{c.power === null ? '전투력 없음' : g(c.power)}</small></th>
                      <td className="raids">{plans[i].picks.map((p) => (
                        <label key={p.tier.raid} className={p.done ? 'done' : ''}>
                          <input type="checkbox" checked={p.done} onChange={(e) => setCheck(raidKey(c, p.tier.raid), e.target.checked ? p.gold : null)} />
                          <span>{RAID_NAMES[p.tier.raid]} <b className={`lv-${p.tier.level}`}>{p.tier.level}</b></span>
                        </label>
                      ))}{plans[i].picks.length === 0 && <span className="muted">갈 수 있는 레이드 없음</span>}</td>
                      {perChar.map((t) => <td key={t.id}><Check t={t} k={keyOf(t, c)} n={d.checks[keyOf(t, c)] ?? 0} name={`${c.name} ${t.label}`} /></td>)}
                    </tr>
                  ))}</tbody>
                </table></div>
              </div>}
          </section>
          {groups.map((name) => (
            <section key={name}><h2>{name}</h2>
              <ul className="tasks">{perRoster.filter((t) => groupOf(t) === name).map((t) => <li key={t.id}><Check t={t} k={keyOf(t)} n={d.checks[keyOf(t)] ?? 0} withLabel />{removeButton(t)}</li>)}</ul>
            </section>
          ))}
      <AddTask />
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

function AddTask() {
  const d = useData();
  const add = (more: Task[]) => update((x) => ({ ...x, tasks: [...x.tasks, ...more] }));
  const missing = DEFAULT_TASKS.filter((t) => isCurrent(t, Date.now()) && !d.tasks.some((x) => x.id === t.id));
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
