import path from 'path';
import { AutoModel, AutoProcessor, env } from '@huggingface/transformers';

const MODEL_ID = process.env.AUTOCUT_MODEL_ID || 'onnx-community/ormbg-ONNX';
const CACHE_DIR = path.resolve(process.cwd(), process.env.AUTOCUT_MODEL_CACHE_DIR || '.models-cache');

env.cacheDir = CACHE_DIR;
env.allowLocalModels = true;

console.log(`Downloading / verifying local AI background removal model: ${MODEL_ID}`);
console.log(`Cache directory: ${CACHE_DIR}`);
const t0 = Date.now();
await Promise.all([
  AutoModel.from_pretrained(MODEL_ID, { dtype: 'fp32' }),
  AutoProcessor.from_pretrained(MODEL_ID),
]);
console.log(`Model ready in ${Date.now() - t0} ms.`);
