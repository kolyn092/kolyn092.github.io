import { ApiError, call, num } from './api';

/** 공식 API V11의 /armories/characters/{이름} 응답을 화면에 쓰기 좋게 바꾼 것 */
export interface Section { title: string; lines: string[] }
export interface Gear { slot: string; name: string; grade: string; icon: string; itemLevel: string; enhance: number; enchant: number; detail: Section[] }
export interface Gem { kind: '피해' | '가속'; level: number; grade: string; skill: string; icon: string }
export interface Spec {
  name: string; server: string; cls: string; image: string; title: string; guild: string;
  itemLevel: string; power: string; level: number; expedition: number; honor: number; town: string;
  stats: { name: string; value: string }[];
  engravings: { name: string; grade: string; level: number; enhance: number; text: string }[];
  arkTitle: string;
  styles: { name: string; icon: string }[];
  arkStats: { name: string; point: number; icon: string }[];
  gems: Gem[];
  gear: Gear[];
  grid: { name: string; icon: string; grade: string; point: number; active: number; gems: number; detail: Section[] }[];
  gridEffects: { name: string; level: number; text: string }[];
  skills: { name: string; icon: string; level: number; type: string; tripods: string[] }[];
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const int = (v: unknown) => num(/\d[\d,]*(\.\d+)?/.exec(str(v))?.[0]) ?? 0;

/** 툴팁의 HTML을 글자만 남긴다. 화면에는 React가 글자로만 넣으므로 태그가 실행되지 않는다. */
export const plain = (html: string) => html
  .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

const SKIP_KEYS = /icon|image|slotData/i;
function texts(v: unknown): string[] {
  if (typeof v === 'string') return plain(v).split('\n').filter((s) => /[가-힣]/.test(s));
  if (Array.isArray(v)) return v.flatMap(texts);
  return Object.entries(obj(v)).flatMap(([k, x]) => (SKIP_KEYS.test(k) ? [] : texts(x)));
}

/** 툴팁 JSON을 제목 있는 묶음으로 푼다. 모르는 형태는 글자만 모으고, JSON이 아니면 본문으로 다룬다. */
export function tooltip(raw: unknown): Section[] {
  const s = str(raw);
  if (!s) return [];
  let json: unknown;
  try { json = JSON.parse(s); } catch { return [{ title: '', lines: texts(s) }].filter((x) => x.lines.length > 0); }
  const out: Section[] = [];
  for (const el of Object.values(obj(json))) {
    const { type, value } = obj(el);
    if (type === 'NameTagBox') continue;
    const v = obj(value);
    const paired = typeof v.Element_000 === 'string' && typeof v.Element_001 === 'string';
    const title = paired ? plain(v.Element_000 as string).replace(/\n/g, ' ') : '';
    const lines = texts(paired ? v.Element_001 : value);
    if (lines.length === 0) continue;
    const last = out[out.length - 1];
    if (!title && last && !last.title) last.lines.push(...lines);
    else out.push({ title, lines });
  }
  return out;
}

const flat = (d: Section[]) => d.flatMap((s) => s.lines).join('\n');
const itemLevelOf = (d: Section[]) => /아이템 레벨\s*([\d,.]*\d)/.exec(flat(d))?.[1] ?? '';

export function toSpec(raw: Raw): Spec | null {
  const p = obj(raw.ArmoryProfile);
  if (!p.CharacterName) return null;
  const ark = obj(raw.ArkPassive);
  const grid = obj(raw.ArkGrid);
  const skills = list(raw.ArmorySkills);
  const gem = (kind: Gem['kind'], v: unknown, skill: string): Gem[] => {
    const r = obj(v);
    return r.Name || r.Level ? [{ kind, level: int(r.Level), grade: str(r.Grade), skill, icon: str(r.Icon) }] : [];
  };
  const lv = num(p.TownLevel);
  return {
    name: str(p.CharacterName), server: str(p.ServerName), cls: str(p.CharacterClassName), image: str(p.CharacterImage),
    title: plain(str(p.Title)), guild: str(p.GuildName), itemLevel: str(p.ItemAvgLevel), power: str(p.CombatPower),
    level: int(p.CharacterLevel), expedition: int(p.ExpeditionLevel), honor: int(p.HonorPoint),
    town: [str(p.TownName), lv ? `Lv.${lv}` : ''].filter(Boolean).join(' '),
    stats: list(p.Stats).map((s) => ({ name: str(s.Type), value: str(s.Value) })),
    engravings: list(obj(raw.ArmoryEngraving).Effects).map((e) => ({ name: str(e.Name), grade: str(e.Grade), level: int(e.Level), enhance: int(e.EnhanceLevel), text: plain(str(e.Description)) })),
    arkTitle: str(ark.Title),
    styles: list(ark.Styles).filter((s) => s.IsLearned).map((s) => ({ name: str(s.Name), icon: str(s.Icon) })),
    arkStats: list(ark.Stats).map((s) => ({ name: str(s.Name), point: int(s.Point), icon: str(s.Icon) })),
    gems: skills.flatMap((s) => [...gem('피해', s.DamageGem, str(s.Name)), ...gem('가속', s.HasteGem, str(s.Name))])
      .sort((a, b) => a.kind.localeCompare(b.kind) * -1 || b.level - a.level),
    gear: list(raw.ArmoryEquipment).map((e) => {
      const detail = tooltip(e.Tooltip);
      return { slot: str(e.Type), name: plain(str(e.Name)), grade: str(e.Grade), icon: str(e.Icon), itemLevel: itemLevelOf(detail), enhance: int(e.EnhanceLevel), enchant: int(e.EnchantLevel), detail };
    }),
    grid: list(grid.Slots).map((s) => ({ name: plain(str(s.Name)), icon: str(s.Icon), grade: str(s.Grade), point: int(s.Point), active: list(s.Gems).filter((x) => x.IsActive).length, gems: list(s.Gems).length, detail: tooltip(s.Tooltip) })),
    gridEffects: list(grid.Effects).map((e) => ({ name: str(e.Name), level: int(e.Level), text: flat(tooltip(e.Tooltip)) })),
    skills: skills.map((s) => ({ name: str(s.Name), icon: str(s.Icon), level: int(s.Level), type: str(s.Type), tripods: list(s.Tripods).filter((t) => t.IsSelected).map((t) => str(t.Name)), gem: !!(s.DamageGem || s.HasteGem) }))
      .filter((s) => s.level > 1 || s.tripods.length > 0 || s.gem).sort((a, b) => b.level - a.level)
      .map(({ gem: _, ...s }) => s),
  };
}

const cache = new Map<string, { at: number; spec: Spec }>();
/** 같은 방문 동안 이미 본 캐릭터는 다시 요청하지 않는다. */
export async function fetchSpec(name: string, key: string, fresh = false) {
  const id = name.toLowerCase();
  const hit = cache.get(id);
  if (hit && !fresh) return hit;
  const raw = await call<Raw>(`/armories/characters/${encodeURIComponent(name)}`, key);
  const spec = raw && toSpec(raw);
  if (!spec) throw new ApiError(`'${name}' 캐릭터를 찾지 못했습니다. 캐릭터명을 확인하세요.`);
  const entry = { at: Date.now(), spec };
  cache.set(id, entry);
  return entry;
}
