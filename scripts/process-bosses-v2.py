#!/usr/bin/env python3
"""Chroma-key, defringe, normalize, quantize (PNG-8 <=45KB), and preview the 4 v2 Biome Bosses."""

from __future__ import annotations

import argparse
import io
import shutil
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PRIMARY_REPO_RAW = Path(r"D:\Desktop\FirstWechatGame\assets-raw\characters")
RAW_DIRS = (
    ROOT / "assets-raw" / "characters",
    PRIMARY_REPO_RAW,
)
OUT_DIR = ROOT / "public" / "assets" / "sprites"
PREVIEW_PATH = ROOT / "docs" / "previews" / "bosses-v2-sheet.png"

CELL_SIZE = 192
MAX_SHEET_BYTES = 45 * 1024
QUANTIZE_COLORS = 160


@dataclass(frozen=True)
class FrameSpec:
    suffix: str
    label: str
    scale_bias: float = 1.0
    dy_bias: int = 0


@dataclass(frozen=True)
class BossSpec:
    boss_id: str
    zh_name: str
    biome: str
    has_purple: bool = False
    frames: tuple[FrameSpec, ...] = (
        FrameSpec("raw", "hover_a", 1.00, 0),
        FrameSpec("hover-b-raw", "hover_b", 1.00, -2),
        FrameSpec("cast-raw", "cast", 1.04, -2),
        FrameSpec("weak-raw", "weak", 0.94, 8),
    )


BOSSES: tuple[BossSpec, ...] = (
    BossSpec("haihuang", "归墟海皇", "sea", has_purple=False),
    BossSpec("zhenmu", "青铜镇墓尊", "crypt", has_purple=False),
    BossSpec("rongyan", "焚天熔岩龙", "volcano", has_purple=False),
    BossSpec("jielei", "太虚劫雷尊", "heaven", has_purple=True),
)


def find_raw_file(stem: str) -> Path | None:
    for directory in RAW_DIRS:
        if not directory.exists():
            continue
        for ext in (".png", ".jpg", ".jpeg", ".webp"):
            candidate = directory / f"{stem}{ext}"
            if candidate.is_file():
                return candidate
    return None


def sample_corner_bg(pixels, w: int, h: int) -> tuple[int, int, int]:
    rs: list[int] = []
    gs: list[int] = []
    bs: list[int] = []
    patch = max(4, min(12, w // 16, h // 16))
    for cy in (0, h - patch):
        for cx in (0, w - patch):
            for y in range(cy, cy + patch):
                for x in range(cx, cx + patch):
                    r, g, b, _ = pixels[x, y]
                    rs.append(r)
                    gs.append(g)
                    bs.append(b)
    return int(median(rs)), int(median(gs)), int(median(bs))


def detect_key_mode(bg: tuple[int, int, int]) -> str:
    r, g, b = bg
    green_score = g - max(r, b)
    magenta_score = min(r, b) - g
    if magenta_score >= green_score and magenta_score > 25:
        return "magenta"
    if green_score > 25:
        return "green"
    raise ValueError(
        f"Corner background {bg} is neither chroma green nor chroma magenta; "
        "ensure raw art uses solid #FF00FF or #00FF00 background."
    )


def is_bg_pixel(
    r: int,
    g: int,
    b: int,
    bg: tuple[int, int, int],
    key_mode: str,
    strict: bool = False,
    has_purple: bool = True,
) -> bool:
    dr = r - bg[0]
    dg = g - bg[1]
    db = b - bg[2]
    dist_sq = dr * dr + dg * dg + db * db
    if key_mode == "green":
        green_dom = g - max(r, b)
        if strict:
            return dist_sq < 54 * 54 or (green_dom > 52 and g > 145 and b < 130)
        return dist_sq < 72 * 72 or (green_dom > 32 and g > 115 and b < 145)

    mag_dom = min(r, b) - g
    if strict:
        if not has_purple:
            return dist_sq < 58 * 58 or (mag_dom > 36 and r > 125 and b > 140 and g < 145)
        return dist_sq < 54 * 54 or (mag_dom > 95 and r > 175 and b > 175 and g < 85)
    return dist_sq < 74 * 74 or (mag_dom > 64 and r > 140 and b > 140 and g < 115)


def key_and_defringe(img: Image.Image, has_purple: bool = True) -> tuple[Image.Image, str]:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    bg = sample_corner_bg(px, w, h)
    key_mode = detect_key_mode(bg)

    bg_mask = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        if 0 <= x < w and 0 <= y < h and not bg_mask[y][x]:
            r, g, b, _ = px[x, y]
            if is_bg_pixel(r, g, b, bg, key_mode, strict=False, has_purple=has_purple):
                bg_mask[y][x] = True
                q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        cx, cy = q.popleft()
        try_push(cx + 1, cy)
        try_push(cx - 1, cy)
        try_push(cx, cy + 1)
        try_push(cx, cy - 1)

    for y in range(h):
        for x in range(w):
            if bg_mask[y][x]:
                px[x, y] = (0, 0, 0, 0)
            else:
                r, g, b, _ = px[x, y]
                if is_bg_pixel(r, g, b, bg, key_mode, strict=True, has_purple=has_purple):
                    px[x, y] = (0, 0, 0, 0)

    # 2-pass edge defringe & chroma spill suppression toward dark ink (#0c0c10)
    for _ in range(2):
        to_fade: list[tuple[int, int]] = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_bg = (
                    px[x + 1, y][3] == 0
                    or px[x - 1, y][3] == 0
                    or px[x, y + 1][3] == 0
                    or px[x, y - 1][3] == 0
                )
                if not touches_bg:
                    continue
                spill = (g - max(r, b)) if key_mode == "green" else (min(r, b) - g)
                if spill > 10:
                    to_fade.append((x, y))

        for x, y in to_fade:
            r, g, b, a = px[x, y]
            if key_mode == "green":
                spill = g - max(r, b)
                new_g = min(g, max(r, b))
                new_a = 0 if spill > 28 else max(0, min(a, int(255 * (1 - spill / 32))))
                px[x, y] = (int(r * 0.48), int(new_g * 0.48), int(b * 0.48), new_a)
            else:
                spill = min(r, b) - g
                cap = max(g, int((r + b) * 0.35))
                new_a = 0 if spill > 36 else max(0, min(a, int(255 * (1 - spill / 40))))
                px[x, y] = (int(min(r, cap) * 0.52), int(g * 0.52), int(min(b, cap) * 0.52), new_a)

    # Final clamp on semi-transparent fringe pixels
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if 0 < a < 255:
                if key_mode == "green" and g > max(r, b):
                    px[x, y] = (r, max(r, b), b, a)
                elif key_mode == "magenta" and min(r, b) > g + 16:
                    cap = max(g + 16, int((r + b) * 0.42))
                    px[x, y] = (min(r, cap), g, min(b, cap), a)

    return rgba, key_mode


def normalize_cell(
    rgba: Image.Image,
    target_size: int = CELL_SIZE,
    scale_bias: float = 1.0,
    dy_bias: int = 0,
) -> Image.Image:
    alpha = rgba.getchannel("A")
    bbox = alpha.point(lambda p: 255 if p > 18 else 0).getbbox()
    if not bbox:
        raise ValueError("Frame became completely transparent after chroma keying")
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    pad = max(10, round(target_size * 0.06))
    max_dim = (target_size - pad * 2) * scale_bias
    hard_cap = target_size - 6
    scale = min(max_dim / cw, max_dim / ch, hard_cap / cw, hard_cap / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    # Anchor bottom-biased center so hover/cast/weak share a grounded baseline
    baseline_y = target_size - pad - nh + dy_bias
    centered_y = (target_size - nh) // 2 + dy_bias
    oy = round(centered_y * 0.5 + baseline_y * 0.5)
    oy = max(3, min(target_size - nh - 3, oy))
    out.paste(resized, (ox, oy), resized)
    return out


def load_boss_raw_frames(spec: BossSpec) -> list[tuple[FrameSpec, Image.Image]]:
    separate_paths = [find_raw_file(f"boss-{spec.boss_id}-{f.suffix}") for f in spec.frames]
    if all(p is not None for p in separate_paths):
        loaded: list[tuple[FrameSpec, Image.Image]] = []
        for frame_spec, path in zip(spec.frames, separate_paths):
            assert path is not None
            with Image.open(path) as im:
                loaded.append((frame_spec, im.convert("RGBA")))
        return loaded

    sheet_path = separate_paths[0]
    if sheet_path is None:
        missing = [f"boss-{spec.boss_id}-{f.suffix}.png" for f in spec.frames]
        raise FileNotFoundError(
            f"Missing raw frames for boss-{spec.boss_id} in {[str(d) for d in RAW_DIRS]}: {missing}"
        )

    with Image.open(sheet_path) as im:
        src = im.convert("RGBA")

    w, h = src.size
    if w >= h * 2.5:
        cw = w // 4
        boxes = [(i * cw + 2, 2, (i + 1) * cw - 2, h - 2) for i in range(4)]
    else:
        hw, hh = w // 2, h // 2
        boxes = [
            (2, 2, hw - 2, hh - 2),
            (hw + 2, 2, w - 2, hh - 2),
            (2, hh + 2, hw - 2, h - 2),
            (hw + 2, hh + 2, w - 2, h - 2),
        ]
    return [(frame_spec, src.crop(box)) for frame_spec, box in zip(spec.frames, boxes)]


def quantize_png8(rgba: Image.Image, colors: int = QUANTIZE_COLORS) -> bytes:
    quant = rgba.quantize(
        colors=colors,
        method=Image.Quantize.FASTOCTREE,
        dither=Image.Dither.NONE,
    )
    buf = io.BytesIO()
    quant.save(buf, format="PNG", optimize=True, compress_level=9)
    return buf.getvalue()


def process_boss(spec: BossSpec) -> tuple[Image.Image, list[str], int]:
    raw_frames = load_boss_raw_frames(spec)
    strip = Image.new("RGBA", (CELL_SIZE * len(spec.frames), CELL_SIZE), (0, 0, 0, 0))
    key_modes: list[str] = []

    for idx, (frame_spec, raw_img) in enumerate(raw_frames):
        keyed, key_mode = key_and_defringe(raw_img, has_purple=spec.has_purple)
        key_modes.append(key_mode)
        norm = normalize_cell(
            keyed,
            target_size=CELL_SIZE,
            scale_bias=frame_spec.scale_bias,
            dy_bias=frame_spec.dy_bias,
        )
        strip.paste(norm, (idx * CELL_SIZE, 0), norm)

    png_bytes = quantize_png8(strip, colors=QUANTIZE_COLORS)
    if len(png_bytes) > MAX_SHEET_BYTES:
        png_bytes = quantize_png8(strip, colors=128)
    if len(png_bytes) > MAX_SHEET_BYTES:
        raise ValueError(
            f"boss-{spec.boss_id}.png exceeds {MAX_SHEET_BYTES} bytes ({len(png_bytes)} bytes)"
        )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"boss-{spec.boss_id}.png"
    out_path.write_bytes(png_bytes)

    with Image.open(out_path) as check:
        check_rgba = check.convert("RGBA")
        alpha_min, alpha_max = check_rgba.getchannel("A").getextrema()
        if alpha_min != 0 or alpha_max == 0:
            raise ValueError(
                f"{out_path.name} failed alpha check: min={alpha_min}, max={alpha_max}"
            )
        return check_rgba, key_modes, len(png_bytes)


def build_contact_sheet(
    built: list[tuple[BossSpec, Image.Image, list[str], int]],
    copy_to: Path | None = None,
) -> None:
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    margin = 16
    row_gap = 14
    col_gap = 10
    header_h = 22
    label_h = 18

    cols = 5  # 4 frames + 1 alpha checkerboard check
    sheet_w = margin * 2 + cols * CELL_SIZE + (cols - 1) * col_gap
    sheet_h = margin * 2 + len(built) * (header_h + CELL_SIZE + label_h + row_gap)

    canvas = Image.new("RGBA", (sheet_w, sheet_h), (19, 19, 22, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    y = margin
    for spec, strip, key_modes, byte_len in built:
        modes_str = "/".join(sorted(set(key_modes)))
        header = (
            f"boss-{spec.boss_id}.png ({spec.biome}) | {strip.width}x{strip.height} | "
            f"{byte_len / 1024:.1f} KB | key={modes_str}"
        )
        draw.text((margin, y + 3), header, fill=(235, 226, 204, 255), font=font)
        y += header_h

        for idx, frame in enumerate(spec.frames):
            x = margin + idx * (CELL_SIZE + col_gap)
            draw.rectangle(
                [x, y, x + CELL_SIZE - 1, y + CELL_SIZE - 1],
                fill=(22, 23, 28, 255),
                outline=(50, 56, 72, 255),
                width=1,
            )
            cx = x + CELL_SIZE // 2
            cy = y + CELL_SIZE // 2
            draw.line([cx, y + 4, cx, y + CELL_SIZE - 5], fill=(38, 42, 54, 255), width=1)
            draw.line([x + 4, cy, x + CELL_SIZE - 5, cy], fill=(38, 42, 54, 255), width=1)
            tile = strip.crop((idx * CELL_SIZE, 0, (idx + 1) * CELL_SIZE, CELL_SIZE))
            canvas.paste(tile, (x, y), tile)
            draw.text((x + 4, y + CELL_SIZE + 2), f"[{idx}] {frame.label}", fill=(166, 178, 198, 255), font=font)

        # Checkerboard alpha sanity check on frame 0
        ax = margin + 4 * (CELL_SIZE + col_gap)
        for by in range(0, CELL_SIZE, 16):
            for bx in range(0, CELL_SIZE, 16):
                c = (56, 58, 66, 255) if ((bx // 16 + by // 16) % 2 == 0) else (34, 36, 42, 255)
                draw.rectangle([ax + bx, y + by, ax + bx + 15, y + by + 15], fill=c)
        tile0 = strip.crop((0, 0, CELL_SIZE, CELL_SIZE))
        canvas.paste(tile0, (ax, y), tile0)
        draw.text((ax + 4, y + CELL_SIZE + 2), "[alpha check]", fill=(140, 212, 182, 255), font=font)

        y += CELL_SIZE + label_h + row_gap

    canvas.convert("RGB").save(PREVIEW_PATH, format="PNG", optimize=True)
    print(f"Saved preview sheet: {PREVIEW_PATH} ({sheet_w}x{sheet_h})")
    if copy_to is not None:
        copy_to.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(PREVIEW_PATH, copy_to)
        print(f"Copied preview sheet: {copy_to}")


def check_raw_inventory() -> int:
    missing = 0
    for spec in BOSSES:
        found = []
        for f in spec.frames:
            stem = f"boss-{spec.boss_id}-{f.suffix}"
            p = find_raw_file(stem)
            found.append((stem, p))
        present = [s for s, p in found if p is not None]
        absent = [s for s, p in found if p is None]
        print(f"boss-{spec.boss_id} ({spec.biome}): present={len(present)}/4 missing={absent}")
        if len(present) == 0 or (0 < len(present) < 4 and found[0][1] is None):
            missing += 1
    return 1 if missing else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-raw", action="store_true", help="Report raw frame availability and exit")
    parser.add_argument("--copy-preview", type=Path, help="Optional destination path for brain preview copy")
    args = parser.parse_args()

    if args.check_raw:
        return check_raw_inventory()

    built: list[tuple[BossSpec, Image.Image, list[str], int]] = []
    for spec in BOSSES:
        strip, key_modes, byte_len = process_boss(spec)
        print(
            f"boss-{spec.boss_id}.png: {strip.width}x{strip.height}, "
            f"{byte_len / 1024:.1f} KB, keys={sorted(set(key_modes))}"
        )
        built.append((spec, strip, key_modes, byte_len))

    build_contact_sheet(built, copy_to=args.copy_preview)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
