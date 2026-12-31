// 글자 인식 엔진과 한국어 데이터를 사이트에서 직접 제공한다(외부 CDN을 쓰지 않음).
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/ocr', { recursive: true });
for (const [from, to] of [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz', 'kor.traineddata.gz'],
]) copyFileSync(`node_modules/${from}`, `public/ocr/${to}`);
