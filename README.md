# AutoCut Studio — Remove. Replace. Transform.

Minimal, production-ready automotive AI background removal and studio backdrop replacement platform built exclusively for **Cars** and **Bikes / Motorcycles** on Next.js 15, MongoDB, Cloudflare R2 / S3 storage, and **100% local ONNX AI inference** (`onnx-community/ormbg-ONNX`, Apache-2.0).

## Key Features
- **Local Open-Source AI Background Removal**: Runs locally on CPU via `@huggingface/transformers` + `onnxruntime-node` — zero external paid AI APIs.
- **Automotive Focus Only**: Cars and Motorcycles/Bikes with 6 built-in studio backdrops plus custom background upload.
- **Simple 3-Column Image Editor**: Transparent checkerboard, Before/After slider, Zoom in/out, Reset, drag-to-position, distortion-free scale, and instant background switching.
- **Free Trial & Per-Image Usage Tracking**: First 2 images free per account (download limited to 500 KB). After 2 images, usage is tracked at `$0.29 / image` in MongoDB with full HD export unlocked (payment bypassed during preview).
- **Project Management**: Two clean folders — **Working Projects** and **Completed Projects** (create, rename, save, resume, move, re-download, delete).
- **Authentication & Profile**: Signup, Login, Logout, Forgot/Reset Password, Profile Update, Change Password, plus preserved `/admin` portal.

## Local Setup
```bash
npm install
npm run download:model
npm run dev
```

## Build & Test
```bash
npm run build
npm run test:e2e
```
