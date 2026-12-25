# TSW Auto AI — Three-Layer Local Background Removal Engine

## Overview
TSW Auto AI runs a **100% local, open-source Three-Layer Background Removal System** with **zero external paid AI APIs** (no remove.bg, Clipdrop, Replicate, or external AI SaaS).

```
Upload → Image Validation → Layer 1: AI Segmentation → Mask Quality Check
       → Layer 2: Adaptive Edge Refinement / Optional RGB Trimap Alpha Matting + Anti-Halo
       → Layer 3: Interactive Manual Mask Correction (Optional) → Transparent PNG Export
```

---

## Layer 1 — AI Segmentation (`src/lib/ai-worker.mjs`)
- **Default Model:** `onnx-community/BiRefNet_lite-ONNX` (`fp32`, 214 MB ONNX weights, **MIT License**).
- **Capabilities:**
  - Full-frame `1024×1024` semantic segmentation preserving vehicle body panels, mirrors, tyres, windows, headlights, and fine spokes.
  - **Low-Contrast Adaptive Fusion:** Automatically detects extreme `white-on-white` and `dark-on-dark` images via luminance profiling and fuses a contrast-normalized secondary semantic pass without altering original output RGB colors.
  - **High-Resolution Focused Crop Refinement:** For images `> 1800px`, extracts a padded subject bounding box, runs a focused neural refinement pass, and feather-blends into the global mask while preserving original dimensions up to `4096×4096`.
  - Never uses simple color thresholding as the main segmentation method.

## Mask Quality Check & Adaptive Routing (`src/lib/mask-refiner.js`)
Right after Layer 1, `assessMaskQualityAndMattingNeed()` inspects:
- `foregroundRatio`, `transparentRatio`, `edgeSoftRatio` (semi-transparent boundary ratio), `interiorTranslucencyRatio` (semi-transparent ratio inside the subject bbox — detects glass/tinted windows/spokes), and `perimeterComplexity` (isoperimetric ratio — detects thin mirrors, spokes, hair, fur).
- Routes cleanly between two specialized Layer 2 pipelines instead of blindly applying expensive matting to every photo:
  - **Hard-Edge Segmentation Workflow (`hard-edge-refinement`):** Selected for crisp solid vehicles (cars, motorcycles) with clean silhouettes — runs connected-component fragment cleanup + tight 2–4px boundary-band RGB-snapped edge refinement (no over-smoothing or blur) + foreground color decontamination.
  - **Optional 3-Channel RGB Trimap Alpha Matting (`alpha-matting`):** Automatically triggered when soft/semi-transparent/complex boundaries are detected (glass, hair, fur, thin spokes, complex contours, or low-contrast uncertain edges). Builds a 3-region Trimap (Definite FG / Definite BG / Unknown Band) and solves exact 3×3 local RGB covariance color guided matting inside the Unknown Band, followed by multi-iteration foreground color decontamination (anti-halo spill removal).

## Layer 3 — Interactive Manual Mask Correction (`src/components/MaskRefineModal.jsx`)
Available in the Studio Editor via **Refine Mask** (and surfaced with an optional amber banner when `lowConfidence` is flagged):
- **Restore Subject** brush & **Remove Background** brush (Soft / Hard edge toggle, adjustable size `6–140`, `[` / `]` shortcuts).
- **Zoom (`50%–400%`) & Pan** (zoom buttons, mouse wheel zoom, dedicated Pan tool, Spacebar-drag, Fit Reset).
- **Preview Modes:** Transparent checkerboard, Original Ghost (35% overlay), and 100% Original toggle.
- **Undo / Redo** (20-step history + `Ctrl+Z` / `Ctrl+Y`) and **Reset**.
- **Real-time canvas updates** using same-origin `/api/projects/[id]/asset` proxy and validated RGBA PNG persistence via `POST /api/projects/[id]/mask`.

## Performance, Concurrency & Live Progress (`src/lib/bg-remover.js`, `/api/remove-bg/progress`)
- Dedicated persistent `worker_threads` worker (`src/lib/ai-worker.mjs`) prevents blocking Next.js routes.
- Singleton reused ONNX Runtime session (`enableCpuMemArena: false` caps RAM at `~600–750 MB` instead of `3.2 GB`).
- Serialized concurrency queue (`AUTOCUT_MAX_QUEUE=12`), per-job timeout (`AUTOCUT_AI_TIMEOUT_MS=90000`), and automatic worker crash recovery.
- Hardware auto-detection (`AUTOCUT_AI_DEVICE=auto`): uses NVIDIA `cuda` on Linux GPU servers with automatic CPU fallback.
- Live worker stage & percentage progress via `GET /api/remove-bg/progress?jobId=...`.

---

## Commercial License Audit (Model Weights & Bundled Components)

| Component | Version / Source | License | Commercial Use |
| --- | --- | --- | --- |
| `onnx-community/BiRefNet_lite-ONNX` (default weights) | `fp32` (214 MB) | **MIT** | Allowed |
| `onnx-community/ormbg-ONNX` (optional fast fallback) | `fp32` (168 MB) | **Apache-2.0** | Allowed |
| `@huggingface/transformers` | `4.3.2` | **Apache-2.0** | Allowed |
| `onnxruntime-node` & `onnxruntime-common` | `1.30.0` | **MIT** | Allowed |
| `sharp` (`libvips` dynamically linked) | `0.35.6` | **Apache-2.0** / **LGPL-3.0-or-later** | Allowed (server-side SaaS / dynamic link) |
| `next`, `react`, `react-dom`, `mongoose`, `jose`, `bcryptjs`, `decimal.js`, `zod`, `cloudinary` | Current | **MIT** | Allowed |
| `@aws-sdk/client-s3` | `3.1197.0` | **Apache-2.0** | Allowed |
| `nodemailer` | `11.1.0` | **MIT-0** | Allowed |
| `lucide-react` / `dotenv` | Current | **ISC** / **BSD-2-Clause** | Allowed |
| `briaai/RMBG-1.4` & `RMBG-2.0` *(NOT USED)* | — | **CC-BY-NC-4.0** (non-commercial) | **Excluded** |

---

## Setup & Verification Commands
```bash
# Pre-download open-source MIT ONNX weights into .models-cache/
npm run download:model

# Build 32-image diverse benchmark dataset
npm run dataset:ai

# Run 8-scenario Three-Layer verification (Original | Raw Mask | Refined Mask | Final PNG)
npm run test:three-layer

# Run 4-model quantitative & visual comparison benchmark
npm run benchmark:ai

# Production build & full Playwright E2E test suite
npm run build
npm run test:e2e
```
