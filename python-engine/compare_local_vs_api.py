"""
Head-to-Head A/B Benchmark: Local Python CV ($0) vs Cloud Generative Image-Edit API
Supports:
  1. Gemini Image Edit (`GEMINI_API_KEY` — gemini-2.5-flash-image / gemini-2.0-flash-exp-image-generation)
  2. OpenAI Image Edit (`OPENAI_API_KEY` — gpt-image-1)
  3. FAL FLUX Kontext / Bria (`FAL_KEY`)

Usage:
  set GEMINI_API_KEY=your_key_here
  python python-engine/compare_local_vs_api.py --provider gemini

Generates a side-by-side comparison image (Original | Local Python Master PNG | Cloud API Output)
plus timing & quality metrics so you can pick the winner objectively.
"""

import os
import io
import sys
import time
import json
import base64
import argparse
import urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from car_png_generator import MasterCarPngGenerator, drop_png_on_background

STUDIO_PROMPT = (
    "Place this EXACT vehicle from the first image cleanly inside the studio showroom background "
    "from the second image. CRITICAL RULES: "
    "1) Do NOT alter the car's exact paint color, body shape, KIA/model badges, grille, headlights, "
    "alloy wheel pattern, or license plate frame in any way. "
    "2) Replace 100% of the old garage background BOTH outside the car AND seen through all car windows "
    "(windshield, front side windows, rear side windows, rear quarter glass) so the new studio showroom wall "
    "shows cleanly through natural tinted automotive glass (lighter tint on front glass, darker privacy tint on rear glass). "
    "3) Keep interior seats, headrests, steering wheel, interior mirror, pillars, and solid side mirrors realistic. "
    "4) Add a realistic dealership ground shadow under all visible tyres and chassis following the car's perspective."
)


def call_gemini_image_edit(orig_path: str, bg_path: str, api_key: str, model: str = "gemini-2.5-flash-image") -> Image.Image:
    def b64_img(p):
        buf = io.BytesIO()
        im = ImageOps.exif_transpose(Image.open(p)).convert("RGB")
        im.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        im.save(buf, format="JPEG", quality=92)
        return base64.b64encode(buf.getvalue()).decode("ascii")

    candidates = [
        (f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", {"X-goog-api-key": api_key}),
        (f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent?key={api_key}", {}),
        ("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent", {"X-goog-api-key": api_key}),
        ("https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash-image-preview:generateContent?key=" + api_key, {}),
    ]

    payload = json.dumps({
        "contents": [{
            "role": "user",
            "parts": [
                {"text": STUDIO_PROMPT},
                {"inline_data": {"mime_type": "image/jpeg", "data": b64_img(orig_path)}},
                {"inline_data": {"mime_type": "image/jpeg", "data": b64_img(bg_path)}},
            ]
        }],
        "generationConfig": {"responseModalities": ["IMAGE", "TEXT"]},
    }).encode("utf-8")

    last_err = None
    for url, extra_hdr in candidates:
        try:
            hdrs = {"Content-Type": "application/json", **extra_hdr}
            req = urllib.request.Request(url, data=payload, headers=hdrs, method="POST")
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            for cand in data.get("candidates", []):
                for part in cand.get("content", {}).get("parts", []):
                    inline = part.get("inlineData") or part.get("inline_data")
                    if inline and inline.get("data"):
                        raw = base64.b64decode(inline["data"])
                        print("Used Gemini endpoint:", url.split("?")[0])
                        return Image.open(io.BytesIO(raw)).convert("RGB")
            last_err = f"No image part from {url.split('?')[0]}: {json.dumps(data)[:250]}"
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")[:300]
            last_err = f"HTTP {e.code} on {url.split('?')[0]}: {body}"
        except Exception as e:
            last_err = f"{type(e).__name__} on {url.split('?')[0]}: {e}"
    raise RuntimeError(last_err or "Gemini image edit failed on all endpoints")


def call_openai_image_edit(orig_path: str, bg_path: str, api_key: str) -> Image.Image:
    """Calls OpenAI Images Edits endpoint (`gpt-image-1`) with multipart form upload."""
    boundary = "----AutoCutBoundary7MA4YWxkTrZu0gW"
    parts = []

    def add_field(name, val):
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{val}\r\n".encode())

    def add_file(name, filename, img_path):
        buf = io.BytesIO()
        ImageOps.exif_transpose(Image.open(img_path)).convert("PNG").save(buf, format="PNG")
        header = (
            f"--{boundary}\r\n"
            f"Content-Disposition: form-data; name=\"{name}\"; filename=\"{filename}\"\r\n"
            f"Content-Type: image/png\r\n\r\n"
        ).encode()
        parts.append(header + buf.getvalue() + b"\r\n")

    add_field("model", "gpt-image-1")
    add_field("prompt", STUDIO_PROMPT)
    add_field("size", "1536x1024")
    add_field("quality", "high")
    add_file("image[]", "car.png", orig_path)
    add_file("image[]", "background.png", bg_path)
    parts.append(f"--{boundary}--\r\n".encode())

    req = urllib.request.Request(
        "https://api.openai.com/v1/images/edits",
        data=b"".join(parts),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    b64 = data["data"][0]["b64_json"]
    return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB")


def make_side_by_side(orig_img: Image.Image, local_img: Image.Image, api_img: Image.Image, labels: list, out_path: str):
    tw, th = 800, 500
    panels = []
    for im in (orig_img, local_img, api_img):
        panels.append(ImageOps.fit(im.convert("RGB"), (tw, th), Image.Resampling.LANCZOS))
    sheet = Image.new("RGB", (tw * 3 + 24, th + 54), (15, 18, 24))
    draw = ImageDraw.Draw(sheet)
    for i, (p, lbl) in enumerate(zip(panels, labels)):
        x = 6 + i * (tw + 6)
        sheet.paste(p, (x, 42))
        draw.text((x + 12, 14), lbl, fill=(240, 245, 255))
    sheet.save(out_path, quality=94)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", choices=["auto", "gemini", "openai"], default="auto")
    parser.add_argument("--car", default=r"d:\BGremover\reference\input\WhatsApp Image 2026-12-30 at 12.03.24 PM (2).jpeg")
    parser.add_argument("--bg", default=r"d:\BGremover\public\backgrounds\concrete-gallery.webp")
    parser.add_argument("--out", default=r"d:\BGremover\python-engine\ab_comparison.jpg")
    args = parser.parse_args()

    gem_key = os.environ.get("GEMINI_API_KEY", "").strip()
    oai_key = os.environ.get("OPENAI_API_KEY", "").strip()
    provider = args.provider
    if provider == "auto":
        provider = "gemini" if gem_key else ("openai" if oai_key else "")
    if not provider:
        print("No API key found. Set GEMINI_API_KEY or OPENAI_API_KEY in environment to run API comparison.")
        sys.exit(2)

    # 1. Local Python Master Transparent-Glass PNG
    gen = MasterCarPngGenerator(r"d:\BGremover\.models-cache")
    t0 = time.perf_counter()
    master_rgba, _ = gen.generate_transparent_glass_car_png(args.car)
    bg_rgb = np.array(Image.open(args.bg).convert("RGB"))
    local_comp = Image.fromarray(drop_png_on_background(master_rgba, bg_rgb, 1600, 1000))
    local_ms = int((time.perf_counter() - t0) * 1000)
    print(f"[Local Python CV] Done in {local_ms}ms ($0.00/img)")

    # 2. Cloud Generative Image-Edit API
    t1 = time.perf_counter()
    if provider == "gemini":
        api_img = call_gemini_image_edit(args.car, args.bg, gem_key)
        api_label = "Gemini Image Edit API"
    else:
        api_img = call_openai_image_edit(args.car, args.bg, oai_key)
        api_label = "OpenAI gpt-image-1 API"
    api_ms = int((time.perf_counter() - t1) * 1000)
    print(f"[{api_label}] Done in {api_ms}ms")

    orig_img = ImageOps.exif_transpose(Image.open(args.car)).convert("RGB")
    make_side_by_side(
        orig_img,
        local_comp,
        api_img,
        [
            "1. Original Garage Photo",
            f"2. Local Python Master PNG ({local_ms}ms | $0)",
            f"3. {api_label} ({api_ms}ms)",
        ],
        args.out,
    )
    print(f"Saved side-by-side A/B comparison -> {args.out}")


if __name__ == "__main__":
    main()
