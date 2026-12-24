"""
braille_vision.py
Real-World OpenCV Braille Dot Detection & 2x3 Cell Grid Reconstruction

Designed specifically for real camera photos of:
  - White-on-white embossed Braille pages (under side/raking light or phone torch)
  - Printed dark-on-light Braille sheets
  - Uneven room lighting, shadows, and camera tilt (up to ±20 degrees)

Pipeline:
  1. Resize high-res camera photo (max side 1400px) preserving aspect ratio
  2. Grayscale + CLAHE local contrast normalization + Gaussian denoise
  3. Multi-strategy binary extraction:
       - Adaptive Gaussian Threshold (dark-on-light / embossed shadows)
       - Adaptive Gaussian Threshold (light-on-dark / embossed highlights)
       - Morphological Black-Hat (isolates dark dot pits/shadows on uneven paper)
  4. Connected-component contour filtering (area, aspect ratio, circularity, MAD outlier removal)
  5. Auto-select highest-scoring dot field + nearest-neighbor skew estimation & deskewing
  6. Scale-invariant 2x3 Braille cell grid reconstruction
"""

import math
from typing import Any, Dict, List, Tuple
import cv2
import numpy as np

from braille_tables import MASK_SPACE, mask_to_dots, mask_to_unicode


def _median(vals: List[float]) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    m = len(s) // 2
    return (s[m - 1] + s[m]) / 2.0 if len(s) % 2 == 0 else float(s[m])


def _extract_blobs_from_binary(binary: np.ndarray, width: int, height: int) -> List[Dict[str, Any]]:
    min_dim = min(width, height)
    min_area = max(6.0, (min_dim * 0.004) ** 2)
    max_area = max(900.0, (min_dim * 0.08) ** 2)

    num_labels, _, stats, centroids = cv2.connectedComponentsWithStats(binary, connectivity=8)
    candidates: List[Dict[str, Any]] = []

    for label in range(1, num_labels):
        area = float(stats[label, cv2.CC_STAT_AREA])
        if area < min_area or area > max_area:
            continue

        bw = float(stats[label, cv2.CC_STAT_WIDTH])
        bh = float(stats[label, cv2.CC_STAT_HEIGHT])
        if bw <= 0 or bh <= 0:
            continue

        aspect = bw / bh
        fill_ratio = area / (bw * bh)
        if 0.45 <= aspect <= 2.2 and fill_ratio >= 0.38:
            cx, cy = float(centroids[label, 0]), float(centroids[label, 1])
            circularity = min(aspect, 1.0 / aspect) * fill_ratio
            candidates.append(
                {
                    "x": cx,
                    "y": cy,
                    "area": area,
                    "width": bw,
                    "height": bh,
                    "radius": math.sqrt(area / math.pi),
                    "circularity": circularity,
                }
            )

    if len(candidates) >= 4:
        med_area = _median([c["area"] for c in candidates])
        candidates = [c for c in candidates if med_area * 0.32 <= c["area"] <= med_area * 2.8]

    return candidates


def _deskew_dots(dots: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], float]:
    if len(dots) < 6:
        return dots, 0.0

    angles: List[float] = []
    for i, d_i in enumerate(dots):
        best_d2 = float("inf")
        best_dx = 0.0
        best_dy = 0.0
        for j, d_j in enumerate(dots):
            if i == j:
                continue
            dx = d_j["x"] - d_i["x"]
            dy = d_j["y"] - d_i["y"]
            d2 = dx * dx + dy * dy
            if 4.0 < d2 < best_d2:
                best_d2 = d2
                best_dx = dx
                best_dy = dy
        if best_d2 < float("inf"):
            ang = math.degrees(math.atan2(best_dy, best_dx))
            while ang > 45.0:
                ang -= 90.0
            while ang < -45.0:
                ang += 90.0
            if abs(ang) <= 20.0:
                angles.append(ang)

    if len(angles) < 4:
        return dots, 0.0

    med_angle = _median(angles)
    if abs(med_angle) < 0.6:
        return dots, 0.0

    cx = sum(d["x"] for d in dots) / len(dots)
    cy = sum(d["y"] for d in dots) / len(dots)
    rad = math.radians(-med_angle)
    cos_a = math.cos(rad)
    sin_a = math.sin(rad)

    rotated: List[Dict[str, Any]] = []
    for d in dots:
        dx = d["x"] - cx
        dy = d["y"] - cy
        nd = dict(d)
        nd["rawX"] = d["x"]
        nd["rawY"] = d["y"]
        nd["x"] = cx + dx * cos_a - dy * sin_a
        nd["y"] = cy + dx * sin_a + dy * cos_a
        rotated.append(nd)

    return rotated, round(med_angle, 2)


def detect_braille_dots_cv(image_bytes: bytes) -> Dict[str, Any]:
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError("Could not decode image bytes.")

    orig_h, orig_w = bgr.shape[:2]
    max_side = max(orig_w, orig_h)
    if max_side > 1400:
        scale = 1400.0 / max_side
        bgr = cv2.resize(bgr, (int(orig_w * scale), int(orig_h * scale)), interpolation=cv2.INTER_AREA)

    height, width = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)

    # Local contrast normalization (CLAHE) handles uneven phone/room lighting
    clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
    norm = clahe.apply(gray)
    blurred = cv2.GaussianBlur(norm, (5, 5), 0)

    block_size = max(15, int(min(width, height) * 0.065) | 1)

    # Strategy 1: Adaptive Gaussian dark-on-light (printed dots & embossed shadows)
    bin_dark = cv2.adaptiveThreshold(
        blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, block_size, 11
    )
    blobs_dark = _extract_blobs_from_binary(bin_dark, width, height)

    # Strategy 2: Adaptive Gaussian light-on-dark (bright embossed highlights)
    bin_light = cv2.adaptiveThreshold(
        blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, block_size, -11
    )
    blobs_light = _extract_blobs_from_binary(bin_light, width, height)

    # Strategy 3: Morphological Black-Hat (isolates small raised-dot shadows on textured paper)
    k_size = max(11, int(min(width, height) * 0.035) | 1)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_size, k_size))
    blackhat = cv2.morphologyEx(blurred, cv2.MORPH_BLACKHAT, kernel)
    _, bin_bh = cv2.threshold(blackhat, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    blobs_bh = _extract_blobs_from_binary(bin_bh, width, height)

    def _score(blobs: List[Dict[str, Any]]) -> float:
        if not blobs:
            return 0.0
        avg_c = sum(b["circularity"] for b in blobs) / len(blobs)
        return len(blobs) * avg_c

    candidates = [
        ("dark-on-light", blobs_dark, _score(blobs_dark)),
        ("light-on-dark", blobs_light, _score(blobs_light) * 0.90),
        ("embossed-blackhat", blobs_bh, _score(blobs_bh) * 0.95),
    ]
    chosen_polarity, chosen_blobs, _ = max(candidates, key=lambda x: x[2])

    dots, skew_deg = _deskew_dots(chosen_blobs)
    return {
        "width": width,
        "height": height,
        "polarity": chosen_polarity,
        "skewAngleDeg": skew_deg,
        "dotCount": len(dots),
        "dots": dots,
    }


def _estimate_dot_pitch(dots: List[Dict[str, Any]]) -> Dict[str, float]:
    if len(dots) < 2:
        r = dots[0]["radius"] if dots else 5.0
        p = max(8.0, r * 3.5)
        return {"pitch": p, "pitchX": p, "pitchY": p}

    nn_all: List[float] = []
    nn_horiz: List[float] = []
    nn_vert: List[float] = []

    for i, di in enumerate(dots):
        best_d = float("inf")
        best_dx = 0.0
        best_dy = 0.0
        for j, dj in enumerate(dots):
            if i == j:
                continue
            dx = abs(dj["x"] - di["x"])
            dy = abs(dj["y"] - di["y"])
            dist = math.hypot(dx, dy)
            if 2.0 < dist < best_d:
                best_d = dist
                best_dx = dx
                best_dy = dy
        if best_d < float("inf"):
            nn_all.append(best_d)
            if best_dy < best_d * 0.30:
                nn_horiz.append(best_dx)
            if best_dx < best_d * 0.30:
                nn_vert.append(best_dy)

    sorted_all = sorted(nn_all)
    q20 = sorted_all[int(len(sorted_all) * 0.20)]
    base_cluster = [v for v in sorted_all if v <= q20 * 1.22]
    pitch = max(6.0, _median(base_cluster if len(base_cluster) >= 2 else sorted_all))

    intra_h = [v for v in nn_horiz if pitch * 0.78 <= v <= pitch * 1.20]
    intra_v = [v for v in nn_vert if pitch * 0.78 <= v <= pitch * 1.20]

    pitch_x = _median(intra_h) if len(intra_h) >= 2 else pitch
    pitch_y = _median(intra_v) if len(intra_v) >= 2 else pitch

    return {
        "pitch": pitch,
        "pitchX": max(pitch * 0.85, min(pitch * 1.15, pitch_x)),
        "pitchY": max(pitch * 0.85, min(pitch * 1.15, pitch_y)),
    }


def _segment_into_lines(dots: List[Dict[str, Any]], pitch_y: float) -> List[List[Dict[str, Any]]]:
    if not dots:
        return []
    sorted_dots = sorted(dots, key=lambda d: d["y"])
    lines: List[List[Dict[str, Any]]] = []
    cur_line = [sorted_dots[0]]
    line_top = sorted_dots[0]["y"]

    for idx in range(1, len(sorted_dots)):
        d = sorted_dots[idx]
        gap = d["y"] - sorted_dots[idx - 1]["y"]
        span = d["y"] - line_top
        if gap > pitch_y * 1.45 or span > pitch_y * 2.65:
            lines.append(cur_line)
            cur_line = [d]
            line_top = d["y"]
        else:
            cur_line.append(d)
    if cur_line:
        lines.append(cur_line)
    return lines


def _calibrate_line_rows(line_dots: List[Dict[str, Any]], pitch_y: float) -> List[float]:
    ys = sorted(d["y"] for d in line_dots)
    clusters: List[float] = []
    cur = [ys[0]]
    for y in ys[1:]:
        if y - cur[-1] <= pitch_y * 0.45:
            cur.append(y)
        else:
            clusters.append(_median(cur))
            cur = [y]
    clusters.append(_median(cur))

    if len(clusters) == 3:
        return clusters
    if len(clusters) == 2:
        if clusters[1] - clusters[0] > pitch_y * 1.55:
            return [clusters[0], (clusters[0] + clusters[1]) / 2.0, clusters[1]]
        return [clusters[0], clusters[1], clusters[1] + pitch_y]
    return [clusters[0], clusters[0] + pitch_y, clusters[0] + 2.0 * pitch_y]


def _reconstruct_line_cells(
    line_dots: List[Dict[str, Any]], pitch_x: float, pitch_y: float
) -> Tuple[List[float], List[Dict[str, Any]]]:
    row_ys = _calibrate_line_rows(line_dots, pitch_y)
    sorted_x = sorted(line_dots, key=lambda d: d["x"])

    cols: List[Dict[str, Any]] = []
    cur_col = [sorted_x[0]]
    for d in sorted_x[1:]:
        mean_x = sum(item["x"] for item in cur_col) / len(cur_col)
        if d["x"] - mean_x <= pitch_x * 0.45:
            cur_col.append(d)
        else:
            cols.append({"x": sum(item["x"] for item in cur_col) / len(cur_col), "dots": cur_col})
            cur_col = [d]
    cols.append({"x": sum(item["x"] for item in cur_col) / len(cur_col), "dots": cur_col})

    expected_cell_pitch = pitch_x * 2.4
    intra_max = pitch_x * 1.24

    cells: List[Dict[str, Any]] = []
    i = 0
    prev_cell_right_x = None
    cell_pitch_est = expected_cell_pitch

    while i < len(cols):
        col_a = cols[i]
        col_b = cols[i + 1] if i + 1 < len(cols) else None
        gap_ab = (col_b["x"] - col_a["x"]) if col_b else float("inf")

        left_col = None
        right_col = None
        step_cols = 1

        if col_b and gap_ab <= intra_max:
            left_col = col_a
            right_col = col_b
            step_cols = 2
        else:
            is_right_only = False
            last_non_space = next((c for c in reversed(cells) if not c["isSpace"]), None)
            if last_non_space is not None:
                delta = col_a["x"] - last_non_space["leftX"]
                nearest_cells = max(1, round((delta - pitch_x * 0.5) / cell_pitch_est))
                exp_left = last_non_space["leftX"] + nearest_cells * cell_pitch_est
                exp_right = exp_left + pitch_x
                if abs(col_a["x"] - exp_right) < abs(col_a["x"] - exp_left):
                    is_right_only = True
            elif col_b and intra_max < gap_ab < pitch_x * 1.85:
                col_c = cols[i + 2] if i + 2 < len(cols) else None
                if col_c and (col_c["x"] - col_b["x"]) <= intra_max:
                    is_right_only = True

            if is_right_only:
                right_col = col_a
            else:
                left_col = col_a
            step_cols = 1

        left_x = left_col["x"] if left_col else right_col["x"] - pitch_x
        right_x = right_col["x"] if right_col else left_col["x"] + pitch_x

        if prev_cell_right_x is not None:
            gap_from_prev = left_x - prev_cell_right_x
            if gap_from_prev > pitch_x * 2.55:
                num_spaces = max(1, round((gap_from_prev - pitch_x * 1.4) / cell_pitch_est))
                for _ in range(min(num_spaces, 2)):
                    cells.append(
                        {
                            "mask": MASK_SPACE,
                            "unicode": mask_to_unicode(MASK_SPACE),
                            "dotNumbers": [],
                            "isSpace": True,
                            "bbox": None,
                            "confidence": 1.0,
                        }
                    )

        mask = 0
        residual_sum = 0.0
        dot_count = 0

        for col_obj, is_right in ((left_col, False), (right_col, True)):
            if not col_obj:
                continue
            for d in col_obj["dots"]:
                best_row = min(range(3), key=lambda r: abs(d["y"] - row_ys[r]))
                best_dist = abs(d["y"] - row_ys[best_row])
                dot_num = best_row + 4 if is_right else best_row + 1
                mask |= 1 << (dot_num - 1)
                residual_sum += best_dist / pitch_y
                dot_count += 1

        prev_cell_right_x = right_x
        prev_non_space = next((c for c in reversed(cells) if not c["isSpace"]), None)
        if prev_non_space and not cells[-1]["isSpace"]:
            obs_step = left_x - prev_non_space["leftX"]
            if pitch_x * 2.0 <= obs_step <= pitch_x * 2.9:
                cell_pitch_est = cell_pitch_est * 0.65 + obs_step * 0.35

        avg_res = residual_sum / dot_count if dot_count else 0.0
        conf = max(0.5, min(1.0, 1.0 - avg_res * 0.8))

        cells.append(
            {
                "mask": mask,
                "unicode": mask_to_unicode(mask),
                "dotNumbers": mask_to_dots(mask),
                "isSpace": False,
                "leftX": left_x,
                "rightX": right_x,
                "bbox": {
                    "x": left_x - pitch_x * 0.45,
                    "y": row_ys[0] - pitch_y * 0.45,
                    "width": pitch_x * 1.9,
                    "height": pitch_y * 2.9,
                },
                "confidence": round(conf, 3),
            }
        )
        i += step_cols

    return row_ys, cells


def reconstruct_braille_grid(dots: List[Dict[str, Any]]) -> Dict[str, Any]:
    if not dots:
        return {
            "lines": [],
            "cells": [],
            "nonSpaceCellCount": 0,
            "masks": [],
            "brailleUnicode": "",
            "gridQuality": 0.0,
            "pitch": {"pitch": 0, "pitchX": 0, "pitchY": 0},
        }

    pitch = _estimate_dot_pitch(dots)
    raw_lines = _segment_into_lines(dots, pitch["pitchY"])

    lines = []
    all_cells = []
    masks: List[int] = []
    unicode_lines: List[str] = []

    for l_idx, line_dots in enumerate(raw_lines):
        row_ys, cells = _reconstruct_line_cells(line_dots, pitch["pitchX"], pitch["pitchY"])
        lines.append({"lineIndex": l_idx, "rowYs": row_ys, "cells": cells})
        line_str = ""
        for c in cells:
            all_cells.append(c)
            masks.append(c["mask"])
            line_str += " " if c["isSpace"] else c["unicode"]
        unicode_lines.append(line_str.strip())
        if l_idx < len(raw_lines) - 1:
            masks.append(MASK_SPACE)

    non_space = [c for c in all_cells if not c["isSpace"]]
    avg_conf = sum(c["confidence"] for c in non_space) / len(non_space) if non_space else 0.0

    return {
        "lines": lines,
        "cells": all_cells,
        "nonSpaceCellCount": len(non_space),
        "masks": masks,
        "brailleUnicode": "\n".join(unicode_lines),
        "gridQuality": round(avg_conf, 3),
        "pitch": pitch,
    }
