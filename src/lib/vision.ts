// 게임의 젬 가공 창 읽기. '다음 항목 중 무작위로 적용됩니다.' 문장을 찾아 그 위치와 폭을 기준으로 나머지 칸을 잘라 읽는다.
// 좌표는 2026-12 공식 게임 가이드의 가공 창 이미지에서 쟀다(문장 폭 172px 기준).
import { GEM_TYPES, GRADES, available, type Grade, type Option, type Stat } from './gem';

export interface Pixels { data: Uint8ClampedArray | Uint8Array; width: number; height: number }
export interface Gray { data: Uint8Array; width: number; height: number }
export interface Word { text: string; x0: number; y0: number; x1: number; y1: number }
export interface Ocr {
  /** 한 줄 읽기 */
  line(img: Gray): Promise<string>;
  /** 1~5 숫자 하나 읽기 */
  digit(img: Gray): Promise<string>;
  /** 화면 전체에서 단어와 위치 찾기 */
  page(img: Gray): Promise<Word[][]>;
}
export interface Anchor { x: number; y: number; w: number }

export interface Reading {
  type: number;
  fx: [string, string];
  lv: [number, number, number, number];
  grade: Grade;
  left: number;
  rerolls: number;
  cost: -1 | 0 | 1;
  offered: Option[];
}
export interface ReadResult { reading: Reading | null; missing: string[] }

type Ink = 'white' | 'bright' | 'warm';
interface Prep { ink: Ink; lo: number; hi: number }

const inkOf = (ink: Ink, r: number, g: number, b: number) =>
  ink === 'white' ? Math.min(r, g, b) : ink === 'warm' ? Math.min(r, g) : Math.max(r, g, b);

/** 글자 색만 검게 남기고 확대한다. */
export function prepare(img: Pixels, cx: number, cy: number, w: number, h: number, height: number, p: Prep): Gray {
  const k = Math.max(1, height / h);
  const W = Math.round(w * k);
  const H = Math.round(h * k);
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;
  const pad = 10;
  const out = new Uint8Array((W + pad * 2) * (H + pad * 2)).fill(255);
  const at = (x: number, y: number) => {
    const xi = Math.max(0, Math.min(img.width - 1, x));
    const yi = Math.max(0, Math.min(img.height - 1, y));
    const i = (yi * img.width + xi) * 4;
    return inkOf(p.ink, img.data[i], img.data[i + 1], img.data[i + 2]);
  };
  for (let y = 0; y < H; y++) {
    const sy = y0 + (y + 0.5) / k - 0.5;
    const yi = Math.floor(sy);
    const fy = sy - yi;
    for (let x = 0; x < W; x++) {
      const sx = x0 + (x + 0.5) / k - 0.5;
      const xi = Math.floor(sx);
      const fx = sx - xi;
      const v = (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
      out[(y + pad) * (W + pad * 2) + x + pad] = 255 - Math.max(0, Math.min(1, (v - p.lo) / (p.hi - p.lo))) * 255;
    }
  }
  return { data: out, width: W + pad * 2, height: H + pad * 2 };
}

/** 가장 진한 글자가 검정이 되도록 늘린다. 흐린 획이 끊겨 다른 숫자로 보이는 일을 막는다. */
function stretch(g: Gray): Gray {
  const hist = new Uint32Array(256);
  for (const v of g.data) hist[v]++;
  let dark = 0;
  for (let n = 0; dark < 200; dark++) { n += hist[dark]; if (n > g.data.length * 0.015) break; }
  if (dark > 0) for (let i = 0; i < g.data.length; i++) g.data[i] = Math.max(0, ((g.data[i] - dark) * 255) / (255 - dark));
  return g;
}

// --- 글자 비교: 한글을 자모로 풀어 편집 거리로 가장 가까운 문구를 고른다. OCR이 '젬'을 '젝'으로 읽어도 맞춘다.
const jamo = (s: string) => {
  const out: number[] = [];
  for (const ch of s.replace(/[\s.,:|]/g, '')) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) { out.push(1000 + Math.floor(c / 588), 2000 + Math.floor((c % 588) / 28)); if (c % 28) out.push(3000 + (c % 28)); }
    else out.push(ch.charCodeAt(0));
  }
  return out;
};
function distance(a: number[], b: number[]) {
  let row = b.map((_, i) => i + 1);
  row.unshift(0);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** 0(다름)~1(같음) */
export function similarity(a: string, b: string) {
  const x = jamo(a);
  const y = jamo(b);
  return 1 - distance(x, y) / Math.max(x.length, y.length, 1);
}
export function closest(text: string, words: readonly string[], min = 0.6): string | null {
  let best: string | null = null;
  let score = min;
  for (const w of words) {
    const s = similarity(text, w);
    if (s >= score) { score = s + 1e-9; best = w; }
  }
  return best;
}

// --- 기준 문장 찾기
const SENTENCE = '다음 항목 중 무작위로 적용됩니다.';

export function findAnchor(lines: Word[][]): Anchor | null {
  let best: { s: number; a: Anchor } | null = null;
  for (const line of lines) for (let i = 0; i < line.length; i++) for (let j = i + 1; j < Math.min(line.length, i + 9); j++) {
    const part = line.slice(i, j + 1);
    const s = similarity(part.map((w) => w.text).join(''), SENTENCE);
    if (s < 0.7 || (best && s <= best.s)) continue;
    const x0 = part[0].x0;
    const x1 = part[part.length - 1].x1;
    best = { s, a: { x: (x0 + x1) / 2, y: (Math.min(...part.map((w) => w.y0)) + Math.max(...part.map((w) => w.y1))) / 2, w: x1 - x0 } };
  }
  return best?.a ?? null;
}

export async function locate(img: Pixels, ocr: Ocr): Promise<Anchor | null> {
  // 고해상도 화면은 줄여서 찾고, 작은 화면은 키워서 찾는다.
  const zoom = Math.max(1, Math.min(2, 1080 / img.height)) * Math.min(1, 1300 / img.height);
  for (const [x0, x1, y0, y1] of [[0.15, 0.85, 0.4, 0.95], [0, 1, 0, 1]]) {
    const w = (x1 - x0) * img.width;
    const h = (y1 - y0) * img.height;
    const page = zoom >= 1
      ? prepare(img, (x0 + x1) / 2 * img.width, (y0 + y1) / 2 * img.height, w, h, h * zoom, { ink: 'white', lo: 90, hi: 210 })
      : shrink(prepare(img, (x0 + x1) / 2 * img.width, (y0 + y1) / 2 * img.height, w, h, h, { ink: 'white', lo: 90, hi: 210 }), zoom);
    const a = findAnchor(await ocr.page(page));
    if (a) {
      const pad = zoom >= 1 ? 10 : 10 * zoom;
      return refine(img, { x: (a.x - pad) / zoom + x0 * img.width, y: (a.y - pad) / zoom + y0 * img.height, w: a.w / zoom });
    }
  }
  return null;
}

/** OCR이 문장 끝을 잘라먹는 일이 있어, 실제 글자 픽셀로 양 끝과 위아래를 다시 잰다. */
function refine(img: Pixels, a: Anchor): Anchor {
  const half = Math.ceil(a.w * 0.055);
  const yc = Math.round(a.y);
  const ink = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return false;
    const i = (y * img.width + x) * 4;
    return Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) > 140;
  };
  const column = (x: number) => { for (let y = yc - half; y <= yc + half; y++) if (ink(x, y)) return true; return false; };
  const gap = a.w * 0.09;
  const edge = (dir: 1 | -1) => {
    let last = Math.round(a.x);
    for (let x = last; Math.abs(x - last) <= gap && x >= 0 && x < img.width; x += dir) if (column(x)) last = x;
    return last;
  };
  const l = edge(-1);
  const r = edge(1);
  let top = yc + half;
  let bottom = yc - half;
  for (let y = yc - half; y <= yc + half; y++) for (let x = l; x <= r; x++) if (ink(x, y)) { top = Math.min(top, y); bottom = Math.max(bottom, y); break; }
  const w = r - l + 1;
  return w > a.w * 0.8 && w < a.w * 1.8 ? { x: (l + r) / 2, y: (top + bottom) / 2, w } : a;
}

/** 면적 평균 축소 */
function shrink(g: Gray, zoom: number): Gray {
  const W = Math.floor(g.width * zoom);
  const H = Math.floor(g.height * zoom);
  const data = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let sum = 0;
    let n = 0;
    for (let sy = Math.floor(y / zoom); sy < (y + 1) / zoom && sy < g.height; sy++)
      for (let sx = Math.floor(x / zoom); sx < (x + 1) / zoom && sx < g.width; sx++) { sum += g.data[sy * g.width + sx]; n++; }
    data[y * W + x] = sum / n;
  }
  return { data, width: W, height: H };
}

// --- 칸 위치: 기준 문장 가운데에서의 거리와 크기
type Box = [number, number, number, number];
const BASE = 172;
const BOX = {
  name: [0, -319, 132, 20] as Box,
  sum: [0, -291, 112, 20] as Box,
  fx: [[-70, -138, 96, 18], [73, -138, 100, 18]] as Box[],
  // 수치: 의지력, 포인트, 왼쪽 효과(Lv. n), 오른쪽 효과(Lv. n)
  lv: [[0, -180, 22, 17], [0, -68, 22, 17], [-68, -123, 60, 17], [75, -123, 60, 17]] as Box[],
  options: [-148, -50, 47, 144],
  reroll: [243, 44, 80, 22] as Box,
  cost: [207, 89, 56, 20] as Box,
  go: [98, 179, 130, 22] as Box,
};

/** 화면이 바뀌었는지 볼 때 쓰는 요약값. 글자 칸만 본다. */
export function signature(img: Pixels, a: Anchor): number[] {
  const k = a.w / BASE;
  const boxes: Box[] = [BOX.name, BOX.sum, ...BOX.fx, ...BOX.lv, BOX.reroll, BOX.cost, BOX.go,
    ...BOX.options.flatMap((x): Box[] => [[x, 33, 92, 18], [x, 51, 92, 18]]), [0, 0, BASE, 18]];
  return boxes.flatMap(([x, y, w, h]) => [0, 1, 2, 3].map((part) => {
    let ink = 0;
    let n = 0;
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w / 4; dx++) {
      const px = Math.round(a.x + (x - w / 2 + part * w / 4 + dx) * k);
      const py = Math.round(a.y + (y - h / 2 + dy) * k);
      if (px < 0 || py < 0 || px >= img.width || py >= img.height) continue;
      const i = (py * img.width + px) * 4;
      if (Math.min(img.data[i], img.data[i + 1]) > 170) ink++;
      n++;
    }
    return n ? ink / n : 0;
  }));
}
export const changed = (a: number[], b: number[]) => a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]) > 0.035);

const EFFECTS = [...new Set(GEM_TYPES.flatMap((t) => [...t.effects]))];
const GEM_NAMES = ['안정', '침식', '견고', '왜곡', '불변', '붕괴'];
const WHITE: Prep[] = [{ ink: 'white', lo: 110, hi: 220 }, { ink: 'white', lo: 70, hi: 180 }, { ink: 'white', lo: 150, hi: 235 }];
const BRIGHT: Prep[] = [{ ink: 'bright', lo: 110, hi: 220 }, { ink: 'bright', lo: 140, hi: 235 }, { ink: 'white', lo: 60, hi: 160 }];
const WARM: Prep[] = [{ ink: 'warm', lo: 130, hi: 215 }, { ink: 'warm', lo: 100, hi: 190 }, { ink: 'warm', lo: 155, hi: 225 }];

const digits = (t: string) => t.replace(/[lI|」]/g, '1').replace(/[Oo]/g, '0');

interface Run { x0: number; x1: number; y0: number; y1: number }
/** 세로로 빈 열을 경계로 글자 덩어리를 나눈다. */
function runs(g: Gray): Run[] {
  const out: Run[] = [];
  let cur: Run | null = null;
  for (let x = 0; x < g.width; x++) {
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < g.height; y++) if (g.data[y * g.width + x] < 150) { if (top < 0) top = y; bottom = y; }
    if (top < 0) { if (cur) out.push(cur); cur = null; continue; }
    cur = cur ? { x0: cur.x0, x1: x, y0: Math.min(cur.y0, top), y1: Math.max(cur.y1, bottom) } : { x0: x, x1: x, y0: top, y1: bottom };
  }
  if (cur) out.push(cur);
  return out;
}
function cut(g: Gray, r: Run): Gray {
  const m = 14;
  const width = r.x1 - r.x0 + 1 + m * 2;
  const height = r.y1 - r.y0 + 1 + m * 2;
  const data = new Uint8Array(width * height).fill(255);
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) data[(y - r.y0 + m) * width + x - r.x0 + m] = g.data[y * g.width + x];
  return { data, width, height };
}
/** 덩어리 하나를 숫자로. '1'은 세로 막대라 모양으로 가린다. */
async function digitOf(g: Gray, r: Run, ocr: Ocr): Promise<number | null> {
  const w = r.x1 - r.x0 + 1;
  const h = r.y1 - r.y0 + 1;
  if (h < g.height * 0.25) return null;
  if (w < h * 0.36) return 1;
  const d = +(await ocr.digit(cut(g, r))).trim().slice(0, 1);
  return d >= 1 && d <= 5 ? d : null;
}
/** 숫자 칸: 가운데에 가장 가까운, 글자 높이만 한 덩어리 */
async function centerDigit(g: Gray, ocr: Ocr) {
  const c = g.width / 2;
  const r = runs(g).filter((x) => x.y1 - x.y0 > g.height * 0.25).sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - c) - Math.abs((b.x0 + b.x1) / 2 - c))[0];
  return r ? digitOf(g, r, ocr) : null;
}
/** '+2 증가'에서는 '+' 다음, 'Lv. 1 증가'에서는 마침표 다음 덩어리가 숫자다. */
async function leadingDigit(g: Gray, level: boolean, ocr: Ocr) {
  const all = runs(g);
  const tall = (x: Run) => (x.y1 - x.y0) / g.height;
  const at = level ? all.findIndex((x, i) => i > 0 && tall(x) < 0.13 && x.y0 > g.height / 2) : 0;
  const next = at < 0 ? undefined : all.slice(at + 1, at + 3).find((x) => tall(x) > 0.28);
  return next ? digitOf(g, next, ocr) : null;
}

export async function read(img: Pixels, a: Anchor, ocr: Ocr): Promise<ReadResult> {
  const k = a.w / BASE;
  const missing: string[] = [];
  const crop = ([x, y, w, h]: Box, p: Prep, height = 72) => stretch(prepare(img, a.x + x * k, a.y + y * k, w * k, h * k, height, p));
  /** 전처리를 바꿔 가며 해석될 때까지 읽는다. */
  const tryRead = async <T>(box: Box, preps: Prep[], parse: (t: string) => T | null): Promise<T | null> => {
    for (const p of preps) {
      const v = parse(await ocr.line(crop(box, p)));
      if (v !== null) return v;
    }
    return null;
  };

  const name = await tryRead(BOX.name, BRIGHT, (t) => {
    const i = t.search(/[:：]/);
    return closest((i >= 0 ? t.slice(i + 1) : t.slice(-4)).replace(/[^가-힣]/g, '').slice(0, 2), GEM_NAMES, 0.5);
  });
  const type = name ? Math.floor(GEM_NAMES.indexOf(name) / 2) : -1;
  const pool: readonly string[] = type >= 0 ? GEM_TYPES[type].effects : EFFECTS;
  if (type < 0) missing.push('젬 종류');

  const effect = (t: string) => closest(t.replace(/[^가-힣]/g, ''), pool, 0.55);
  const fx = [await tryRead(BOX.fx[0], WHITE, effect), await tryRead(BOX.fx[1], WHITE, effect)];
  if (!fx[0] || !fx[1] || fx[0] === fx[1]) missing.push('효과 이름');

  const go = await tryRead(BOX.go, WHITE, (t) => {
    const m = digits(t).match(/(\d)\s*[/17]\s*([579])\D*$/); // '/'는 1이나 7로 읽히기도 한다
    return m && +m[1] <= +m[2] ? { left: +m[1], total: +m[2] } : null;
  });
  if (!go) missing.push('남은 횟수');
  const grade = (Object.keys(GRADES) as Grade[]).find((g) => GRADES[g].attempts === go?.total);

  const rerolls = await tryRead(BOX.reroll, WHITE, (t) => {
    const m = digits(t).match(/(\d)\s*[회희]/);
    return m ? +m[1] : /불가/.test(t) ? 0 : null;
  });
  // 고급 젬처럼 횟수가 없으면 숫자가 보이지 않는다.
  if (rerolls === null && grade !== '고급') missing.push('다른 항목 보기 횟수');

  const cost = await tryRead(BOX.cost, WHITE, (t) => {
    const n = digits(t).replace(/[^\d]/g, '');
    return n === '0' ? -1 : n === '900' ? 0 : n === '1800' ? 1 : null;
  });
  if (cost === null) missing.push('가공 비용');

  // 네 수치는 합계(젬 포인트)와 맞아야 한다. 칸마다 표를 모아 합계에 맞는 가장 그럴듯한 조합을 고른다.
  const sum = await tryRead(BOX.sum, WHITE, (t) => {
    const m = digits(t.replace(/\?/g, '')).match(/(\d{1,2})\s*\D{0,2}$/);
    return m && +m[1] >= 4 && +m[1] <= 20 ? +m[1] : null;
  });
  const votes: number[][] = [];
  for (const [i, box] of BOX.lv.entries()) {
    const v = [0, 0, 0, 0, 0, 0];
    for (const p of WARM) {
      const g = crop(box, p);
      const d = await (i < 2 ? centerDigit(g, ocr) : leadingDigit(g, true, ocr));
      if (d) v[d]++;
    }
    votes.push(v);
  }
  const lv = bestLevels(votes, sum);
  if (!lv) missing.push('젬 수치');

  const offered: Option[] = [];
  const state = { lv: lv ?? ([3, 3, 3, 3] as [number, number, number, number]), useful: [false, false] as [boolean, boolean], left: go?.left ?? 9, rerolls: rerolls ?? 0, cost: (cost ?? 0) as -1 | 0 | 1 };
  for (const x of BOX.options) {
    const o = await readOption(x);
    if (o && (!lv || available(o, state)) && !offered.some((q) => JSON.stringify(q) === JSON.stringify(o))) offered.push(o);
  }
  if (offered.length < 4) missing.push(`항목 ${4 - offered.length}개`);

  if (missing.length || !lv || !grade || !go) return { reading: null, missing };
  return { reading: { type, fx: fx as [string, string], lv, grade, left: go.left, rerolls: rerolls ?? 0, cost: cost as -1 | 0 | 1, offered }, missing };

  async function readOption(x: number): Promise<Option | null> {
    const names = ['의지력 효율', '질서 포인트', '혼돈 포인트', '가공 비용', '가공 상태', '다른 항목 보기', ...pool];
    const top = await tryRead([x, 33, 96, 18], WHITE, (t) => closest(t.replace(/[^가-힣]/g, ''), names, 0.55));
    if (!top) return null;
    if (top === '가공 상태') return { k: 'hold' };
    const low: Box = [x, 51, 96, 18];
    const which = pool.includes(top) ? fx.indexOf(top) : -1;
    if (pool.includes(top) && which < 0) return null;
    const preps: Prep[] = [...BRIGHT.slice(0, 2), WARM[1], WARM[0]];
    if (top === '다른 항목 보기') return tryRead(low, preps, (t) => { const m = digits(t).match(/([12])\s*[회희]/); return m ? { k: 'reroll', d: +m[1] as 1 | 2 } : null; });
    if (top === '가공 비용') return tryRead(low, preps, (t) => { const d = direction(t); return d === null ? null : { k: 'cost', d }; });
    const stat = (top === '의지력 효율' ? 0 : which >= 0 ? 2 + which : 1) as Stat;
    const tally = new Map<string, { o: Option; n: number }>();
    for (const p of preps) {
      const g = crop(low, p);
      const t = digits(await ocr.line(g));
      let o: Option | null = null;
      if (which >= 0 && similarity(t.replace(/[^가-힣]/g, ''), '효과변경') >= 0.55) o = { k: 'change', which: which as 0 | 1 };
      else {
        const dir = direction(t);
        if (dir === -1) o = { k: 'stat', stat, d: -1 };
        else if (dir === 1) {
          const shape = await leadingDigit(g, which >= 0, ocr);
          const text = t.match(/([1-4])\s*[가-힣]/);
          const d = shape ?? (text ? +text[1] : null);
          if (d && d <= 4) o = { k: 'stat', stat, d };
        }
      }
      if (!o) continue;
      const key = JSON.stringify(o);
      const e = tally.get(key) ?? { o, n: 0 };
      e.n++;
      tally.set(key, e);
      if (e.n === 2) return o;
    }
    return [...tally.values()].sort((p, q) => q.n - p.n)[0]?.o ?? null;
  }
}

/** '증가'면 1, '감소'면 -1 */
function direction(t: string): 1 | -1 | null {
  const h = t.replace(/[^가-힣]/g, '').slice(-3);
  const up = Math.max(similarity(h, '증가'), similarity(h.slice(0, 2), '증가'));
  const down = Math.max(similarity(h, '감소'), similarity(h.slice(0, 2), '감소'));
  return Math.max(up, down) < 0.5 || up === down ? null : up > down ? 1 : -1;
}

export function bestLevels(votes: number[][], sum: number | null): [number, number, number, number] | null {
  let best: [number, number, number, number] | null = null;
  let score = -1;
  let tie = false;
  for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) for (let c = 1; c <= 5; c++) for (let d = 1; d <= 5; d++) {
    if (sum !== null && a + b + c + d !== sum) continue;
    const seen = [votes[0][a], votes[1][b], votes[2][c], votes[3][d]];
    // 아예 못 읽은 칸은 하나까지만 합계로 채운다. 읽은 값과 다른 수치로 바꾸지는 않는다.
    if (seen.filter((v) => v === 0).length > (sum === null ? 0 : 1)) continue;
    if (seen.some((v, i) => v === 0 && votes[i].some((x) => x > 0))) continue;
    const s = seen[0] + seen[1] + seen[2] + seen[3];
    if (s > score) { score = s; best = [a, b, c, d]; tie = false; } else if (s === score) tie = true;
  }
  return tie ? null : best;
}
