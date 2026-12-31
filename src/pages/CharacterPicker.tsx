import { charKey, rosterOf, update, useData, type Character } from '../lib/store';

/** 이 화면에 보여 줄 캐릭터를 고른다. 화면마다 따로 저장한다. */
export function CharacterPicker({ field, isShown }: { field: 'inRoster' | 'inChecklist'; isShown: (c: Character) => boolean }) {
  const d = useData();
  const roster = [...rosterOf(d)].sort((a, b) => (b.power ?? -1) - (a.power ?? -1) || b.itemLevel - a.itemLevel);
  const shown = roster.filter(isShown).length;
  const all = shown === roster.length;
  const set = (keys: string[], on: boolean) =>
    update((x) => ({ ...x, characters: x.characters.map((c) => (keys.includes(charKey(c)) ? { ...c, [field]: on } : c)) }));
  if (roster.length === 0) return null;
  return (
    <details className="picker">
      <summary>보여줄 캐릭터 {shown}/{roster.length}</summary>
      <label className="all"><input type="checkbox" checked={all} ref={(el) => { if (el) el.indeterminate = shown > 0 && !all; }} onChange={() => set(roster.map(charKey), !all)} />전체 선택</label>
      <ul>{roster.map((c) => (
        <li key={charKey(c)}><label><input type="checkbox" checked={isShown(c)} onChange={(e) => set([charKey(c)], e.target.checked)} /><span>{c.name}{c.power !== null && <small>{c.power.toLocaleString('ko-KR')}</small>}</span></label></li>
      ))}</ul>
    </details>
  );
}
