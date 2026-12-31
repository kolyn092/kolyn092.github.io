import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { captureSupported, startCapture, type Status } from '../lib/capture';
import type { Reading } from '../lib/vision';
import { BASE_COST, GEM_TYPES, GRADES, apply, available, isUseful, type Advice, type GemState, type Goal, type Grade, type Option, type Role, type Stat } from '../lib/gem';
import type { Request } from '../lib/gem.worker';

type Four = [number, number, number, number];
interface S { grade: Grade; type: number; role: Role; fx: [string, string]; lv: Four; left: number; rerolls: number; cost: -1 | 0 | 1; offered: Option[]; pending: 0 | 1 | null }

const start = (grade: Grade, type: number, role: Role, fx?: [string, string]): S => ({
  grade, type, role, fx: fx ?? [GEM_TYPES[type].effects[0], GEM_TYPES[type].effects[1]],
  lv: [1, 1, 1, 1], left: GRADES[grade].attempts, rerolls: GRADES[grade].rerolls, cost: 0, offered: [], pending: null,
});

const NONE: Goal = { will: 1, point: 1, core: 2, total: 4, useful: 0 };
const PRESETS: { id: string; label: string; hint: string; goal: Goal }[] = [
  { id: 'core9', label: '의지력+포인트 9', hint: '코어 17P를 노리는 젬', goal: { ...NONE, core: 9 } },
  { id: 'core8', label: '의지력+포인트 8', hint: '무난하게 쓸 젬', goal: { ...NONE, core: 8 } },
  { id: 'relic', label: '유물 젬', hint: '네 수치 합 16 이상', goal: { ...NONE, total: 16 } },
  { id: 'ancient', label: '고대 젬', hint: '네 수치 합 19 이상', goal: { ...NONE, total: 19 } },
];
const FIELDS: { k: keyof Goal; label: string; min: number; max: number }[] = [
  { k: 'will', label: '의지력 효율', min: 1, max: 5 },
  { k: 'point', label: '질서·혼돈 포인트', min: 1, max: 5 },
  { k: 'core', label: '의지력+포인트', min: 2, max: 10 },
  { k: 'total', label: '네 수치 합', min: 4, max: 20 },
  { k: 'useful', label: '유효 효과 레벨 합', min: 0, max: 10 },
];

const same = (a: Option, b: Option) => JSON.stringify(a) === JSON.stringify(b);
const pct = (x: number) => (x > 0 && x < 0.001 ? '0.1% 미만' : x > 0.999 && x < 1 ? '99.9%' : `${(x * 100).toFixed(1)}%`);

let worker: Worker | null = null;
const getWorker = () => (worker ??= new Worker(new URL('../lib/gem.worker.ts', import.meta.url), { type: 'module' }));

function useAdvice(state: GemState, offered: Option[], goal: Goal, grade: Grade, ready: boolean) {
  const [result, setResult] = useState<{ key: string; advice: Advice } | null>(null);
  const key = JSON.stringify([state, offered, goal, grade]);
  const seq = useRef(0);
  useEffect(() => {
    if (!ready) return;
    const id = ++seq.current;
    const w = getWorker();
    const on = (e: MessageEvent<{ id: number; advice: Advice }>) => { if (e.data.id === id) setResult({ key, advice: e.data.advice }); };
    w.addEventListener('message', on);
    const [s, o, g2, gr] = JSON.parse(key) as [GemState, Option[], Goal, Grade];
    w.postMessage({ id, state: s, offered: o, goal: g2, grade: gr } satisfies Request);
    return () => w.removeEventListener('message', on);
  }, [key, ready]);
  return ready && result?.key === key ? result.advice : null;
}

export function GemPage() {
  const [s, setS] = useState<S>(() => start('영웅', 0, '딜러'));
  const [history, setHistory] = useState<S[]>([]);
  const [goalId, setGoalId] = useState('core9');
  const [custom, setCustom] = useState<Goal>({ ...NONE, will: 4, point: 5 });

  const goal = goalId === 'custom' ? custom : PRESETS.find((p) => p.id === goalId)!.goal;
  const type = GEM_TYPES[s.type];
  const state: GemState = useMemo(() => ({ lv: s.lv, useful: [isUseful(s.fx[0], s.role), isUseful(s.fx[1], s.role)], left: s.left, rerolls: s.rerolls, cost: s.cost }), [s]);
  const finished = s.left === 0;
  const ready = s.pending === null && !finished && s.offered.length === 4;
  const advice = useAdvice(state, s.offered, goal, s.grade, ready);
  const names = ['의지력 효율', '포인트', s.fx[0], s.fx[1]];
  const total = s.lv.reduce((a, b) => a + b, 0);
  const rank = total >= 19 ? '고대' : total >= 16 ? '유물' : '전설';

  const go = (next: S) => { setHistory((h) => [...h.slice(-30), s]); setS(next); };
  const onReading = (r: Reading) => setS((x) => {
    const next: S = { ...x, grade: r.grade, type: r.type, fx: r.fx, lv: r.lv, left: r.left, rerolls: r.rerolls, cost: r.cost, offered: r.offered, pending: null };
    return JSON.stringify(next) === JSON.stringify(x) ? x : next;
  });
  const reset = (grade = s.grade, t = s.type, role = s.role) => { setHistory([]); setS(start(grade, t, role, t === s.type ? s.fx : undefined)); };
  const label = (o: Option) => {
    if (o.k === 'stat') return `${names[o.stat]} ${o.d > 0 ? '+' : '−'}${Math.abs(o.d)}`;
    if (o.k === 'change') return `${s.fx[o.which]} 변경`;
    if (o.k === 'cost') return `가공 비용 ${o.d > 0 ? '+' : '−'}100%`;
    return o.k === 'hold' ? '상태 유지' : `다른 항목 보기 +${o.d}`;
  };
  const toggle = (o: Option) => setS((x) => ({ ...x, offered: x.offered.some((y) => same(o, y)) ? x.offered.filter((y) => !same(o, y)) : x.offered.length < 4 ? [...x.offered, o] : x.offered }));
  const applied = (o: Option) => {
    const n = apply(o, state);
    go({ ...s, lv: n.lv, left: n.left, rerolls: n.rerolls, cost: n.cost, offered: [], pending: o.k === 'change' ? o.which : null });
  };
  const opt = (o: Option, text: string) => {
    const on = s.offered.some((y) => same(o, y));
    return <button type="button" key={text} className="opt" aria-pressed={on} aria-label={label(o)} disabled={!available(o, state) || (!on && s.offered.length >= 4)} onClick={() => toggle(o)}>{text}</button>;
  };

  const verdict = s.pending !== null ? <p className="muted">바뀐 효과를 고르세요.</p>
    : finished ? <><h2 className="verdict finish">가공을 모두 썼습니다</h2><p>합 {total}, {rank} 젬입니다.</p></>
    : !ready ? <p className="muted">항목을 {4 - s.offered.length}개 더 고르세요.</p>
    : !advice ? <p className="muted">계산하고 있습니다.</p>
    : <Result a={advice} />;

  return (
    <>
      <div className="title"><h1>젬 가공</h1>
        <div>
          <button type="button" disabled={!history.length} onClick={() => { setS(history[history.length - 1]); setHistory(history.slice(0, -1)); }}>되돌리기</button>
          <button type="button" onClick={() => reset()}>새 젬</button>
        </div>
      </div>
      <p className="lede">화면 인식을 켜거나, 게임 화면에 뜬 항목 4개를 직접 누르면 목표에 가장 가까워지는 행동을 알려줍니다.</p>
      <Recognizer onReading={onReading}>
        <p className="now">{type.label} · {names.map((n, i) => `${n} ${s.lv[i]}`).join(' · ')} · {s.left}회 남음</p>
        {verdict}
      </Recognizer>

      <div className="gem">
        <div>
          <section className="setup">
            <label>등급<select value={s.grade} onChange={(e) => reset(e.target.value as Grade)}>{Object.keys(GRADES).map((x) => <option key={x}>{x}</option>)}</select></label>
            <label>젬<select value={s.type} onChange={(e) => reset(s.grade, Number(e.target.value))}>{GEM_TYPES.map((x, i) => <option key={x.id} value={i}>{x.label}</option>)}</select></label>
            <label>역할<select value={s.role} onChange={(e) => setS({ ...s, role: e.target.value as Role })}><option>딜러</option><option>서포터</option></select></label>
            <label>목표<select value={goalId} onChange={(e) => setGoalId(e.target.value)}>{PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}<option value="custom">직접 정하기</option></select></label>
          </section>
          {goalId === 'custom'
            ? <div className="goal">{FIELDS.map((f) => (
                <label key={f.k}>{f.label}<select value={custom[f.k]} onChange={(e) => setCustom({ ...custom, [f.k]: Number(e.target.value) })}>
                  {Array.from({ length: f.max - f.min + 1 }, (_, i) => f.min + i).map((v) => <option key={v} value={v}>{v === f.min ? '상관없음' : `${v} 이상`}</option>)}
                </select></label>))}</div>
            : <p className="muted">{PRESETS.find((p) => p.id === goalId)!.hint}</p>}

          <section>
            <h2>지금 젬 <small>합 {total} · {rank}</small></h2>
            <div className="stats">
              {([0, 1, 2, 3] as Stat[]).map((i) => (
                <div key={i} className="stat">
                  {i < 2 ? <span>{names[i]}</span> : (
                    <select aria-label={`효과 ${i - 1}`} value={s.fx[i - 2]} onChange={(e) => { const fx = [...s.fx] as [string, string]; if (e.target.value === fx[3 - i]) fx[3 - i] = fx[i - 2]; fx[i - 2] = e.target.value; setS({ ...s, fx }); }}>
                      {type.effects.map((x) => <option key={x}>{x}</option>)}
                    </select>
                  )}
                  <div className="pips" role="group" aria-label={`${names[i]} 레벨`}>{[1, 2, 3, 4, 5].map((v) => (
                    <button type="button" key={v} className={v <= s.lv[i] ? 'on' : ''} aria-label={`${v}`} aria-pressed={v === s.lv[i]} onClick={() => setS({ ...s, offered: [], lv: s.lv.map((x, j) => (j === i ? v : x)) as Four })}>{v}</button>
                  ))}</div>
                </div>
              ))}
              <Stepper label="남은 가공" v={s.left} min={0} max={GRADES[s.grade].attempts} on={(left) => setS({ ...s, left, offered: [] })} />
              <Stepper label="다른 항목 보기" v={s.rerolls} min={0} max={9} on={(rerolls) => setS({ ...s, rerolls })} />
              <label className="stat"><span>이번 가공 비용</span><select value={s.cost} onChange={(e) => setS({ ...s, cost: Number(e.target.value) as S['cost'], offered: [] })}>
                {([-1, 0, 1] as const).map((c) => <option key={c} value={c}>{(BASE_COST * (1 + c)).toLocaleString('ko-KR')}G</option>)}
              </select></label>
            </div>
          </section>
        </div>

        <div>
          {s.pending !== null ? (
            <section><h2>어떤 효과로 바뀌었나요?</h2>
              <div className="row">{type.effects.filter((x) => !s.fx.includes(x)).map((x) => (
                <button type="button" key={x} onClick={() => { const fx = [...s.fx] as [string, string]; fx[s.pending!] = x; setS({ ...s, fx, pending: null }); }}>{x}</button>
              ))}</div>
            </section>
          ) : finished ? (
            <section className="advice"><h2>가공을 모두 썼습니다</h2><p>합 {total}, {rank} 젬입니다. 새 젬을 누르면 처음부터 시작합니다.</p></section>
          ) : (
            <>
              <section>
                <h2>화면에 뜬 항목 <small>{s.offered.length}/4</small></h2>
                <div className="palette">
                  {([0, 1, 2, 3] as Stat[]).map((i) => (
                    <div key={i} className="prow"><span>{names[i]}</span>
                      <div>{[-1, 1, 2, 3, 4].map((v) => opt({ k: 'stat', stat: i, d: v }, v > 0 ? `+${v}` : '−1'))}{i >= 2 && opt({ k: 'change', which: (i - 2) as 0 | 1 }, '변경')}</div>
                    </div>
                  ))}
                  <div className="prow"><span>기타</span><div>
                    {opt({ k: 'cost', d: 1 }, '비용 +100%')}{opt({ k: 'cost', d: -1 }, '비용 −100%')}{opt({ k: 'hold' }, '상태 유지')}{opt({ k: 'reroll', d: 1 }, '보기 +1')}{opt({ k: 'reroll', d: 2 }, '보기 +2')}
                  </div></div>
                </div>
              </section>
              <section className="advice" aria-live="polite">
                {verdict}
              </section>
              {ready && (
                <section><h2>게임에서 한 행동</h2>
                  <div className="outcomes">
                    {s.offered.map((o, i) => <button type="button" key={i} onClick={() => applied(o)}><span>{label(o)} 적용됨</span>{advice && <small>이후 {pct(advice.each[i])}</small>}</button>)}
                    <button type="button" disabled={s.rerolls < 1 || s.left >= GRADES[s.grade].attempts} onClick={() => go({ ...s, rerolls: s.rerolls - 1, offered: [] })}><span>다른 항목 보기를 썼음</span></button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
      <details className="add"><summary>계산 방식</summary>
        <p>게임의 공식 젬 가공 확률표로 남은 횟수 끝까지의 경우를 모두 계산합니다. 효과가 바뀔 때 나머지 두 효과는 같은 확률로 나온다고 보고, 다른 항목 보기는 5회까지만 계산에 넣습니다. 가공 비용은 추천에 반영하지 않습니다.</p>
      </details>
    </>
  );
}

const STATUS: Record<Status['s'], string> = {
  loading: '글자 인식을 준비하고 있습니다', searching: '젬 가공 창을 찾고 있습니다', reading: '읽고 있습니다',
  ok: '인식 중', partial: '', error: '',
};

/** 화면 공유 켜기와, 추천을 게임 위에 띄우는 작은 창 */
function Recognizer({ onReading, children }: { onReading: (r: Reading) => void; children: ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [pip, setPip] = useState<Window | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const alive = useRef(true);
  const handler = useRef(onReading);
  handler.current = onReading;
  const pipApi = (window as unknown as { documentPictureInPicture?: { requestWindow(o: { width: number; height: number }): Promise<Window> } }).documentPictureInPicture;

  useEffect(() => { alive.current = true; return () => { alive.current = false; stop.current?.(); }; }, []);
  useEffect(() => () => pip?.close(), [pip]);

  async function begin() {
    setStatus({ s: 'loading' });
    try {
      const end = await startCapture(setStatus, (r) => handler.current(r), () => { stop.current = null; setStatus((x) => (x?.s === 'error' ? x : null)); });
      if (alive.current) stop.current = end; else end();
    } catch (e) {
      const denied = e instanceof DOMException && e.name === 'NotAllowedError';
      setStatus(denied ? null : { s: 'error', message: '화면 공유를 시작하지 못했습니다. 다시 눌러 보세요.' });
    }
  }
  async function popOut() {
    const w = await pipApi!.requestWindow({ width: 380, height: 240 });
    // 새 창은 주소가 달라 상대 경로를 못 찾으므로 규칙 자체를 옮긴다.
    for (const sheet of document.styleSheets) {
      const style = w.document.createElement('style');
      style.textContent = [...sheet.cssRules].map((r) => r.cssText).join('\n').replace(/url\("(?!https?:|data:)([^"]+)"\)/g, (_, u: string) => `url("${new URL(u, sheet.href ?? location.href).href}")`);
      w.document.head.append(style);
    }
    w.document.body.className = 'pip';
    w.addEventListener('pagehide', () => setPip(null));
    setPip(w);
  }

  if (!captureSupported()) return <p className="muted">화면 인식은 PC의 크롬이나 엣지에서 쓸 수 있습니다.</p>;
  const on = status !== null && status.s !== 'error';
  const text = status?.s === 'partial' ? `못 읽은 값: ${status.missing.join(', ')}` : status?.s === 'error' ? status.message : status ? STATUS[status.s] : '';
  return (
    <div className="scan">
      {on ? <button type="button" onClick={() => stop.current?.()}>화면 인식 끄기</button> : <button type="button" className="primary" onClick={begin}>화면 인식 켜기</button>}
      {pipApi && !pip && <button type="button" onClick={popOut}>작은 창으로 띄우기</button>}
      <p role="status" className={status?.s === 'partial' || status?.s === 'error' ? 'warn' : status?.s === 'ok' ? 'live' : 'muted'}>{text || '공유할 화면으로 로스트아크 창을 고르세요. 화면은 이 PC 안에서만 처리됩니다.'}</p>
      {pip && createPortal(<div className="advice"><p className="pipstate">{text}</p>{children}</div>, pip.document.body)}
    </div>
  );
}

function Result({ a }: { a: Advice }) {
  const text = {
    finish: a.safe ? '한 번 더 가공해도 됩니다' : '가공 완료',
    process: '가공하기', reroll: '다른 항목 보기', giveup: '목표 달성 불가',
  }[a.best];
  const why = {
    finish: a.safe ? '이미 목표를 이뤘고, 이번에 무엇이 적용돼도 목표가 유지됩니다.' : '목표를 이뤘습니다. 더 가공하면 목표에서 벗어날 수 있습니다.',
    process: '지금 뜬 항목으로 가공하는 편이 가장 유리합니다.',
    reroll: '지금 항목보다 새로 뽑는 편이 유리합니다.',
    giveup: '남은 횟수로는 목표에 닿지 않습니다. 목표를 낮추거나 초기화권을 쓰세요.',
  }[a.best];
  return (
    <>
      <h2 className={`verdict ${a.best}`}>{text}</h2>
      <p>{why}</p>
      {!a.met && (
        <dl>
          <div><dt>지금 가공</dt><dd>{pct(a.process)}</dd></div>
          <div><dt>다른 항목 보기</dt><dd>{a.reroll === null ? '사용 불가' : pct(a.reroll)}</dd></div>
          <div><dt>같은 등급 새 젬</dt><dd>{pct(a.fresh)}</dd></div>
        </dl>
      )}
    </>
  );
}

function Stepper({ label, v, min, max, on }: { label: string; v: number; min: number; max: number; on: (v: number) => void }) {
  return (
    <div className="stat"><span>{label}</span>
      <div className="stepper"><button type="button" aria-label={`${label} 줄이기`} disabled={v <= min} onClick={() => on(v - 1)}>−</button><b>{v}회</b><button type="button" aria-label={`${label} 늘리기`} disabled={v >= max} onClick={() => on(v + 1)}>+</button></div>
    </div>
  );
}
