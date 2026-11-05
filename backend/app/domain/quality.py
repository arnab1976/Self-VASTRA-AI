"""Image quality and colour analysis. Deterministic code: the LLM never measures what code can."""
from __future__ import annotations

import numpy as np
from PIL import Image

from .categories import COLOURS

BLUR_FAIL = 4
BLUR_WARN = 40


def _rgb2lab(rgb: np.ndarray) -> np.ndarray:
    c = rgb / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    x = (c[..., 0] * 0.4124 + c[..., 1] * 0.3576 + c[..., 2] * 0.1805) / 0.95047
    y = c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722
    z = (c[..., 0] * 0.0193 + c[..., 1] * 0.1192 + c[..., 2] * 0.9505) / 1.08883

    def f(t):
        return np.where(t > 0.008856, np.cbrt(t), 7.787 * t + 16 / 116)

    return np.stack([116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))], axis=-1)


_PALETTE_LAB = _rgb2lab(np.array([c[1] for c in COLOURS], dtype=float))
_PALETTE_NAMES = [c[0] for c in COLOURS]


def name_colour(rgb) -> str:
    lab = _rgb2lab(np.array(rgb, dtype=float)[None, :])[0]
    d = ((_PALETTE_LAB - lab) ** 2).sum(axis=1)
    return _PALETTE_NAMES[int(d.argmin())]


def _kmeans(pts: np.ndarray, k: int = 3, iters: int = 10) -> tuple[np.ndarray, np.ndarray]:
    idx = [0, len(pts) // 2, len(pts) - 1]
    cents = pts[idx].astype(float)
    assign = np.zeros(len(pts), dtype=int)
    for _ in range(iters):
        d = ((pts[:, None, :] - cents[None, :, :]) ** 2).sum(axis=2)
        assign = d.argmin(axis=1)
        for j in range(k):
            m = assign == j
            if m.any():
                cents[j] = pts[m].mean(axis=0)
    return cents, assign


def analyse(img: Image.Image) -> dict:
    """Pixel metrics on a <=512px copy: sharpness, brightness, background, coverage, dominant colours."""
    im = img.convert("RGB")
    im.thumbnail((512, 512), Image.BILINEAR)
    a = np.asarray(im, dtype=float)
    h, w, _ = a.shape
    gray = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    lap = 4 * gray[1:-1, 1:-1] - gray[:-2, 1:-1] - gray[2:, 1:-1] - gray[1:-1, :-2] - gray[1:-1, 2:]
    blur = float(lap.var()) if lap.size else 0.0

    band = max(2, round(min(w, h) * 0.04))
    mask = np.zeros((h, w), dtype=bool)
    mask[:band, :] = mask[-band:, :] = True
    mask[:, :band] = mask[:, -band:] = True
    border = a[mask]
    bmean_rgb = border.mean(axis=0)
    bgray = gray[mask]
    plain_bg = bool(bgray.mean() > 200 and bgray.std() < 22)

    dist = np.abs(a - bmean_rgb).sum(axis=2)
    product = dist > 60
    coverage = float(product.mean())

    colours: list[dict] = []
    pts = a[product]
    if len(pts) > 30:
        if len(pts) > 6000:
            pts = pts[:: int(np.ceil(len(pts) / 6000))]
        cents, assign = _kmeans(pts)
        merged: dict[str, dict] = {}
        for j, c in enumerate(cents):
            share = float((assign == j).mean())
            name = name_colour(c)
            if name in merged:
                merged[name]["share"] += share
            else:
                merged[name] = {"name": name, "rgb": [int(round(v)) for v in c], "share": share}
        colours = sorted(merged.values(), key=lambda x: -x["share"])

    return {"blur": round(blur), "brightness": round(float(gray.mean())), "plain_bg": plain_bg,
            "bg_std": round(float(bgray.std())), "coverage": round(coverage, 3), "colours": colours}


def assess(asset: dict, metrics: dict, channel: dict) -> dict:
    """Apply the configured channel policy. Labels and close-ups are exempt from framing rules."""
    reasons: list[str] = []
    status = "pass"

    def bump(s: str):
        nonlocal status
        if s == "fail" or (s == "warn" and status == "pass"):
            status = s

    w, h, role = asset["width"], asset["height"], asset["role"]
    long_edge, aspect = max(w, h), w / h
    framing_exempt = role in ("label", "detail")
    if long_edge < channel["min_edge"] * 0.6:
        reasons.append(f"Long edge {long_edge}px is far below {channel['min_edge']}px"); bump("fail")
    elif long_edge < channel["min_edge"]:
        reasons.append(f"Long edge {long_edge}px is below the {channel['min_edge']}px channel minimum"); bump("warn")
    if metrics["blur"] < BLUR_FAIL:
        reasons.append(f"Very blurry (sharpness {metrics['blur']})"); bump("fail")
    elif metrics["blur"] < BLUR_WARN:
        reasons.append(f"Soft focus (sharpness {metrics['blur']}, target >= {BLUR_WARN})"); bump("warn")
    if role != "label" and channel["aspect"] and abs(aspect - channel["aspect"]) > 0.03:
        reasons.append(f"Aspect {aspect:.2f} differs from required 3:4 (0.75)"); bump("warn")
    if not framing_exempt and channel["plain_bg"] and not metrics["plain_bg"]:
        reasons.append("Background is not plain and light"); bump("warn")
    if not framing_exempt and metrics["coverage"] < channel["min_cover"]:
        reasons.append(f"Product covers {metrics['coverage'] * 100:.0f}% of frame (min {channel['min_cover'] * 100:.0f}%)"); bump("warn")
    if metrics["brightness"] < 60:
        reasons.append("Image is underexposed"); bump("warn")
    return {**metrics, "status": status, "reasons": reasons, "long_edge": long_edge, "aspect": round(aspect, 3)}
