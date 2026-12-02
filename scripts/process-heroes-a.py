#!/usr/bin/env python3
"""Process Teyoupu S1-S4 (YMCA/Megaphone) & Matela S2-S4 raw 2x2 sheets into 512x128 PNG-8 strips."""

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
RAW_DIR = ROOT / "assets-raw" / "heroes"
OUT_DIR = ROOT / "public" / "assets" / "sprites"
PREVIEW_PATH = ROOT / "docs" / "previews" / "heroes-a-sheet.png"
BRAIN_PREVIEW_PATH = Path(
    r"C:\Users\dingy\.gemini\antigravity-cli\brain\dab9e345-5bb7-4828-aa54-56da13b40cd0\heroes_a_preview.png"
)

CELL_SIZE = 128
MAX_BYTES = 28 * 1024
MAX_COLORS = 160
FRAME_LABELS = ("0 idle", "1 move/dance", "2 charge", "3 burst")


@dataclass(frozen=True)
class HeroASpec:
    slug: str
    title: str
    key_mode: str = "magenta"


SPECS: tuple[HeroASpec, ...] = (
    HeroASpec("hero-teyoupu", "Te Youpu S1 (Street Speaker / YMCA)"),
    HeroASpec("hero-teyoupu-s2", "Te Youpu S2 (Disco King)"),
    HeroASpec("hero-teyoupu-s3", "Te Youpu S3 (Tour Superstar)"),
    HeroASpec("hero-teyoupu-s4", "Te Youpu S4 (Cosmic Showman)"),
    HeroASpec("hero-matela-s2", "Ma Tela S2 (Launch Director)"),
    HeroASpec("hero-matela-s3", "Ma Tela S3 (Mars Pioneer)"),
    HeroASpec("hero-matela-s4", "Ma Tela S4 (Star-Colony Emperor)"),
)


def find_raw_path(slug: str) -> Path | None:
    for stem in (f"{slug}-raw", slug):
        for ext in (".png", ".jpg", ".jpeg", ".webp"):
            p = RAW_DIR / f"{stem}{ext}"
            if p.exists():
                return p
    return None


def sample_corner_bg(pixels, w: int, h: int) -> tuple[int, int, int]:
    rs: list[int] = []
    gs: list[int] = []
    bs: list[int] = []
    patch = min(10, max(1, w // 8), max(1, h // 8))
    for cy in (0, h - patch):
        for cx in (0, w - patch):
            for y in range(cy, cy + patch):
                for x in range(cx, cx + patch):
                    r, g, b, _ = pixels[x, y]
                    rs.append(r)
                    gs.append(g)
                    bs.append(b)
    return int(median(rs)), int(median(gs)), int(median(bs))


def is_bg_pixel(
    r: int,
    g: int,
    b: int,
    bg: tuple[int, int, int],
    key_mode: str,
    strict: bool = False,
) -> bool:
    dr = r - bg[0]
    dg = g - bg[1]
    db = b - bg[2]
    dist_sq = dr * dr + dg * dg + db * db
    if key_mode == "green":
        green_dom = g - max(r, b)
        if strict:
            return dist_sq < 54 * 54 or (green_dom > 48 and g > 140 and b < 135)
        return dist_sq < 72 * 72 or (green_dom > 32 and g > 115 and b < 150)

    # magenta (#FF00FF): high red & high blue, low green
    mag_dom = min(r, b) - g
    if strict:
        return dist_sq < 56 * 56 or (mag_dom > 55 and r > 150 and b > 150 and g < 115)
    return dist_sq < 74 * 74 or (mag_dom > 36 and r > 120 and b > 120 and g < 130)


def key_and_defringe(img: Image.Image, key_mode: str) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    bg = sample_corner_bg(px, w, h)

    bg_mask = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        if 0 <= x < w and 0 <= y < h and not bg_mask[y][x]:
            r, g, b, _ = px[x, y]
            if is_bg_pixel(r, g, b, bg, key_mode, strict=False):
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
                if is_bg_pixel(r, g, b, bg, key_mode, strict=True):
                    px[x, y] = (0, 0, 0, 0)

    # 2-pass edge spill suppression toward dark ink outline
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
                px[x, y] = (int(r * 0.5), int(new_g * 0.5), int(b * 0.5), new_a)
            else:
                spill = min(r, b) - g
                cap = max(g, int((r + b) * 0.35))
                new_a = 0 if spill > 34 else max(0, min(a, int(255 * (1 - spill / 38))))
                px[x, y] = (int(min(r, cap) * 0.55), int(g * 0.55), int(min(b, cap) * 0.55), new_a)

    return rgba


def normalize_cell(rgba: Image.Image, target_size: int = CELL_SIZE) -> Image.Image:
    alpha = rgba.getchannel("A")
    bbox = alpha.point(lambda p: 255 if p > 18 else 0).getbbox()
    if not bbox:
        raise ValueError("Quadrant became completely transparent after chroma keying")
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    pad = 8
    max_dim = target_size - pad * 2
    scale = min(max_dim / cw, max_dim / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    oy = max(4, min(target_size - nh - 4, (target_size - nh) // 2 + 2))
    out.paste(resized, (ox, oy), resized)
    return out


def quantize_strip_png8(strip: Image.Image, max_bytes: int = MAX_BYTES) -> bytes:
    rgba = strip.convert("RGBA")
    for colors in (MAX_COLORS, 144, 128, 112, 96):
        quant = rgba.quantize(
            colors=colors,
            method=Image.Quantize.FASTOCTREE,
            dither=Image.Dither.NONE,
        )
        buf = io.BytesIO()
        quant.save(buf, format="PNG", optimize=True, compress_level=9)
        data = buf.getvalue()
        if len(data) <= max_bytes:
            return data
    raise ValueError(f"Quantized PNG exceeded {max_bytes} bytes even at 96 colors ({len(data)} bytes)")


def validate_output(path: Path) -> tuple[int, int, int]:
    with Image.open(path) as im:
        im.load()
        if im.size != (CELL_SIZE * 4, CELL_SIZE):
            raise ValueError(f"{path.name}: expected 512x128, got {im.size}")
        rgba = im.convert("RGBA")
        alpha_min, _ = rgba.getchannel("A").getextrema()
        if alpha_min != 0:
            raise ValueError(f"{path.name}: expected transparent pixels (alpha_min=0), got {alpha_min}")
        colors = rgba.getcolors(maxcolors=MAX_COLORS + 1)
        if colors is None or len(colors) > MAX_COLORS:
            raise ValueError(f"{path.name}: color count exceeds {MAX_COLORS}")
        size_bytes = path.stat().st_size
        if size_bytes > MAX_BYTES:
            raise ValueError(f"{path.name}: size {size_bytes} exceeds {MAX_BYTES}")
        return size_bytes, len(colors), alpha_min


def slice_cells(src: Image.Image) -> list[Image.Image]:
    w, h = src.size
    if w >= h * 3:
        cw = w // 4
        return [src.crop((i * cw, 0, (i + 1) * cw, h)) for i in range(4)]
    hw, hh = w // 2, h // 2
    inset = 2
    boxes = (
        (0, 0, hw - inset, hh - inset),
        (hw + inset, 0, w, hh - inset),
        (0, hh + inset, hw - inset, h),
        (hw + inset, hh + inset, w, h),
    )
    return [src.crop(box) for box in boxes]


def process_hero(spec: HeroASpec, raw_path: Path) -> Image.Image:
    src = Image.open(raw_path).convert("RGBA")
    strip = Image.new("RGBA", (CELL_SIZE * 4, CELL_SIZE), (0, 0, 0, 0))
    for idx, cell_raw in enumerate(slice_cells(src)):
        keyed = key_and_defringe(cell_raw, spec.key_mode)
        norm = normalize_cell(keyed, CELL_SIZE)
        strip.paste(norm, (idx * CELL_SIZE, 0), norm)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{spec.slug}.png"
    png_bytes = quantize_strip_png8(strip)
    out_path.write_bytes(png_bytes)
    size_bytes, color_count, _ = validate_output(out_path)
    print(
        f"[OK] {out_path.name}: {strip.width}x{strip.height} | "
        f"{size_bytes / 1024:.2f} KB | colors={color_count} | src={raw_path.name}"
    )
    return Image.open(out_path).convert("RGBA")


def draw_checker_cell(canvas: Image.Image, x: int, y: int, size: int) -> None:
    draw = ImageDraw.Draw(canvas)
    tile = 16
    c1 = (26, 28, 36, 255)
    c2 = (34, 37, 48, 255)
    for cy in range(0, size, tile):
        for cx in range(0, size, tile):
            color = c1 if ((cx // tile + cy // tile) % 2 == 0) else c2
            draw.rectangle([x + cx, y + cy, x + cx + tile - 1, y + cy + tile - 1], fill=color)
    draw.rectangle([x, y, x + size - 1, y + size - 1], outline=(70, 78, 98, 255), width=1)


def build_contact_sheet(built: list[tuple[HeroASpec, Image.Image]], copy_brain: bool = True) -> None:
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    margin = 16
    row_gap = 14
    col_gap = 10
    header_h = 22
    label_h = 18

    row_w = 4 * CELL_SIZE + 3 * col_gap
    sheet_w = margin * 2 + row_w
    sheet_h = margin * 2 + len(built) * (header_h + CELL_SIZE + label_h + row_gap)

    canvas = Image.new("RGBA", (sheet_w, sheet_h), (19, 19, 22, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    y = margin
    for spec, strip in built:
        out_file = OUT_DIR / f"{spec.slug}.png"
        kb = out_file.stat().st_size / 1024 if out_file.exists() else 0.0
        header = f"{spec.slug}.png | {spec.title} | {strip.width}x{strip.height} | {kb:.1f} KB"
        draw.text((margin, y + 3), header, fill=(235, 226, 204, 255), font=font)
        y += header_h

        for idx, label in enumerate(FRAME_LABELS):
            x = margin + idx * (CELL_SIZE + col_gap)
            draw_checker_cell(canvas, x, y, CELL_SIZE)
            tile = strip.crop((idx * CELL_SIZE, 0, (idx + 1) * CELL_SIZE, CELL_SIZE))
            canvas.paste(tile, (x, y), tile)
            draw.text((x + 4, y + CELL_SIZE + 2), label, fill=(166, 178, 198, 255), font=font)

        y += CELL_SIZE + label_h + row_gap

    rgb = canvas.convert("RGB")
    rgb.save(PREVIEW_PATH, format="PNG", optimize=True)
    print(f"Saved preview contact sheet: {PREVIEW_PATH}")
    if copy_brain:
        BRAIN_PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(PREVIEW_PATH, BRAIN_PREVIEW_PATH)
        print(f"Copied preview to: {BRAIN_PREVIEW_PATH}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--allow-partial", action="store_true", help="Process only currently available raw files")
    parser.add_argument("--no-brain-copy", action="store_true", help="Skip copying contact sheet to brain dir")
    args = parser.parse_args()

    built: list[tuple[HeroASpec, Image.Image]] = []
    missing: list[str] = []
    for spec in SPECS:
        raw_path = find_raw_path(spec.slug)
        if raw_path is None:
            missing.append(spec.slug)
            continue
        strip = process_hero(spec, raw_path)
        built.append((spec, strip))

    if missing and not args.allow_partial:
        raise FileNotFoundError(
            f"Missing raw sheets in {RAW_DIR}: {', '.join(f'{m}-raw.png' for m in missing)}"
        )

    if built:
        build_contact_sheet(built, copy_brain=not args.no_brain_copy)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
