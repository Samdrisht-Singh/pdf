/**
 * Dedicated Web Worker for offline ink recognition using local Tesseract.js assets.
 * Runs completely off the main thread so stylus drawing stays fluid.
 */
import {createWorker, OEM, type Block, type Worker as TesseractWorker} from 'tesseract.js';

interface RecognizeMessage {
  type: 'recognize';
  requestId: string;
  imageBytes: Uint8Array;
  imageMime: 'image/png' | 'image/jpeg';
  lang: 'eng' | 'hin' | 'eng+hin';
  workerPath: string;
  corePath: string;
  langPath: string;
  /** Optional PSM hint (6 = block, 7 = single line, 8 = single word, 11 = sparse text) */
  psm?: number;
}

interface WorkerWord {
  text: string;
  confidence: number;
  bbox: {x0: number; y0: number; x1: number; y1: number};
  choices: Array<{text: string; confidence: number}>;
}

const workerCache = new Map<string, Promise<TesseractWorker>>();

function getOrCreateWorker(
  lang: string,
  paths: {workerPath: string; corePath: string; langPath: string}
): Promise<TesseractWorker> {
  const existing = workerCache.get(lang);
  if (existing) return existing;

  const created = createWorker(lang, OEM.LSTM_ONLY, {
    workerPath: paths.workerPath,
    corePath: paths.corePath,
    langPath: paths.langPath,
    cacheMethod: 'none',
    logger: () => {
      // silent inside nested worker
    },
  });

  created.catch(() => {
    workerCache.delete(lang);
  });
  workerCache.set(lang, created);
  return created;
}

function extractWordsWithChoices(blocks: Block[] | null | undefined): WorkerWord[] {
  if (!blocks || blocks.length === 0) return [];
  const words: WorkerWord[] = [];
  for (const block of blocks) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        for (const word of line.words ?? []) {
          const clean = (word.text ?? '').replace(/[\r\n\t]+/g, ' ').trim();
          if (!clean || !word.bbox) continue;
          const rawChoices = (
            word as unknown as {
              choices?: Array<{text?: string; confidence?: number}>;
            }
          ).choices;
          const choices: Array<{text: string; confidence: number}> = [];
          if (Array.isArray(rawChoices)) {
            for (const c of rawChoices) {
              const t = (c?.text ?? '').trim();
              if (t && !choices.some((x) => x.text === t)) {
                choices.push({
                  text: t,
                  confidence:
                    typeof c.confidence === 'number'
                      ? Math.max(0, Math.min(1, c.confidence / 100))
                      : 0.4,
                });
              }
            }
          }
          words.push({
            text: clean,
            confidence: Math.max(0, Math.min(1, (word.confidence ?? 0) / 100)),
            bbox: {
              x0: word.bbox.x0,
              y0: word.bbox.y0,
              x1: word.bbox.x1,
              y1: word.bbox.y1,
            },
            choices: choices.slice(0, 5),
          });
        }
      }
    }
  }
  return words;
}

self.onmessage = async (ev: MessageEvent<RecognizeMessage>) => {
  const msg = ev.data;
  if (!msg || msg.type !== 'recognize') return;
  const start = performance.now();
  try {
    const worker = await getOrCreateWorker(msg.lang, {
      workerPath: msg.workerPath,
      corePath: msg.corePath,
      langPath: msg.langPath,
    });
    if (msg.psm !== undefined) {
      try {
        await worker.setParameters({
          tessedit_pageseg_mode: String(msg.psm) as never,
        });
      } catch {
        // Ignore if parameter unavailable in build
      }
    }
    const blob = new Blob([new Uint8Array(msg.imageBytes)], {type: msg.imageMime});
    const res = await worker.recognize(blob, {}, {blocks: true, text: true});
    const words = extractWordsWithChoices(res.data.blocks);
    const text = (res.data.text || '').replace(/\r\n/g, '\n').trim();
    const confidence = Math.max(0, Math.min(1, (res.data.confidence ?? 0) / 100));
    self.postMessage({
      type: 'result',
      requestId: msg.requestId,
      ok: true,
      text,
      confidence,
      words,
      latencyMs: Math.round(performance.now() - start),
    });
  } catch (err) {
    self.postMessage({
      type: 'result',
      requestId: msg.requestId,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      latencyMs: Math.round(performance.now() - start),
    });
  }
};
