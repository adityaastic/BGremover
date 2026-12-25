# TSW Auto AI — Local AI Background Removal Engine Architecture

## Overview
TSW Auto AI runs 100% local, open-source neural background removal with **zero external paid AI APIs** (no remove.bg, Clipdrop, Replicate, or SaaS dependencies).

## 10-Stage Processing Pipeline (`src/lib/ai-worker.mjs` + `src/lib/mask-refiner.js`)
1. **Input Validation** — Verifies file magic bytes, extension, and size (up to 25 MB for high-resolution photography).
2. **EXIF Orientation Correction** — Normalizes rotated phone/DSLR images via `sharp(buffer).rotate()`.
3. **Full-Resolution Preservation** — Keeps original image dimensions up to `4096×4096` (never downscales the returned transparent PNG unnecessarily).
4. **Scene Contrast Analysis** — Profiles luminance distribution and border-vs-center contrast to detect difficult `white-on-white`, `dark-on-dark`, and low-contrast photographs.
5. **Global Semantic Neural Segmentation + Adaptive Low-Contrast Fusion** — Runs full-frame 1024×1024 semantic segmentation so white vehicles on white studio backgrounds keep their complete body, mirrors, glass, and tires. On detected extreme low-contrast scenes, fuses a secondary contrast-normalized input pass (without altering original output RGB colors).
6. **High-Resolution Focused Crop Refinement** — For high-resolution images (`> 1800px`), runs a focused neural refinement pass around the detected subject bounding box and feather-blends it into the global mask for crisp fine edges.
7. **Connected-Component Fragment Cleanup** — Removes isolated background speckles far from the subject while keeping thin near-subject details (antennas, mirrors, spokes, handles).
8. **Full-Resolution Guided Filter Edge Matting** — Applies O(N) Fast Guided Filter exclusively inside the boundary transition band using full-resolution RGB guidance, locking interior white-on-white / dark-on-dark regions while sharpening hair, fur, glass, and vehicle silhouettes.
9. **Foreground Color Decontamination (Anti-Halo)** — Diffuses clean interior subject colors outward across semi-transparent boundary pixels to eliminate white/black halos while leaving opaque interior subject colors 100% untouched.
10. **Transparent PNG Generation & Confidence Validation** — Encodes crisp RGBA PNG, checks foreground coverage & edge softness, and flags low-confidence masks for optional manual brush refinement.

## Non-Blocking Worker & Hardware Execution (`src/lib/bg-remover.js`)
- Runs ONNX Runtime inside a persistent dedicated `node:worker_threads` worker (`src/lib/ai-worker.mjs`) so Next.js API routes never block.
- Reuses a single loaded model session across requests (`enableCpuMemArena: false` to keep peak RAM lean at ~485–750 MB).
- Serializes heavy inference through an in-memory queue (`AUTOCUT_MAX_QUEUE=12`) with timeout protection (`AUTOCUT_AI_TIMEOUT_MS=90000`) and automatic worker respawn.
- Hardware detection (`AUTOCUT_AI_DEVICE=auto`): uses `cuda` on Linux NVIDIA GPU servers when available, with automatic safe multi-threaded CPU fallback.

## Optional Manual Mask Correction
- Available in the Editor via **Refine Mask** (`src/components/MaskRefineModal.jsx` + `/api/projects/[id]/mask` + same-origin `/api/projects/[id]/asset` proxy).
- Provides Restore Subject brush, Remove Background brush, adjustable brush size, Undo/Redo, Original Ghost overlay, and transparent checkerboard preview.

## Selected Open-Source AI Model & Empirical Benchmark

**Default Production Model:** `onnx-community/BiRefNet_lite-ONNX` (`fp32`, 214 MB ONNX weights, **MIT License** — 100% commercially permissive).

### License Audit of Candidate Models
| Model | License | Commercial Use | Decision |
| --- | --- | --- | --- |
| `onnx-community/BiRefNet_lite-ONNX` (`fp32`) | **MIT** | Allowed | **Selected Default** — best white-on-white, dark-on-dark, glass, thin-edge & busy-bg accuracy at lean RAM |
| `onnx-community/BEN2-ONNX` (`fp16`) | **MIT** | Allowed | Runner-up — strong foreground extraction, but ~37% slower & higher soft-edge halo on glass/dark cars |
| `onnx-community/ormbg-ONNX` (`fp32`) | **Apache-2.0** | Allowed | Fast lightweight fallback (`~2s` CPU) via `AUTOCUT_MODEL_ID`, but struggles on white-on-white labels/watches, dark tires, and yachts behind cars |
| `onnx-community/BiRefNet-ONNX` (full) | **MIT** | Allowed | Optional GPU-server upgrade (`467–928 MB` weights; heavy on CPU-only VPS) |
| `briaai/RMBG-1.4` & `briaai/RMBG-2.0` | **CC-BY-NC-4.0** (`other`, RMBG-2.0 gated) | **Non-commercial only** | **Excluded** due to commercial licensing restriction |

### Measured Benchmark Results (32-Image Dataset: 12 Controlled GT + 20 Unmodified Real DSLR Photos)
Measured locally on Intel Core i9-10850K (CPU, 8 ONNX threads, `enableCpuMemArena: false`). Full raw report in `benchmarks/results/model_benchmark_report.json` and side-by-side contact sheets in `benchmarks/results/compare_models_gt.jpg` and `benchmarks/results/compare_models_real.jpg`.

| Configuration | License | Avg Latency (CPU) | Peak RSS | GT Mean IoU | GT Mean Dice | GT Boundary F1 | Real Hard-Scene Quality (Visual + Telemetry) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ormbg-ONNX` (raw baseline) | Apache-2.0 | 2.05s | 430 MB | 0.9761* | 0.9879* | 0.8788* | Missed 2/3 of white watch on grey (`fg=6.4%`), punched hole in white Chanel label (`softEdge=9.7%`), kept yacht behind car (`softEdge=4.0%`), faded black bike tires (`softEdge=10.6%`) |
| `ormbg-ONNX` + 10-stage pipeline | Apache-2.0 | 1.84s | 553 MB | 0.9763* | 0.9880* | 0.8748* | Cleaner edges & anti-halo, but cannot recover semantic holes left by the base model |
| **`BiRefNet_lite-ONNX` (`fp32`) + pipeline** | **MIT** | **15.6s** | **690 MB** | **0.9303** (0.9881 on busy canyon; 0.9843 on white-on-cream) | **0.9632** | **0.8013** (0.9219 canyon) | **Best overall**: cleanly removed yacht (`softEdge=0.8%`), extracted 100% of white watches (`fg=18.2%`), solid white Chanel label (`softEdge=1.5%`), solid black bike tires (`fg=12.4%`), sharp black Audi bumper (`softEdge=0.8%`), clean wine glasses (`softEdge=1.5%`) |
| `BEN2-ONNX` (`fp16`) + pipeline | MIT | 21.5s | 909 MB | 0.9398 | 0.9685 | 0.7699 | Strong semantic recall, but ~37% slower, higher RAM, subtle under-bumper haze on black cars (`1.4%` vs `0.8%`), and background glass bleed on wine glasses (`softEdge=6.8%` vs `1.5%`) |

*\*Note on synthetic GT IoU: The 12 synthetic GT pairs include two dark floor-shadow cutouts originally produced by `ormbg-ONNX`. `BiRefNet_lite-ONNX` and `BEN2-ONNX` cleanly excluded those background floor-shadow slabs (visually superior on `compare_models_gt.jpg`), which lowers their pixel IoU against the shadow-inclusive GT mask on `gt_01` and `gt_05` while scoring highest on clean subjects (`gt_03` white-on-cream: `0.9843 IoU`; `gt_08` busy canyon bike: `0.9881 IoU`, `0.9219 bF1`).*

## Setup & Deployment Commands
```bash
# Pre-download open-source ONNX weights into .models-cache/
npm run download:model

# Build 32-image diverse benchmark dataset (12 GT + 20 real)
npm run dataset:ai

# Run quantitative & visual multi-model benchmark
npm run benchmark:ai

# Verify 10-stage worker pipeline & concurrent queue
node scripts/test-ai-pipeline.mjs
```

## Environment Variables
- `AUTOCUT_MODEL_ID` — Default: `onnx-community/BiRefNet_lite-ONNX` (MIT). Can be switched to `onnx-community/ormbg-ONNX` (Apache-2.0) on low-CPU VPS or `onnx-community/BEN2-ONNX` (`fp16`, MIT).
- `AUTOCUT_MODEL_DTYPE` — `fp32` (default for `BiRefNet_lite-ONNX`) or `fp16`.
- `AUTOCUT_AI_DEVICE` — `auto` (CUDA on Linux NVIDIA GPUs, safe CPU fallback) | `cuda` | `dml` | `cpu`.
- `AUTOCUT_AI_TIMEOUT_MS` — Inference timeout in milliseconds (default `90000`).
- `AUTOCUT_MAX_QUEUE` — Max queued concurrent AI jobs (default `12`).
- `AUTOCUT_MODEL_CACHE_DIR` — Persistent directory for ONNX weights (default `.models-cache`; mount as a persistent volume in Coolify/Docker so weights aren't re-downloaded on every deploy).
