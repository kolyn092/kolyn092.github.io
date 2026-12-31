// 젬 가공 최적 행동 계산. 확률은 공식 '확률 정보 공개 > 젬 가공' 표를 따른다.
// 매 회차 서로 다른 가능성 4개가 (조건에 안 맞는 것을 뺀 뒤) 가중치대로 뽑히고, 가공하면 그중 하나가 25%로 적용된다.

export type Grade = '고급' | '희귀' | '영웅';
export const GRADES: Record<Grade, { attempts: number; rerolls: number }> = {
  고급: { attempts: 5, rerolls: 0 },
  희귀: { attempts: 7, rerolls: 1 },
  영웅: { attempts: 9, rerolls: 2 },
};
export const BASE_COST = 900;

export const GEM_TYPES = [
  { id: 'a', label: '안정 · 침식', will: 8, effects: ['공격력', '추가 피해', '낙인력', '아군 피해 강화'] },
  { id: 'b', label: '견고 · 왜곡', will: 9, effects: ['공격력', '보스 피해', '아군 피해 강화', '아군 공격 강화'] },
  { id: 'c', label: '불변 · 붕괴', will: 10, effects: ['추가 피해', '보스 피해', '낙인력', '아군 공격 강화'] },
] as const;
const DEALER = ['공격력', '추가 피해', '보스 피해'];
export type Role = '딜러' | '서포터';
export const isUseful = (effect: string, role: Role) => DEALER.includes(effect) === (role === '딜러');

export type Stat = 0 | 1 | 2 | 3; // 의지력, 포인트, 효과1, 효과2
export type Option =
  | { k: 'stat'; stat: Stat; d: number }
  | { k: 'change'; which: 0 | 1 }
  | { k: 'cost'; d: 1 | -1 }
  | { k: 'hold' }
  | { k: 'reroll'; d: 1 | 2 };

export interface GemState {
  /** 의지력 효율, 포인트, 효과1 Lv, 효과2 Lv */
  lv: [number, number, number, number];
  useful: [boolean, boolean];
  left: number;
  rerolls: number;
  /** 가공 비용 추가 비율: -1, 0, 1 (×100%) */
  cost: -1 | 0 | 1;
}

export interface Goal {
  will: number;
  point: number;
  /** 의지력 + 포인트 */
  core: number;
  /** 네 수치의 합 */
  total: number;
  /** 유효 효과 레벨 합 */
  useful: number;
}

export const meets = (s: Pick<GemState, 'lv' | 'useful'>, g: Goal) => {
  const [w, p, a, b] = s.lv;
  return w >= g.will && p >= g.point && w + p >= g.core && w + p + a + b >= g.total && (s.useful[0] ? a : 0) + (s.useful[1] ? b : 0) >= g.useful;
};

const UP = [0, 11.65, 4.4, 1.75, 0.45];
const DOWN = 3;

export function weight(o: Option): number {
  switch (o.k) {
    case 'stat': return o.d < 0 ? DOWN : UP[o.d];
    case 'change': return 3.25;
    case 'cost': return 1.75;
    case 'hold': return 1.75;
    case 'reroll': return o.d === 1 ? 2.5 : 0.75;
  }
}

export function available(o: Option, s: GemState): boolean {
  switch (o.k) {
    case 'stat': return s.lv[o.stat] + o.d >= 1 && s.lv[o.stat] + o.d <= 5;
    case 'cost': return s.left > 1 && s.cost !== o.d;
    case 'reroll': return s.left > 1;
    default: return true;
  }
}

/** 효과 변경 뒤의 유효 여부는 화면을 봐야 알 수 있으므로 changedUseful로 받는다. */
export function apply(o: Option, s: GemState, changedUseful = false): GemState {
  const n: GemState = { ...s, lv: [...s.lv], useful: [...s.useful], left: s.left - 1 };
  if (o.k === 'stat') n.lv[o.stat] += o.d;
  else if (o.k === 'change') n.useful[o.which] = changedUseful;
  else if (o.k === 'cost') n.cost = Math.max(-1, Math.min(1, n.cost + o.d)) as GemState['cost'];
  else if (o.k === 'reroll') n.rerolls += o.d;
  return n;
}

/** 레벨 조합이 같은 상태끼리 공유하는, 네 개짜리 묶음의 등장 확률 */
interface SetTable { idx: Uint8Array; prob: Float64Array; marginal: Float64Array }
const setTables = new Map<string, SetTable>();

export function setTable(weights: number[]): SetTable {
  const key = weights.join();
  const hit = setTables.get(key);
  if (hit) return hit;
  const m = weights.length;
  const W = weights.reduce((a, b) => a + b, 0);
  // f(S) = 처음 |S|번 뽑아 S가 될 확률 = Σ_j f(S\j) · w_j / (W - w(S\j))
  const w = weights;
  const f1 = (a: number) => w[a] / W;
  const f2 = new Float64Array(m * m);
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) f2[a * m + b] = f1(a) * w[b] / (W - w[a]) + f1(b) * w[a] / (W - w[b]);
  const f3 = new Float64Array(m * m * m);
  const add3 = (x: number, y: number, z: number) => f2[x * m + y] * w[z] / (W - w[x] - w[y]);
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) for (let c = b + 1; c < m; c++)
    f3[(a * m + b) * m + c] = add3(a, b, c) + add3(a, c, b) + add3(b, c, a);
  const idx: number[] = [];
  const prob: number[] = [];
  const marginal = new Float64Array(m);
  const add4 = (x: number, y: number, z: number, q: number) => f3[(x * m + y) * m + z] * w[q] / (W - w[x] - w[y] - w[z]);
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) for (let c = b + 1; c < m; c++) for (let d = c + 1; d < m; d++) {
    const p = add4(a, b, c, d) + add4(a, b, d, c) + add4(a, c, d, b) + add4(b, c, d, a);
    idx.push(a, b, c, d);
    prob.push(p);
    marginal[a] += p; marginal[b] += p; marginal[c] += p; marginal[d] += p;
  }
  const table = { idx: Uint8Array.from(idx), prob: Float64Array.from(prob), marginal };
  setTables.set(key, table);
  return table;
}

const REROLL_CAP = 5;

/** 목표 하나에 대한 달성 확률을 필요한 상태만 계산하고 기억한다. */
export class Solver {
  private memo = new Map<number, number>();
  constructor(readonly goal: Goal) {}

  private key(s: GemState) {
    const [w, p, a, b] = s.lv;
    return ((((((((w - 1) * 5 + p - 1) * 5 + a - 1) * 5 + b - 1) * 4 + (s.useful[0] ? 1 : 0) + (s.useful[1] ? 2 : 0)) * 3 + s.cost + 1) * (REROLL_CAP + 1)) + s.rerolls) * 10 + s.left;
  }

  private normalize(s: GemState): GemState {
    const useful: [boolean, boolean] = this.goal.useful > 0 ? s.useful : [false, false];
    let lv = s.lv;
    let u = useful;
    // 효과1과 효과2는 규칙이 같으므로 큰 쪽을 앞에 둔다.
    if (lv[2] < lv[3] || (lv[2] === lv[3] && !u[0] && u[1])) {
      lv = [lv[0], lv[1], lv[3], lv[2]];
      u = [u[1], u[0]];
    }
    return { lv, useful: u, left: s.left, rerolls: Math.min(s.rerolls, REROLL_CAP), cost: s.left <= 1 ? 0 : s.cost };
  }

  /** 항목이 뜨기 전, 최선으로 가공했을 때의 달성 확률 */
  value(state: GemState, rerollLocked = false): number {
    if (meets(state, this.goal)) return 1;
    if (state.left <= 0 || !this.reachable(state)) return 0;
    const s = this.normalize(state);
    const key = this.key(s);
    if (!rerollLocked) {
      const hit = this.memo.get(key);
      if (hit !== undefined) return hit;
    }
    const opts = ALL_BY_LEVEL(s);
    const vals = opts.map((o) => this.after(o, s));
    const table = setTable(opts.map(weight));
    let v = 0;
    if (s.rerolls === 0 || rerollLocked) {
      for (let i = 0; i < vals.length; i++) v += table.marginal[i] * vals[i];
      v /= 4;
    } else {
      const again = this.value({ ...s, rerolls: s.rerolls - 1 });
      const { idx, prob } = table;
      const floor = again * 4;
      for (let i = 0, j = 0; i < prob.length; i++, j += 4) {
        const sum = vals[idx[j]] + vals[idx[j + 1]] + vals[idx[j + 2]] + vals[idx[j + 3]];
        v += prob[i] * (sum > floor ? sum : floor);
      }
      v /= 4;
    }
    if (!rerollLocked) this.memo.set(key, v);
    return v;
  }

  /** 항목 하나가 적용된 뒤의 달성 확률 */
  after(o: Option, s: GemState): number {
    if (o.k !== 'change' || this.goal.useful === 0) return this.value(apply(o, s));
    // 효과 4종 중 유효 2종. 지금 붙은 두 효과를 뺀 나머지 2종에서 하나가 된다(같은 확률로 가정).
    const pUseful = (2 - Number(s.useful[0]) - Number(s.useful[1])) / 2;
    return (pUseful ? pUseful * this.value(apply(o, s, true)) : 0) + (pUseful < 1 ? (1 - pUseful) * this.value(apply(o, s, false)) : 0);
  }

  private reachable(s: GemState) {
    const g = this.goal;
    const [w, p, a, b] = s.lv;
    const need = Math.max(g.total - (w + p + a + b), g.core - w - p, Math.max(0, g.will - w) + Math.max(0, g.point - p));
    return need <= s.left * 4;
  }
}

const STATS: Stat[] = [0, 1, 2, 3];
/** 같은 레벨 구성은 같은 가중치 배열이 되도록 레벨 순으로 늘어놓는다. */
function ALL_BY_LEVEL(s: GemState): Option[] {
  const out: Option[] = [];
  for (const stat of [...STATS].sort((x, y) => s.lv[x] - s.lv[y])) for (const d of [1, 2, 3, 4, -1]) out.push({ k: 'stat', stat, d });
  out.push({ k: 'change', which: 0 }, { k: 'change', which: 1 }, { k: 'cost', d: 1 }, { k: 'cost', d: -1 }, { k: 'hold' }, { k: 'reroll', d: 1 }, { k: 'reroll', d: 2 });
  return out.filter((o) => available(o, s));
}

export interface Advice {
  met: boolean;
  /** 지금 뜬 4개로 가공할 때 */
  process: number;
  /** 다른 항목 보기를 쓸 때. 못 쓰면 null */
  reroll: number | null;
  /** 이 등급의 젬을 처음부터 가공할 때 */
  fresh: number;
  each: number[];
  /** 무엇이 적용돼도 목표가 유지되는지 */
  safe: boolean;
  best: 'finish' | 'process' | 'reroll' | 'giveup';
}

const solvers = new Map<string, Solver>();
function solverFor(goal: Goal) {
  const k = JSON.stringify(goal);
  let s = solvers.get(k);
  if (!s) {
    if (solvers.size > 8) solvers.clear();
    solvers.set(k, (s = new Solver(goal)));
  }
  return s;
}

export function advise(state: GemState, offered: Option[], goal: Goal, grade: Grade): Advice {
  const solver = solverFor(goal);
  const { attempts, rerolls } = GRADES[grade];
  const met = meets(state, goal);
  const each = offered.map((o) => solver.after(o, state));
  const process = each.reduce((a, b) => a + b, 0) / (each.length || 1);
  const canReroll = state.rerolls > 0 && state.left < attempts;
  const reroll = canReroll ? solver.value({ ...state, rerolls: state.rerolls - 1 }) : null;
  const start = (useful: [boolean, boolean]) => solver.value({ lv: [1, 1, 1, 1], useful, left: attempts, rerolls, cost: 0 }, true);
  // 처음 효과 2종은 4종 중 서로 다른 2종: 둘 다 유효 1/6, 하나만 4/6, 없음 1/6
  const fresh = goal.useful === 0 ? start([false, false]) : (start([true, true]) + 4 * start([true, false]) + start([false, false])) / 6;
  // 적용 즉시 목표가 유지되는지. 효과가 바뀌는 경우는 나쁜 쪽으로 본다.
  const safe = met && offered.length === 4 && offered.every((o) => meets(apply(o, state, false), goal));
  let best: Advice['best'] = 'process';
  if (met) best = 'finish';
  else if (reroll !== null && reroll > process + 1e-9) best = 'reroll';
  else if (process <= 0) best = 'giveup';
  return { met, process, reroll, fresh, each, safe, best };
}
