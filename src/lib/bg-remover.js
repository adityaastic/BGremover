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
const PROGRESS_TTL_MS = 5 * 60 * 1000;

// Singleton persistent worker + serialized queue + live job progress tracker
const state =
  global._tswAiWorkerState ||
  (global._tswAiWorkerState = {
    worker: null,
    ready: false,
    hardwareBackend: 'cpu',
    nextId: 1,
    activeJob: null,
    queue: [],
    progressMap: new Map(),
  });

// Ensure progressMap exists if state was initialized before hot reload
if (!state.progressMap) {
  state.progressMap = new Map();
}

export function setJobProgress(clientJobId, entry) {
  if (!clientJobId) return;
  const now = Date.now();
  state.progressMap.set(clientJobId, { ...entry, updatedAt: now });
  if (state.progressMap.size > 100) {
    for (const [k, v] of state.progressMap.entries()) {
      if (now - v.updatedAt > PROGRESS_TTL_MS) {
        state.progressMap.delete(k);
      }
    }
  }
}

export function getJobProgress(clientJobId) {
  if (!clientJobId) return null;
  const entry = state.progressMap.get(String(clientJobId));
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > PROGRESS_TTL_MS) {
    state.progressMap.delete(String(clientJobId));
    return null;
  }
  return entry;
}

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

    if (msg.type === 'progress') {
      setJobProgress(job.clientJobId, {
        status: 'processing',
        stage: msg.stage,
        percent: msg.percent,
        detail: msg.detail,
      });
      return;
    }

    clearTimeout(job.timer);
    state.activeJob = null;

    if (msg.ok) {
      state.ready = true;
      if (msg.result?.hardwareBackend) {
        state.hardwareBackend = msg.result.hardwareBackend;
      }
      setJobProgress(job.clientJobId, {
        status: 'complete',
        stage: 'complete',
        percent: 100,
        detail: 'Transparent PNG ready',
        layer2Mode: msg.result?.layer2?.mode || '',
      });
      const res = {
        ...msg.result,
        pngBuffer: Buffer.from(msg.result.pngBuffer),
        rawMaskPngBuffer: msg.result.rawMaskPngBuffer
          ? Buffer.from(msg.result.rawMaskPngBuffer)
          : null,
        refinedMaskPngBuffer: msg.result.refinedMaskPngBuffer
          ? Buffer.from(msg.result.refinedMaskPngBuffer)
          : null,
      };
      job.resolve(res);
    } else {
      const errMsg = msg.error || 'Local AI worker failed.';
      setJobProgress(job.clientJobId, {
        status: 'error',
        stage: 'error',
        percent: 0,
        detail: errMsg,
      });
      job.reject(new Error(errMsg));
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
      setJobProgress(job.clientJobId, {
        status: 'error',
        stage: 'error',
        percent: 0,
        detail: err.message,
      });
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
      setJobProgress(job.clientJobId, {
        status: 'error',
        stage: 'error',
        percent: 0,
        detail: `AI worker exited unexpectedly (code ${code}).`,
      });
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

  // Update remaining queued jobs' positions
  state.queue.forEach((qJob, idx) => {
    setJobProgress(qJob.clientJobId, {
      status: 'queued',
      stage: 'queued',
      percent: 4,
      detail: `Waiting in local AI queue (position ${idx + 1})`,
    });
  });

  setJobProgress(job.clientJobId, {
    status: 'processing',
    stage: 'starting',
    percent: 6,
    detail: 'Starting three-layer background removal pipeline',
  });

  let worker;
  try {
    worker = spawnWorker();
  } catch (err) {
    state.activeJob = null;
    setJobProgress(job.clientJobId, {
      status: 'error',
      stage: 'error',
      percent: 0,
      detail: err.message,
    });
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
    const errMsg = `Background removal timed out after ${Math.round(AI_TIMEOUT_MS / 1000)}s. Try a smaller image or retry.`;
    setJobProgress(job.clientJobId, {
      status: 'error',
      stage: 'timeout',
      percent: 0,
      detail: errMsg,
    });
    job.reject(new Error(errMsg));
    drainQueue();
  }, AI_TIMEOUT_MS);

  const ab = job.inputBuffer.buffer.slice(
    job.inputBuffer.byteOffset,
    job.inputBuffer.byteOffset + job.inputBuffer.byteLength
  );
  worker.postMessage(
    { id: job.id, type: 'remove-bg', buffer: ab, options: job.options || {} },
    [ab]
  );
}

export function getAiModelStatus() {
  const cachedDir = path.join(AI_MODEL_CACHE_DIR, ...AI_MODEL_ID.split('/'));
  const cached = fs.existsSync(cachedDir);
  return {
    modelId: AI_MODEL_ID,
    dtype: AI_MODEL_DTYPE,
    license: AI_MODEL_LICENSE,
    architecture: '3-layer-adaptive-matting',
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
 * Supports live progress tracking via `options.jobId`, adaptive matting overrides,
 * and optional debug mask export.
 */
export async function removeBackgroundLocal(inputBuffer, options = {}) {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    throw new Error('Empty image buffer provided.');
  }

  if (state.queue.length >= MAX_QUEUE_LENGTH) {
    throw new Error('AI processing queue is currently full. Please retry in a few seconds.');
  }

  const clientJobId = options.jobId ? String(options.jobId).slice(0, 64) : '';
  if (clientJobId) {
    setJobProgress(clientJobId, {
      status: 'queued',
      stage: 'queued',
      percent: 3,
      detail:
        state.activeJob || state.queue.length > 0
          ? `Queued behind ${state.queue.length + 1} active AI job(s)`
          : 'Image validated — starting AI segmentation',
    });
  }

  return new Promise((resolve, reject) => {
    const id = state.nextId++;
    state.queue.push({
      id,
      clientJobId,
      inputBuffer,
      options: {
        mattingMode: options.mattingMode || 'auto',
        returnDebugMasks: Boolean(options.returnDebugMasks),
      },
      resolve,
      reject,
      timer: null,
    });
    drainQueue();
  });
}
