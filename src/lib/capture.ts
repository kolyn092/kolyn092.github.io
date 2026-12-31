import type { Worker as OcrWorker } from 'tesseract.js';
import { changed, locate, read, signature, type Anchor, type Gray, type Ocr, type Pixels, type Reading } from './vision';

export type Status =
  | { s: 'loading' } | { s: 'searching' } | { s: 'reading' } | { s: 'ok' }
  | { s: 'partial'; missing: string[] } | { s: 'error'; message: string };

export const captureSupported = () => !!navigator.mediaDevices?.getDisplayMedia;

const LINE = '7';
const CHAR = '10';
const SPARSE = '11';
let engine: Promise<Ocr> | null = null;

function toCanvas(g: Gray) {
  const c = new OffscreenCanvas(g.width, g.height);
  const x = c.getContext('2d')!;
  const d = x.createImageData(g.width, g.height);
  g.data.forEach((v, i) => { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; });
  x.putImageData(d, 0, 0);
  return c;
}

async function load(): Promise<Ocr> {
  const { createWorker } = await import('tesseract.js');
  const base = `${location.origin}${import.meta.env.BASE_URL}ocr`;
  const w: OcrWorker = await createWorker('kor', 1, { workerPath: `${base}/worker.min.js`, corePath: `${base}/tesseract-core-simd-lstm.wasm.js`, langPath: base, workerBlobURL: false });
  let mode = '';
  const run = async (g: Gray, psm: string, list: string) => {
    if (mode !== psm + list) {
      await w.setParameters({ tessedit_pageseg_mode: psm as never, tessedit_char_whitelist: list });
      mode = psm + list;
    }
    return (await w.recognize(toCanvas(g), {}, { text: true, blocks: psm === SPARSE })).data;
  };
  return {
    line: async (g) => (await run(g, LINE, '')).text.trim(),
    digit: async (g) => (await run(g, CHAR, '12345')).text.trim(),
    page: async (g) => ((await run(g, SPARSE, '')).blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => l.words.map((x) => ({ text: x.text, ...x.bbox }))))),
  };
}

type TrackProcessor = new (o: { track: MediaStreamTrack }) => { readable: ReadableStream<VideoFrame> };

/** 화면 공유를 시작하고, 가공 창의 글자가 바뀔 때마다 읽은 값을 알려 준다. 돌려준 함수를 부르면 멈춘다. */
export async function startCapture(onStatus: (s: Status) => void, onReading: (r: Reading) => void, onEnd: () => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
  const track = stream.getVideoTracks()[0];
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    stream.getTracks().forEach((t) => t.stop());
    clearInterval(timer);
    onEnd();
  };
  track.addEventListener('ended', stop);

  onStatus({ s: 'loading' });
  engine ??= load();
  engine.catch(() => { engine = null; });

  const canvas = new OffscreenCanvas(1, 1);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  let busy = false;
  let last = 0;
  let anchor: Anchor | null = null;
  let size = '';
  let prev: number[] = [];
  let doneFor: number[] = [];
  let lost = 0;

  async function step(source: CanvasImageSource, w: number, h: number) {
    if (busy || stopped || !w || performance.now() - last < 350) return;
    busy = true;
    try {
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(source, 0, 0, w, h);
      const ocr = await engine!;
      if (stopped) return;
      const img: Pixels = ctx.getImageData(0, 0, w, h);
      if (size !== `${w}x${h}`) { size = `${w}x${h}`; anchor = null; }
      if (!anchor) {
        onStatus({ s: 'searching' });
        anchor = await locate(img, ocr);
        prev = [];
        doneFor = [];
        lost = 0;
        if (!anchor) { last = performance.now() + 700; return; }
      }
      const sig = signature(img, anchor);
      const still = !changed(sig, prev);
      prev = sig;
      // 연출이 끝나 글자가 멈춘 뒤에, 아직 안 읽은 화면만 읽는다.
      if (!still || !changed(sig, doneFor)) return;
      onStatus({ s: 'reading' });
      const { reading, missing } = await read(img, anchor, ocr);
      if (stopped) return;
      if (reading) {
        doneFor = sig;
        lost = 0;
        onStatus({ s: 'ok' });
        onReading(reading);
      } else {
        onStatus(missing.length >= 6 ? { s: 'searching' } : { s: 'partial', missing });
        // 몇 번 못 읽으면 창이 닫혔거나 옮겨진 것으로 보고 위치부터 다시 찾는다.
        if (++lost >= 3) anchor = null;
      }
    } catch {
      if (!stopped) { onStatus({ s: 'error', message: '글자 인식을 시작하지 못했습니다. 페이지를 새로 고친 뒤 다시 시도하세요.' }); stop(); }
    } finally {
      last = Math.max(last, performance.now());
      busy = false;
    }
  }

  // 게임이 브라우저를 가리면 일반 타이머와 <video>는 느려지므로, 가능하면 프레임을 직접 받는다.
  let timer: ReturnType<typeof setInterval> | undefined;
  const Processor = (window as unknown as { MediaStreamTrackProcessor?: TrackProcessor }).MediaStreamTrackProcessor;
  if (Processor) {
    const reader = new Processor({ track }).readable.getReader();
    let latest: VideoFrame | null = null;
    const poke = () => { if (latest) void step(latest, latest.displayWidth, latest.displayHeight); };
    void (async () => {
      while (!stopped) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        latest?.close();
        latest = value;
        poke();
      }
      latest?.close();
      latest = null;
    })().catch(() => stop());
    timer = setInterval(poke, 400);
  } else {
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    timer = setInterval(() => void step(video, video.videoWidth, video.videoHeight), 400);
  }
  return stop;
}
