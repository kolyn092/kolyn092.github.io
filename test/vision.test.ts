import { afterAll, beforeAll, expect, it } from 'vitest';
import { bestLevels, closest, locate, read } from '../src/lib/vision';
import { load, nodeOcr } from './ocr-node';

let ocr: Awaited<ReturnType<typeof nodeOcr>>;
beforeAll(async () => { ocr = await nodeOcr(); }, 20_000);
afterAll(() => ocr.close());

it('공식 가이드의 가공 창을 읽는다', async () => {
  const img = load(new URL('./fixtures/gem-window.png', import.meta.url));
  const a = await locate(img, ocr);
  expect(a).not.toBeNull();
  expect((await read(img, a!, ocr)).reading).toEqual({
    type: 1, fx: ['보스 피해', '아군 공격 강화'], lv: [2, 1, 3, 3], grade: '영웅', left: 5, rerolls: 2, cost: -1,
    offered: [{ k: 'stat', stat: 1, d: 2 }, { k: 'stat', stat: 0, d: 2 }, { k: 'stat', stat: 1, d: 3 }, { k: 'stat', stat: 2, d: 1 }],
  });
}, 20_000);

it('가공 창이 없으면 찾지 않는다', async () => {
  expect(await locate({ width: 800, height: 450, data: new Uint8Array(800 * 450 * 4).fill(40) }, ocr)).toBeNull();
}, 20_000);

it('못 읽은 한 칸만 젬 포인트 합으로 채운다', () => {
  const v = (d: number) => [0, 0, 0, 0, 0, 0].map((_, i) => (i === d ? 3 : 0));
  expect(bestLevels([v(2), v(0).fill(0), v(3), v(3)], 9)).toEqual([2, 1, 3, 3]);
  expect(bestLevels([v(2), v(4), v(3), v(3)], 9)).toBeNull();
});

it('잘못 읽은 글자도 가장 가까운 문구로 맞춘다', () => {
  expect(closest('흔돈 포인트', ['질서 포인트', '혼돈 포인트'])).toBe('혼돈 포인트');
  expect(closest('가나다', ['질서 포인트'])).toBeNull();
});
