"""
Standalone Python Automotive Studio Engine (Option 2: Pure Local CV — $0 API cost, CPU-friendly)
Stack: OpenCV + NumPy + SciPy + PyMatting (Large-Kernel Closed-Form Matting) + ONNX Runtime

Pipeline:
  1. Vehicle Cutout (BiRefNet-lite ONNX or pre-computed cutout PNG) + edge color decontamination
  2. CAD-Smooth 2-Zone Car Glass Mask (mitbersh_parts.onnx + OpenCV guided snap & contour smoothing)
     - Explicitly protects side mirror housings, pillars, roof rails, paint, badges, and wheels
  3. Per-Pane PyMatting Glass Compositing:
     - Open glass panes (windshield, front side, straight-rear): 3-zone CIE Lab trimap + PyMatting
       LKM Closed-Form Matting + ML foreground color decontamination (zero fringe, crisp headrests/mirror!)
     - Dark factory privacy panes (side rear door & quarter glass): clean studio privacy tint showing
       the exact aligned new background with zero garage trusses, yellow dots, or fluorescent ceiling arcs
  4. Perspective 3-Layer Ground Shadow (exact tyre contact detection + angled chassis umbra + wide ambient fade)
"""

import os
import sys
import time
import glob
import math
import argparse
import numpy as np
import cv2
from PIL import Image, ImageOps
import onnxruntime as ort
from pymatting import estimate_alpha_lkm, estimate_foreground_ml

# 33 side-aware automotive part classes from mitbersh/car-parts-segmentation
MITBERSH_NAMES = {
    0: "back-bumper", 1: "back-windshield", 2: "front-bumper", 3: "grille", 4: "hood",
    5: "left_back-door", 6: "left_back-wheel", 7: "left_back-window", 8: "left_fender",
    9: "left_front-door", 10: "left_front-wheel", 11: "left_front-window", 12: "left_headlight",
    13: "left_mirror", 14: "left_quarter-panel", 15: "left_rocker-panel", 16: "left_tail-light",
    17: "license-plate", 18: "right_back-door", 19: "right_back-wheel", 20: "right_back-window",
    21: "right_fender", 22: "right_front-door", 23: "right_front-wheel", 24: "right_front-window",
    25: "right_headlight", 26: "right_mirror", 27: "right_quarter-panel", 28: "right_rocker-panel",
    29: "right_tail-light", 30: "roof", 31: "trunk", 32: "windshield",
}

FRONT_GLASS_CLS = {"windshield", "left_front-window", "right_front-window", "front_glass"}
REAR_GLASS_CLS = {"back-windshield", "left_back-window", "right_back-window", "back_glass"}
MIRROR_CLS = {"left_mirror", "right_mirror"}
SOLID_BODY_CLS = {
    "hood", "roof", "trunk", "grille", "back-bumper", "front-bumper",
    "left_fender", "right_fender", "left_front-door", "right_front-door",
    "left_back-door", "right_back-door", "left_quarter-panel", "right_quarter-panel",
    "left_rocker-panel", "right_rocker-panel", "left_front-wheel", "right_front-wheel",
    "left_back-wheel", "right_back-wheel", "left_headlight", "right_headlight",
    "left_tail-light", "right_tail-light",
}


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def guided_filter_gray(guide: np.ndarray, src: np.ndarray, radius: int, eps: float) -> np.ndarray:
    """Fast vectorized O(N) He et al. Guided Filter using OpenCV boxFilter."""
    k = (2 * radius + 1, 2 * radius + 1)
    mean_i = cv2.boxFilter(guide, cv2.CV_32F, k, borderType=cv2.BORDER_REFLECT)
    mean_p = cv2.boxFilter(src, cv2.CV_32F, k, borderType=cv2.BORDER_REFLECT)
    corr_i = cv2.boxFilter(guide * guide, cv2.CV_32F, k, borderType=cv2.BORDER_REFLECT)
    corr_ip = cv2.boxFilter(guide * src, cv2.CV_32F, k, borderType=cv2.BORDER_REFLECT)
    var_i = np.maximum(0.0, corr_i - mean_i * mean_i)
    cov_ip = corr_ip - mean_i * mean_p
    a = cov_ip / (var_i + eps)
    b = mean_p - a * mean_i
    mean_a = cv2.boxFilter(a, cv2.CV_32F, k, borderType=cv2.BORDER_REFLECT)
    mean_b = cv2.boxFilter(b, cv2.CV_32F, k, borderType=cv2.BORDER_REFLECT)
    return np.clip(mean_a * guide + mean_b, 0.0, 1.0)


def load_exif_rgb(path: str) -> np.ndarray:
    img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    return np.array(img, dtype=np.uint8)


def load_rgba(path: str) -> np.ndarray:
    img = Image.open(path).convert("RGBA")
    return np.array(img, dtype=np.uint8)


def nms_by_class(dets, iou_thresh=0.45):
    dets.sort(key=lambda d: d["score"], reverse=True)
    kept = []
    for d in dets:
        suppress = False
        for k in kept:
            if k["cls"] != d["cls"]:
                continue
            ix1 = max(d["x1"], k["x1"])
            iy1 = max(d["y1"], k["y1"])
            ix2 = min(d["x2"], k["x2"])
            iy2 = min(d["y2"], k["y2"])
            inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
            area_d = max(1.0, (d["x2"] - d["x1"]) * (d["y2"] - d["y1"]))
            area_k = max(1.0, (k["x2"] - k["x1"]) * (k["y2"] - k["y1"]))
            union = area_d + area_k - inter
            if union > 0 and (inter / union) > iou_thresh:
                suppress = True
                break
        if not suppress:
            kept.append(d)
    return kept


class PythonCarStudioEngine:
    def __init__(self, models_dir: str):
        glass_onnx = os.path.join(models_dir, "car-glass-seg", "mitbersh_parts.onnx")
        biref_onnx = os.path.join(models_dir, "onnx-community", "BiRefNet_lite-ONNX", "onnx", "model.onnx")

        if not os.path.exists(glass_onnx):
            raise FileNotFoundError(f"Missing glass ONNX model: {glass_onnx}")
        self.glass_sess = ort.InferenceSession(glass_onnx, providers=["CPUExecutionProvider"])
        self.biref_sess = (
            ort.InferenceSession(biref_onnx, providers=["CPUExecutionProvider"])
            if os.path.exists(biref_onnx)
            else None
        )

    def remove_background_birefnet(self, orig_rgb: np.ndarray) -> np.ndarray:
        """Runs local BiRefNet-lite ONNX in Python + edge color cleanup to produce RGBA cutout."""
        if self.biref_sess is None:
            raise RuntimeError("BiRefNet ONNX model not found.")
        h, w = orig_rgb.shape[:2]
        inp_size = 1024
        resized = cv2.resize(orig_rgb, (inp_size, inp_size), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0
        mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
        norm = (resized - mean) / std
        tensor = np.transpose(norm, (2, 0, 1))[None, ...]

        inp_name = self.biref_sess.get_inputs()[0].name
        out = self.biref_sess.run(None, {inp_name: tensor})[-1]
        logits = np.squeeze(out)
        prob = 1.0 / (1.0 + np.exp(-np.clip(logits, -20.0, 20.0)))
        alpha = cv2.resize(prob.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        alpha = np.clip(alpha, 0.0, 1.0)

        # Clean soft edges
        alpha_u8 = (smoothstep(0.08, 0.92, alpha) * 255.0).astype(np.uint8)
        rgba = np.dstack([orig_rgb, alpha_u8])
        return rgba

    def segment_glass_masks(self, orig_rgb: np.ndarray, cut_alpha_u8: np.ndarray):
        """
        Generates CAD-smooth 2-zone glass masks (front_mask, rear_mask in float32 [0..1])
        aligned 1:1 with `orig_rgb` & `cut_alpha_u8`.
        """
        out_h, out_w = orig_rgb.shape[:2]
        img_size = 640
        scale = min(img_size / out_w, img_size / out_h)
        nw = max(32, int(round(out_w * scale)))
        nh = max(32, int(round(out_h * scale)))
        pad_x = (img_size - nw) // 2
        pad_y = (img_size - nh) // 2

        resized = cv2.resize(orig_rgb, (nw, nh), interpolation=cv2.INTER_AREA)
        canvas = np.full((img_size, img_size, 3), 114, dtype=np.uint8)
        canvas[pad_y:pad_y + nh, pad_x:pad_x + nw] = resized

        inp = np.transpose(canvas.astype(np.float32) / 255.0, (2, 0, 1))[None, ...]
        inp_name = self.glass_sess.get_inputs()[0].name
        out0, out1 = self.glass_sess.run(None, {inp_name: inp})

        # out0: [1, 4+nc+32, N], out1: [1, 32, mh, mw]
        pred = out0[0]
        proto = out1[0]
        ch, num_box = pred.shape
        nm, mh, mw = proto.shape
        nc = ch - 4 - nm

        cls_scores = pred[4:4 + nc, :]  # [nc, N]
        best_c = np.argmax(cls_scores, axis=0)
        best_s = cls_scores[best_c, np.arange(num_box)]

        dets = []
        valid_idxs = np.where(best_s > 0.25)[0]
        for i in valid_idxs:
            c_idx = int(best_c[i])
            score = float(best_s[i])
            cls_name = MITBERSH_NAMES.get(c_idx, str(c_idx))

            if cls_name in ("windshield", "back-windshield"):
                min_s = 0.44
            elif cls_name in FRONT_GLASS_CLS or cls_name in REAR_GLASS_CLS:
                min_s = 0.26
            elif cls_name in MIRROR_CLS:
                min_s = 0.28
            else:
                min_s = 0.42
            if score < min_s:
                continue

            cx, cy, bw, bh = pred[0:4, i]
            # Reject thin edge-on windshield / spoiler slivers on pure side profiles
            if cls_name in ("windshield", "back-windshield") and bw < img_size * 0.11 and score < 0.84:
                continue

            dets.append({
                "cls": cls_name,
                "score": score,
                "x1": float(cx - bw / 2),
                "y1": float(cy - bh / 2),
                "x2": float(cx + bw / 2),
                "y2": float(cy + bh / 2),
                "coeff": pred[4 + nc:, i],
            })

        kept = nms_by_class(dets, 0.45)

        front_p = np.zeros((mh, mw), dtype=np.float32)
        rear_p = np.zeros((mh, mw), dtype=np.float32)
        mirror_p = np.zeros((mh, mw), dtype=np.float32)
        solid_p = np.zeros((mh, mw), dtype=np.float32)
        proto_flat = proto.reshape(nm, mh * mw)

        detected_parts = []
        for d in kept:
            cls_name = d["cls"]
            if cls_name in FRONT_GLASS_CLS:
                target = front_p
                detected_parts.append((cls_name, "front", round(d["score"], 3)))
            elif cls_name in REAR_GLASS_CLS:
                target = rear_p
                detected_parts.append((cls_name, "rear", round(d["score"], 3)))
            elif cls_name in MIRROR_CLS:
                target = mirror_p
                detected_parts.append((cls_name, "mirror", round(d["score"], 3)))
            elif cls_name in SOLID_BODY_CLS:
                target = solid_p
            else:
                continue

            mx1 = max(0, int(math.floor((d["x1"] / img_size) * mw)))
            my1 = max(0, int(math.floor((d["y1"] / img_size) * mh)))
            mx2 = min(mw, int(math.ceil((d["x2"] / img_size) * mw)) + 1)
            my2 = min(mh, int(math.ceil((d["y2"] / img_size) * mh)) + 1)
            if mx2 <= mx1 or my2 <= my1:
                continue

            raw_map = (d["coeff"] @ proto_flat).reshape(mh, mw)
            prob = 1.0 / (1.0 + np.exp(-np.clip(raw_map[my1:my2, mx1:mx2], -20.0, 20.0)))
            if target is solid_p:
                prob = prob * min(1.0, d["score"] * 1.05)
            target[my1:my2, mx1:mx2] = np.maximum(target[my1:my2, mx1:mx2], prob)

        # Suppress glass probability where solid body panels or side mirror housings dominate
        blocker = np.maximum(mirror_p * 1.18, np.clip((solid_p - 0.54) / 0.46, 0.0, 1.0))
        suppress = np.clip(1.0 - blocker, 0.0, 1.0)
        front_p = np.where((front_p < 0.80) | (mirror_p > 0.32), front_p * suppress, front_p)
        rear_p = np.where((rear_p < 0.80) | (mirror_p > 0.32), rear_p * suppress, rear_p)

        # Continuous bicubic upscale 160x160 -> 640x640 -> crop -> full out_w x out_h
        def upscale_prob(p160):
            p640 = cv2.resize(p160, (img_size, img_size), interpolation=cv2.INTER_CUBIC)
            cropped = p640[pad_y:pad_y + nh, pad_x:pad_x + nw]
            return np.clip(cv2.resize(cropped, (out_w, out_h), interpolation=cv2.INTER_CUBIC), 0.0, 1.0)

        f_full = upscale_prob(front_p)
        r_full = upscale_prob(rear_p)
        m_full = upscale_prob(mirror_p)

        # Eroded vehicle silhouette guard (protects roof rails & outer edge from glass bleed)
        trim_px = max(4, int(round(max(out_w, out_h) / 300)))
        cut_bin = (cut_alpha_u8 >= 180).astype(np.uint8)
        kern = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * trim_px + 1, 2 * trim_px + 1))
        cut_inner = cv2.erode(cut_bin, kern).astype(np.float32)

        # Mirror guard keeps side mirror housing 100% solid with smooth contoured falloff (no straight bbox line!)
        mir_bin = (m_full >= 0.45).astype(np.float32)
        mir_guard = cv2.GaussianBlur(mir_bin, (9, 9), 2.2)

        # High-res luminance guided snapping onto crisp real window seals
        guide_lum = cv2.cvtColor(orig_rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
        f_seed = np.where(f_full >= r_full, smoothstep(0.45, 0.62, f_full), 0.0) * cut_inner * (1.0 - mir_guard)
        r_seed = np.where(r_full > f_full, smoothstep(0.45, 0.62, r_full), 0.0) * cut_inner * (1.0 - mir_guard)

        snap_rad = max(4, min(10, int(round(max(out_w, out_h) / 220))))
        f_snap = guided_filter_gray(guide_lum, f_seed.astype(np.float32), snap_rad, 0.015)
        r_snap = guided_filter_gray(guide_lum, r_seed.astype(np.float32), snap_rad, 0.015)

        # Smooth anti-aliased boundary + drop tiny disconnected noise flecks (< 0.05% of image area)
        f_clean = smoothstep(0.32, 0.68, cv2.GaussianBlur(f_snap, (5, 5), 1.2)) * cut_inner * (1.0 - mir_guard)
        r_clean = smoothstep(0.34, 0.68, cv2.GaussianBlur(r_snap, (5, 5), 1.2)) * cut_inner * (1.0 - mir_guard)

        min_area = max(120, int(out_w * out_h * 0.0005))
        for mask_arr in (f_clean, r_clean):
            bin_m = (mask_arr > 0.25).astype(np.uint8)
            num_l, labels, stats, _ = cv2.connectedComponentsWithStats(bin_m, connectivity=8)
            for l_id in range(1, num_l):
                if stats[l_id, cv2.CC_STAT_AREA] < min_area:
                    mask_arr[labels == l_id] = 0.0

        # Mutually exclusive front vs rear ownership
        f_out = np.where(f_clean >= r_clean, f_clean, 0.0).astype(np.float32)
        r_out = np.where(r_clean > f_clean, r_clean, 0.0).astype(np.float32)
        return f_out, r_out, detected_parts

    def composite_glass_pymatting(
        self,
        car_rgba: np.ndarray,
        front_mask: np.ndarray,
        rear_mask: np.ndarray,
        bg_crop_rgb: np.ndarray,
        front_tint: float = 0.24,
        rear_tint: float = 0.54,
    ) -> np.ndarray:
        """
        True Physics-Based Automotive Glass Compositor using PyMatting (LKM Closed-Form Matting):
          - Processes each window pane cleanly via connected components.
          - Open glass panes (windshield, front side, straight-rear): solves true Closed-Form
            alpha matting for solid cabin interior (seats, headrests, steering wheel, mirror, headliner)
            vs open see-through window, decontaminates foreground colors with `estimate_foreground_ml`,
            and composites the aligned new studio background cleanly with zero fringe or distortion.
          - Dark factory privacy panes (side rear door & quarter glass): renders silky-smooth dark
            privacy tinted new background with subtle studio vertical glass sheen and zero garage clutter.
        """
        out = car_rgba.copy()
        h, w = out.shape[:2]
        car_rgb_f = out[:, :, :3].astype(np.float32) / 255.0
        bg_rgb_f = bg_crop_rgb.astype(np.float32) / 255.0

        # Compute perceptual CIE Lab on the car image once (L in [0..100], C = chroma)
        lab = cv2.cvtColor(out[:, :, :3], cv2.COLOR_RGB2LAB).astype(np.float32)
        L_chan = lab[:, :, 0] * (100.0 / 255.0)
        a_chan = lab[:, :, 1] - 128.0
        b_chan = lab[:, :, 2] - 128.0
        C_chan = np.sqrt(a_chan * a_chan + b_chan * b_chan)

        # Natural cool automotive glass tint bases (0..1)
        front_base = np.array([14.0, 20.0, 19.0], dtype=np.float32) / 255.0
        rear_base = np.array([10.0, 12.0, 14.0], dtype=np.float32) / 255.0

        def process_zone(zone_mask: np.ndarray, is_rear: bool):
            bin_z = (zone_mask > 0.08).astype(np.uint8)
            num_l, labels, stats, _ = cv2.connectedComponentsWithStats(bin_z, connectivity=8)
            if num_l <= 1:
                return

            base_tint = rear_tint if is_rear else front_tint
            tint_col = rear_base if is_rear else front_base

            for l_id in range(1, num_l):
                area = stats[l_id, cv2.CC_STAT_AREA]
                if area < 150:
                    continue

                x0 = max(0, stats[l_id, cv2.CC_STAT_LEFT] - 12)
                y0 = max(0, stats[l_id, cv2.CC_STAT_TOP] - 12)
                x1 = min(w, stats[l_id, cv2.CC_STAT_LEFT] + stats[l_id, cv2.CC_STAT_WIDTH] + 12)
                y1 = min(h, stats[l_id, cv2.CC_STAT_TOP] + stats[l_id, cv2.CC_STAT_HEIGHT] + 12)

                pw, ph = x1 - x0, y1 - y0
                pane_m = zone_mask[y0:y1, x0:x1] * (labels[y0:y1, x0:x1] == l_id).astype(np.float32)
                # Slightly dilate pane mask ownership back onto its anti-aliased edge
                pane_owner = cv2.dilate((labels[y0:y1, x0:x1] == l_id).astype(np.uint8), np.ones((5, 5), np.uint8))
                pane_m = zone_mask[y0:y1, x0:x1] * pane_owner.astype(np.float32)

                img_crop = car_rgb_f[y0:y1, x0:x1]
                bg_crop = bg_rgb_f[y0:y1, x0:x1]
                L_crop = L_chan[y0:y1, x0:x1]
                C_crop = C_chan[y0:y1, x0:x1]
                in_pane = pane_m > 0.25

                # Vertical glass gradient (subtle realistic roof shade + subtle tempered glass sheen)
                rel_y = np.linspace(0.0, 1.0, ph, dtype=np.float32)[:, None]
                sun_strip = np.where(rel_y < 0.22, (1.0 - rel_y / 0.22) * (0.035 if is_rear else 0.05), 0.0)
                eff_tint = np.clip(base_tint + sun_strip, 0.0, 0.94)[:, :, None]

                # Preserve 95% true new-background color cleanly through tinted glass
                bg_gray = (0.299 * bg_crop[:, :, 0] + 0.587 * bg_crop[:, :, 1] + 0.114 * bg_crop[:, :, 2])[:, :, None]
                clean_bg = bg_crop * 0.95 + bg_gray * 0.05
                tinted_bg = clean_bg * (1.0 - eff_tint) + tint_col[None, None, :] * eff_tint

                # Classify dark factory privacy glass vs genuine bright see-through rear windshield
                # using 70th-percentile lightness excluding extreme specular ceiling glare (L > 82):
                # keeps straight-rear #05 headrests while turning #03/#04/#06 privacy glass 100% spotless!
                pane_L = L_crop[in_pane]
                non_spec_L = pane_L[pane_L < 82.0]
                p70_L = float(np.percentile(non_spec_L, 70)) if len(non_spec_L) > 20 else 0.0

                if is_rear and p70_L < 14.5:
                    # DARK FACTORY PRIVACY PANE: 100% clean new background with sleek privacy tint & subtle studio sheen
                    sheen = np.maximum(0.0, (0.42 - np.abs(rel_y - 0.34)) * 0.035)[:, :, None]
                    glass_rgb = np.clip(tinted_bg + sheen, 0.0, 1.0)
                    blend_w = pane_m[:, :, None]
                    blended = img_crop * (1.0 - blend_w) + glass_rgb * blend_w
                    out[y0:y1, x0:x1, :3] = np.clip(np.round(blended * 255.0), 0, 255).astype(np.uint8)
                    continue

                # OPEN SEE-THROUGH PANE (windshield, front side windows, or open straight-rear windshield):
                # Build automatic 3-zone trimap for PyMatting Closed-Form / Large-Kernel Alpha Matting!
                #   1.0 = Solid pitch-black cabin interior (headrests, seats, steering wheel, mirror, headliner)
                #   0.0 = Open see-through window (old garage walls, curtains & dark curtain folds, forklift, shelves)
                #   0.5 = Unknown edge transition band solved mathematically by PyMatting!
                if is_rear:
                    sure_fg_raw = (L_crop < 8.5) & (C_crop < 8.5) & in_pane
                    sure_bg_raw = ((L_crop > 12.5) | ((C_crop > 8.0) & (L_crop > 8.0))) & in_pane
                else:
                    sure_fg_raw = (L_crop < 9.5) & (C_crop < 8.5) & in_pane
                    sure_bg_raw = ((L_crop > 13.0) | ((C_crop > 7.5) & (L_crop > 8.5))) & in_pane

                # Morphologically open `sure_fg` with 11x11 kernel to eliminate thin vertical curtain folds &
                # garage shelving bars while keeping thick solid headrests, seats, steering wheel & mirror intact!
                k_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
                sure_fg = cv2.morphologyEx(sure_fg_raw.astype(np.uint8), cv2.MORPH_OPEN, k_open)
                k_er = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
                sure_fg = cv2.erode(sure_fg, k_er)
                sure_bg = cv2.erode(sure_bg_raw.astype(np.uint8), k_er)

                has_fg = int(np.sum(sure_fg)) > 40
                has_bg = int(np.sum(sure_bg)) > 40

                if has_fg and has_bg:
                    trimap = np.full((ph, pw), 0.5, dtype=np.float64)
                    # Outside the glass pane itself, mark as sure foreground so window frame stays razor-sharp
                    trimap[~in_pane] = 1.0
                    trimap[sure_fg > 0] = 1.0
                    trimap[sure_bg > 0] = 0.0

                    # Solve exact Large-Kernel Closed-Form Matting in float64 (PyMatting)
                    img_f64 = np.ascontiguousarray(img_crop, dtype=np.float64)
                    alpha_fg = estimate_alpha_lkm(img_f64, trimap).astype(np.float32)
                    alpha_fg = np.clip(alpha_fg, 0.0, 1.0)

                    # Decontaminate interior foreground colors along edges so zero garage beige/yellow bleeds!
                    fg_clean = estimate_foreground_ml(img_f64, alpha_fg.astype(np.float64)).astype(np.float32)
                    # Gently desaturate surviving interior pixels inside the glass mask so cabin blacks stay crisp neutral
                    fg_gray = (0.299 * fg_clean[:, :, 0] + 0.587 * fg_clean[:, :, 1] + 0.114 * fg_clean[:, :, 2])[:, :, None]
                    fg_clean = fg_clean * 0.45 + fg_gray * 0.55

                    # Crisp smooth contrast curve on see-through weight
                    see_through = 1.0 - smoothstep(0.10, 0.90, alpha_fg)
                elif has_bg and not has_fg:
                    # Pure open glass pane (no solid seats/headrests visible inside this pane)
                    see_through = np.ones((ph, pw), dtype=np.float32)
                    fg_clean = img_crop
                else:
                    # Mostly dark pane -> smooth clean dark privacy look
                    see_through = np.ones((ph, pw), dtype=np.float32) * 0.85
                    fg_clean = img_crop

                # Preserve ONLY crisp natural white exterior specular glare on front glass (never dull garage clutter)
                glass_rgb = tinted_bg.copy()
                if not is_rear:
                    glare = smoothstep(92.0, 99.0, L_crop) * (1.0 - np.clip(C_crop / 8.0, 0.0, 1.0)) * 0.35
                    glass_rgb = 1.0 - (1.0 - glass_rgb) * (1.0 - glare[:, :, None])

                # Composite decontaminated interior over clean tinted new background inside the glass pane
                pane_comp = fg_clean * (1.0 - see_through[:, :, None]) + glass_rgb * see_through[:, :, None]
                blend_w = pane_m[:, :, None]
                blended = img_crop * (1.0 - blend_w) + pane_comp * blend_w
                out[y0:y1, x0:x1, :3] = np.clip(np.round(blended * 255.0), 0, 255).astype(np.uint8)

        process_zone(front_mask, is_rear=False)
        process_zone(rear_mask, is_rear=True)
        return out

    def build_perspective_ground_shadow(
        self,
        car_alpha_u8: np.ndarray,
        canvas_w: int,
        canvas_h: int,
        paste_left: int,
        paste_top: int,
        clip_bottom_y: int,
        opacity: float = 0.86,
        softness: float = 0.50,
    ) -> np.ndarray:
        """
        Builds a photorealistic 3-layer perspective ground shadow (matching /reference/target):
          1. Tight pitch-black contact shadows strictly under each visible tyre contact patch
          2. Soft dark perspective undercarriage shadow filling the chassis span between tyres
          3. Wide faint ambient floor occlusion fading smoothly outward with zero hard edges
        """
        ch, cw = car_alpha_u8.shape
        ys, xs = np.where(car_alpha_u8 >= 160)
        if len(xs) < 100:
            return np.zeros((canvas_h, canvas_w, 4), dtype=np.uint8)

        min_x, max_x = int(xs.min()), int(xs.max())
        min_y, max_y = int(ys.min()), int(ys.max())
        veh_w = max(1, max_x - min_x)
        veh_h = max(1, max_y - min_y)

        # Trace exact bottom-most solid pixel y(x) for every column across the vehicle width
        bottom_y = np.full(cw, -1, dtype=np.int32)
        for x in range(min_x, max_x + 1):
            col_ys = np.where(car_alpha_u8[:, x] >= 160)[0]
            if len(col_ys) > 0:
                bottom_y[x] = int(col_ys[-1])

        # Find tyre contact clusters (local maxima near the lowest bottom-contour points!)
        valid_x = np.where(bottom_y >= 0)[0]
        # Smooth bottom profile slightly to find left & right wheel contact zones
        left_half = valid_x[valid_x < min_x + int(veh_w * 0.48)]
        right_half = valid_x[valid_x > min_x + int(veh_w * 0.52)]

        contacts = []
        for half_xs in (left_half, right_half):
            if len(half_xs) < 5:
                continue
            half_ys = bottom_y[half_xs]
            peak_y = int(np.percentile(half_ys, 97))
            near_peak = half_xs[half_ys >= peak_y - max(6, int(veh_h * 0.025))]
            if len(near_peak) > 0:
                c_x1, c_x2 = int(near_peak.min()), int(near_peak.max())
                c_cx = int(round((c_x1 + c_x2) / 2))
                c_cy = int(np.median(bottom_y[near_peak]))
                c_rw = max(int(veh_w * 0.055), int((c_x2 - c_x1) * 0.62))
                contacts.append((paste_left + c_cx, paste_top + c_cy, c_rw))

        # Fallback if straight front/rear or narrow angle
        if len(contacts) < 2:
            c1x = paste_left + min_x + int(veh_w * 0.20)
            c2x = paste_left + min_x + int(veh_w * 0.80)
            cy = paste_top + max_y
            contacts = [(c1x, cy, int(veh_w * 0.11)), (c2x, cy, int(veh_w * 0.11))]

        (x1, y1, r1), (x2, y2, r2) = contacts[0], contacts[-1]
        # Perspective ground line connecting the two tyre contact zones
        shadow_acc = np.zeros((canvas_h, canvas_w), dtype=np.float32)

        # Layer 1: Wide faint ambient floor shadow (angled ellipse along wheel axis)
        amb = np.zeros((canvas_h, canvas_w), dtype=np.float32)
        mid_x = int(round((x1 + x2) / 2))
        mid_y = int(round((y1 + y2) / 2)) + max(2, int(veh_h * 0.012))
        angle_deg = math.degrees(math.atan2(y2 - y1, max(1, x2 - x1)))
        span = math.hypot(x2 - x1, y2 - y1)
        cv2.ellipse(
            amb,
            (mid_x, mid_y),
            (max(20, int(veh_w * 0.50)), max(12, int(veh_h * 0.085))),
            angle_deg,
            0,
            360,
            1.0,
            -1,
        )
        sig_amb = max(14.0, veh_h * (0.042 + 0.045 * softness))
        amb = cv2.GaussianBlur(amb, (0, 0), sigmaX=sig_amb * 1.35, sigmaY=sig_amb * 0.72)
        shadow_acc = np.maximum(shadow_acc, amb * (0.34 * opacity))

        # Layer 2: Soft dark undercarriage chassis shadow (perspective quadrilateral filling gap between wheels)
        chassis = np.zeros((canvas_h, canvas_w), dtype=np.float32)
        lift = max(8, int(veh_h * 0.045))
        drop = max(6, int(veh_h * 0.024))
        pad_l = max(12, int(r1 * 0.85))
        pad_r = max(12, int(r2 * 0.85))
        pts = np.array([
            [x1 - pad_l, y1 - lift],
            [x2 + pad_r, y2 - lift],
            [x2 + int(pad_r * 0.75), y2 + drop],
            [x1 - int(pad_l * 0.75), y1 + drop],
        ], dtype=np.int32)
        cv2.fillConvexPoly(chassis, pts, 1.0)
        sig_ch = max(8.0, veh_h * (0.022 + 0.028 * softness))
        chassis = cv2.GaussianBlur(chassis, (0, 0), sigmaX=sig_ch * 1.2, sigmaY=sig_ch * 0.65)
        shadow_acc = 1.0 - (1.0 - shadow_acc) * (1.0 - chassis * (0.68 * opacity))

        # Layer 3: Tight pitch-black tyre contact shadows directly under each visible tyre
        contact_map = np.zeros((canvas_h, canvas_w), dtype=np.float32)
        for cx, cy, rw in contacts:
            cv2.ellipse(
                contact_map,
                (cx, cy + max(1, int(veh_h * 0.004))),
                (max(12, int(rw * 1.12)), max(4, int(veh_h * 0.017))),
                angle_deg * 0.5,
                0,
                360,
                1.0,
                -1,
            )
        sig_ct = max(3.0, veh_h * (0.008 + 0.008 * softness))
        contact_map = cv2.GaussianBlur(contact_map, (0, 0), sigmaX=sig_ct * 1.4, sigmaY=sig_ct * 0.7)
        shadow_acc = 1.0 - (1.0 - shadow_acc) * (1.0 - contact_map * min(0.96, 0.94 * opacity))

        # Clip cleanly above dealership bottom banner if present
        if clip_bottom_y < canvas_h:
            shadow_acc[clip_bottom_y:, :] = 0.0

        rgba_shadow = np.zeros((canvas_h, canvas_w, 4), dtype=np.uint8)
        rgba_shadow[:, :, 0] = 8
        rgba_shadow[:, :, 1] = 10
        rgba_shadow[:, :, 2] = 14
        rgba_shadow[:, :, 3] = np.clip(np.round(shadow_acc * 255.0), 0, 255).astype(np.uint8)
        return rgba_shadow

    def generate_studio_image(
        self,
        orig_path: str,
        bg_path: str,
        cutout_path: str = None,
        out_w: int = 1600,
        out_h: int = 1000,
        car_scale: float = 0.85,
        has_bottom_banner: bool = False,
        front_tint: float = 0.24,
        rear_tint: float = 0.54,
        shadow_opacity: float = 0.88,
        shadow_softness: float = 0.48,
    ):
        t0 = time.perf_counter()
        orig_rgb = load_exif_rgb(orig_path)

        if cutout_path and os.path.exists(cutout_path):
            car_rgba = load_rgba(cutout_path)
            if car_rgba.shape[:2] != orig_rgb.shape[:2]:
                car_rgba = cv2.resize(car_rgba, (orig_rgb.shape[1], orig_rgb.shape[0]), interpolation=cv2.INTER_AREA)
        else:
            car_rgba = self.remove_background_birefnet(orig_rgb)

        # 1. Segment CAD-smooth 2-zone glass masks
        front_m, rear_m, parts = self.segment_glass_masks(orig_rgb, car_rgba[:, :, 3])

        # 2. Prepare cover-fitted studio background canvas
        bg_img = ImageOps.exif_transpose(Image.open(bg_path)).convert("RGB")
        bg_np = np.array(bg_img, dtype=np.uint8)
        bh, bw = bg_np.shape[:2]
        bg_scale = max(out_w / bw, out_h / bh)
        nbw, nbh = int(round(bw * bg_scale)), int(round(bh * bg_scale))
        bg_res = cv2.resize(bg_np, (nbw, nbh), interpolation=cv2.INTER_CUBIC)
        bx0 = (nbw - out_w) // 2
        by0 = (nbh - out_h) // 2
        bg_canvas = bg_res[by0:by0 + out_h, bx0:bx0 + out_w].copy()

        # 3. Compute exact vehicle placement on studio canvas
        # Crop tight to vehicle alpha bounding box first for consistent studio sizing
        ys, xs = np.where(car_rgba[:, :, 3] >= 32)
        pad = 24
        cy0, cy1 = max(0, int(ys.min()) - pad), min(car_rgba.shape[0], int(ys.max()) + pad)
        cx0, cx1 = max(0, int(xs.min()) - pad), min(car_rgba.shape[1], int(xs.max()) + pad)
        car_tight = car_rgba[cy0:cy1, cx0:cx1]
        fm_tight = front_m[cy0:cy1, cx0:cx1]
        rm_tight = rear_m[cy0:cy1, cx0:cx1]

        max_tw = int(out_w * 0.86 * car_scale)
        max_th = int(out_h * 0.72 * car_scale)
        fit_s = min(max_tw / car_tight.shape[1], max_th / car_tight.shape[0])
        tw = max(64, int(round(car_tight.shape[1] * fit_s)))
        th = max(64, int(round(car_tight.shape[0] * fit_s)))

        car_scaled = cv2.resize(car_tight, (tw, th), interpolation=cv2.INTER_AREA)
        fm_scaled = cv2.resize(fm_tight, (tw, th), interpolation=cv2.INTER_LINEAR)
        rm_scaled = cv2.resize(rm_tight, (tw, th), interpolation=cv2.INTER_LINEAR)

        clip_bottom_y = int(out_h * 0.88) if has_bottom_banner else out_h
        floor_offset_y = 0.04 if has_bottom_banner else 0.08
        paste_left = int(round((out_w - tw) / 2))
        paste_top = int(round((out_h - th) / 2 + floor_offset_y * out_h))

        # Clamp crop region inside background canvas for pixel-aligned glass compositing
        bg_slice = np.zeros((th, tw, 3), dtype=np.uint8)
        sx0, sy0 = max(0, paste_left), max(0, paste_top)
        sx1, sy1 = min(out_w, paste_left + tw), min(out_h, paste_top + th)
        dx0, dy0 = sx0 - paste_left, sy0 - paste_top
        dx1, dy1 = dx0 + (sx1 - sx0), dy0 + (sy1 - sy0)
        bg_slice[dy0:dy1, dx0:dx1] = bg_canvas[sy0:sy1, sx0:sx1]

        # 4. Run PyMatting Closed-Form Glass Compositor on the scaled car
        car_glass_rgba = self.composite_glass_pymatting(
            car_scaled,
            fm_scaled,
            rm_scaled,
            bg_slice,
            front_tint=front_tint,
            rear_tint=rear_tint,
        )

        # 5. Build 3-layer perspective ground shadow
        shadow_rgba = self.build_perspective_ground_shadow(
            car_glass_rgba[:, :, 3],
            out_w,
            out_h,
            paste_left,
            paste_top,
            clip_bottom_y,
            opacity=shadow_opacity,
            softness=shadow_softness,
        )

        # 6. Composite: Studio Background -> 3-Layer Perspective Ground Shadow -> Car with PyMatting Glass
        comp = bg_canvas.astype(np.float32)
        sh_a = (shadow_rgba[:, :, 3:4].astype(np.float32)) / 255.0
        comp = comp * (1.0 - sh_a) + shadow_rgba[:, :, :3].astype(np.float32) * sh_a

        car_vis = car_glass_rgba[dy0:dy1, dx0:dx1]
        ca = car_vis[:, :, 3:4].astype(np.float32) / 255.0
        comp[sy0:sy1, sx0:sx1] = comp[sy0:sy1, sx0:sx1] * (1.0 - ca) + car_vis[:, :, :3].astype(np.float32) * ca

        final_rgb = np.clip(np.round(comp), 0, 255).astype(np.uint8)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)

        return {
            "final_rgb": final_rgb,
            "elapsed_ms": elapsed_ms,
            "detected_parts": parts,
            "front_pct": round(float(np.mean(front_m > 0.25)) * 100.0, 2),
            "rear_pct": round(float(np.mean(rear_m > 0.25)) * 100.0, 2),
        }


def run_reference_benchmark():
    models_dir = r"d:\BGremover\.models-cache"
    in_dir = r"d:\BGremover\reference\input"
    cut_dir = r"C:\Users\Administrator\.gemini\antigravity\brain\5a457b7c-c712-4818-9fa7-3e6aee86e608\scratch\ref_qa"
    out_dir = r"C:\Users\Administrator\.gemini\antigravity\brain\5a457b7c-c712-4818-9fa7-3e6aee86e608\scratch\python_cv_qa"
    os.makedirs(out_dir, exist_ok=True)

    bg_vimont = r"d:\BGremover\public\backgrounds\kia-lallier-vimont.webp"
    bg_concrete = r"d:\BGremover\public\backgrounds\concrete-gallery.webp"

    engine = PythonCarStudioEngine(models_dir)
    files = sorted(glob.glob(os.path.join(in_dir, "*")))
    print(f"Found {len(files)} reference car photos. Running Python OpenCV + PyMatting engine...")

    for idx, fpath in enumerate(files, start=1):
        cut_cached = os.path.join(cut_dir, f"cut_{idx:02d}.png")
        cut_arg = cut_cached if os.path.exists(cut_cached) else None

        # Render on Kia Lallier Vimont (matches /reference/target!)
        res_v = engine.generate_studio_image(
            orig_path=fpath,
            bg_path=bg_vimont,
            cutout_path=cut_arg,
            out_w=1600,
            out_h=1200,
            car_scale=0.86,
            has_bottom_banner=True,
            front_tint=0.24,
            rear_tint=0.54,
        )
        Image.fromarray(res_v["final_rgb"]).save(
            os.path.join(out_dir, f"py_vimont_{idx:02d}.jpg"), quality=93
        )

        # Also render #03 (side profile) and #01 (front 3/4) on Concrete Gallery + zoomed window crop!
        if idx in (1, 3, 5):
            res_c = engine.generate_studio_image(
                orig_path=fpath,
                bg_path=bg_concrete,
                cutout_path=cut_arg,
                out_w=1600,
                out_h=1000,
                car_scale=0.86,
                has_bottom_banner=False,
                front_tint=0.24,
                rear_tint=0.54,
            )
            Image.fromarray(res_c["final_rgb"]).save(
                os.path.join(out_dir, f"py_concrete_{idx:02d}.jpg"), quality=93
            )
            if idx == 3:
                zoom = res_c["final_rgb"][240:640, 320:1240]
                Image.fromarray(zoom).save(os.path.join(out_dir, "py_concrete_03_zoom.jpg"), quality=95)

        print(
            f"[{idx:02d}/{len(files)}] {os.path.basename(fpath)} -> {res_v['elapsed_ms']}ms | "
            f"front={res_v['front_pct']}% rear={res_v['rear_pct']}% | parts={len(res_v['detected_parts'])}"
        )


if __name__ == "__main__":
    run_reference_benchmark()
