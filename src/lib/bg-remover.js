import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';

export const AI_MODEL_ID =
  process.env.AUTOCUT_MODEL_ID || 'onnx-community/BiRefNet_lite-ONNX';
export const AI_MODEL_DTYPE = process.env.AUTOCUT_MODEL_DTYPE || 'fp32';
export const AI_MODEL_LICENSE = AI_MODEL_ID.toLowerCase().includes('birefnet')
  ? 'MIT'
  : AI_MODEL_ID.toLowerCase().includes('ben2')
    ? 'MIT'
    : 'Apache-2.0';
export const AI_MODEL_CACHE_DIR = path.resolve(
  process.cwd(),
  process.env.AUTOCUT_MODEL_CACHE_DIR || '.models-cache'
);

const AI_TIMEOUT_MS = Number(process.env.AUTOCUT_AI_TIMEOUT_MS || 90000);
const MAX_QUEUE_LENGTH = Number(process.env.AUTOCUT_MAX_QUEUE || 12);

// Singleton persistent worker + serialized queue (prevents RAM exhaustion under concurrent load)
const state =
  global._tswAiWorkerState ||
  (global._tswAiWorkerState = {
    worker: null,
    ready: false,
    hardwareBackend: 'cpu',
    nextId: 1,
    activeJob: null,
    queue: [],
  });

function getWorkerScriptPath() {
  const parts = [process.cwd(), 'src', 'lib', 'ai-worker.mjs'];
  return path.resolve(...parts);
}

function spawnWorker() {
  if (state.worker) return state.worker;

  const nodeRequire = createRequire(import.meta.url);
  const { Worker } = nodeRequire('worker_threads');
  const workerPath = getWorkerScriptPath();
  const worker = new Worker(workerPath, {
    workerData: {
      modelId: AI_MODEL_ID,
      dtype: AI_MODEL_DTYPE,
      cacheDir: AI_MODEL_CACHE_DIR,
    },
  });

  worker.on('message', (msg) => {
    const job = state.activeJob;
    if (!job || job.id !== msg?.id) return;

    clearTimeout(job.timer);
    state.activeJob = null;

    if (msg.ok) {
      state.ready = true;
      if (msg.result?.hardwareBackend) {
        state.hardwareBackend = msg.result.hardwareBackend;
      }
      const res = {
        ...msg.result,
        pngBuffer: Buffer.from(msg.result.pngBuffer),
      };
      job.resolve(res);
    } else {
      job.reject(new Error(msg.error || 'Local AI worker failed.'));
    }

    drainQueue();
  });

  worker.on('error', (err) => {
    const job = state.activeJob;
    state.worker = null;
    state.ready = false;
    state.activeJob = null;
    if (job) {
      clearTimeout(job.timer);
      job.reject(new Error(`AI worker error: ${err.message}`));
    }
    drainQueue();
  });

  worker.on('exit', (code) => {
    if (state.worker === worker) {
      state.worker = null;
      state.ready = false;
    }
    if (state.activeJob && code !== 0) {
      const job = state.activeJob;
      state.activeJob = null;
      clearTimeout(job.timer);
      job.reject(new Error(`AI worker exited unexpectedly (code ${code}).`));
      drainQueue();
    }
  });

  state.worker = worker;
  return worker;
}

function drainQueue() {
  if (state.activeJob || state.queue.length === 0) return;

  const job = state.queue.shift();
  state.activeJob = job;

  let worker;
  try {
    worker = spawnWorker();
  } catch (err) {
    state.activeJob = null;
    job.reject(err);
    drainQueue();
    return;
  }

  job.timer = setTimeout(() => {
    if (state.activeJob !== job) return;
    state.activeJob = null;
    const staleWorker = state.worker;
    state.worker = null;
    state.ready = false;
    staleWorker?.terminate().catch(() => {});
    job.reject(
      new Error(
        `Background removal timed out after ${Math.round(AI_TIMEOUT_MS / 1000)}s. Try a smaller image or retry.`
      )
    );
    drainQueue();
  }, AI_TIMEOUT_MS);

  const ab = job.inputBuffer.buffer.slice(
    job.inputBuffer.byteOffset,
    job.inputBuffer.byteOffset + job.inputBuffer.byteLength
  );
  worker.postMessage({ id: job.id, type: 'remove-bg', buffer: ab }, [ab]);
}

export function getAiModelStatus() {
  const cachedDir = path.join(AI_MODEL_CACHE_DIR, ...AI_MODEL_ID.split('/'));
  const cached = fs.existsSync(cachedDir);
  return {
    modelId: AI_MODEL_ID,
    dtype: AI_MODEL_DTYPE,
    license: AI_MODEL_LICENSE,
    engine: `local-onnx-${state.hardwareBackend}`,
    hardware: state.hardwareBackend,
    workerActive: Boolean(state.worker),
    loaded: state.ready,
    queueLength: state.queue.length + (state.activeJob ? 1 : 0),
    cached,
  };
}

/**
 * Queues a non-blocking local AI background removal job on the isolated worker thread.
 * Handles concurrency safely (1 active inference at a time) with timeout & crash recovery.
 */
export async function removeBackgroundLocal(inputBuffer) {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    throw new Error('Empty image buffer provided.');
  }

  if (state.queue.length >= MAX_QUEUE_LENGTH) {
    throw new Error('AI processing queue is currently full. Please retry in a few seconds.');
  }

  return new Promise((resolve, reject) => {
    const id = state.nextId++;
    state.queue.push({ id, inputBuffer, resolve, reject, timer: null });
    drainQueue();
  });
}
