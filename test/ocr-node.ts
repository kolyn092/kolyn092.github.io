import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { createWorker, PSM } from 'tesseract.js';
import type { Gray, Ocr, Pixels } from '../src/lib/vision';

export const load = (file: string | URL): Pixels => PNG.sync.read(readFileSync(file));
const encode = (g: Gray) => {
  const p = new PNG({ width: g.width, height: g.height });
  g.data.forEach((v, i) => { p.data[i * 4] = p.data[i * 4 + 1] = p.data[i * 4 + 2] = v; p.data[i * 4 + 3] = 255; });
  return PNG.sync.write(p);
};
export async function nodeOcr(): Promise<Ocr & { close(): Promise<unknown> }> {
  const langPath = fileURLToPath(new URL('../node_modules/@tesseract.js-data/kor/4.0.0_best_int', import.meta.url));
  const w = await createWorker('kor', 1, { langPath, cacheMethod: 'none' });
  const run = async (g: Gray, mode: PSM, list: string) => {
    await w.setParameters({ tessedit_pageseg_mode: mode, tessedit_char_whitelist: list });
    return w.recognize(encode(g), {}, { text: true, blocks: mode === PSM.SPARSE_TEXT });
  };
  return {
    line: async (g) => (await run(g, PSM.SINGLE_LINE, '')).data.text.trim(),
    digit: async (g) => (await run(g, PSM.SINGLE_CHAR, '12345')).data.text.trim(),
    page: async (g) => ((await run(g, PSM.SPARSE_TEXT, '')).data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => l.words.map((x) => ({ text: x.text, ...x.bbox }))))),
    close: () => w.terminate(),
  };
}
