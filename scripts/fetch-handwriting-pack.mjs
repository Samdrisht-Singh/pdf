#!/usr/bin/env node
/**
 * Builds the optional self-hosted TrOCR Small Handwritten (INT8 ONNX) pack
 * into dist/handwriting/ (or --out <dir>) at deploy time so huge binary model
 * and WASM files do not need to be committed to Git.
 *
 * All assets are MIT/Apache-2.0 licensed and served from the same origin as the app
 * (zero external CDN calls at runtime; cached offline after one-time download).
 */
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const outArgIdx = process.argv.indexOf('--out');
const outDir =
  outArgIdx !== -1 && process.argv[outArgIdx + 1]
    ? path.resolve(rootDir, process.argv[outArgIdx + 1])
    : path.resolve(rootDir, 'dist/handwriting');

const HF_BASE =
  'https://huggingface.co/Xenova/trocr-small-handwritten/resolve/main';

const MODEL_FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'special_tokens_map.json',
  'tokenizer_config.json',
  'tokenizer.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];

const LOCAL_RUNTIME_FILES = [
  {
    src: path.join(
      rootDir,
      'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs'
    ),
    dest: 'ort/ort-wasm-simd-threaded.jsep.mjs',
  },
  {
    src: path.join(
      rootDir,
      'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm'
    ),
    dest: 'ort/ort-wasm-simd-threaded.jsep.wasm',
  },
  {
    src: path.join(
      rootDir,
      'node_modules/@huggingface/transformers/dist/transformers.web.min.js'
    ),
    dest: 'ort/transformers.web.min.js',
  },
];

async function downloadFile(url, destPath) {
  const res = await fetch(url, {redirect: 'follow'});
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(destPath), {recursive: true});
  fs.writeFileSync(destPath, buf);
  return buf.byteLength;
}

async function main() {
  const manifestEntries = [];
  let totalBytes = 0;
  let maxFileBytes = 0;

  try {
    fs.mkdirSync(outDir, {recursive: true});

    for (const item of LOCAL_RUNTIME_FILES) {
      if (!fs.existsSync(item.src)) {
        throw new Error(`Missing runtime file: ${item.src}`);
      }
      const destPath = path.join(outDir, item.dest);
      fs.mkdirSync(path.dirname(destPath), {recursive: true});
      fs.copyFileSync(item.src, destPath);
      const bytes = fs.statSync(destPath).size;
      manifestEntries.push({path: item.dest, bytes});
      totalBytes += bytes;
      if (bytes > maxFileBytes) maxFileBytes = bytes;
    }

    for (const rel of MODEL_FILES) {
      const destRel = `trocr-small-handwritten/${rel}`;
      const destPath = path.join(outDir, destRel);
      const url = `${HF_BASE}/${rel}`;
      console.log(`Fetching ${destRel}...`);
      const bytes = await downloadFile(url, destPath);
      manifestEntries.push({path: destRel, bytes});
      totalBytes += bytes;
      if (bytes > maxFileBytes) maxFileBytes = bytes;
    }

    const manifest = {
      id: 'trocr-small-handwritten-int8',
      name: 'TrOCR Small Handwritten (INT8 ONNX · English)',
      version: '1.0.0',
      modelId: 'trocr-small-handwritten',
      licence: 'MIT (microsoft/trocr-small-handwritten, ONNX export by Xenova)',
      languages: ['eng'],
      runtime: '@huggingface/transformers + onnxruntime-web (WASM, same-origin)',
      modelUrl: 'handwriting/trocr-small-handwritten/',
      wasmPath: 'handwriting/ort/',
      totalBytes,
      maxFileBytes,
      files: manifestEntries.sort((a, b) => a.path.localeCompare(b.path)),
    };

    fs.writeFileSync(
      path.join(outDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2) + '\n'
    );
    console.log(
      `Ready: ${manifestEntries.length} files (${(totalBytes / 1048576).toFixed(2)} MB total, max ${(maxFileBytes / 1048576).toFixed(2)} MB) -> ${outDir}`
    );
  } catch (err) {
    // Never leave a partial/broken manifest behind in dist/.
    fs.rmSync(outDir, {recursive: true, force: true});
    console.error('Failed to prepare handwriting pack:', err);
    process.exit(1);
  }
}

main();
