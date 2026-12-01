#!/usr/bin/env python3
"""Process 5 seamless biome floor tiles + 10 environment props and render QA sheets."""

from __future__ import annotations

import importlib.util
import math
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets-raw" / "biomes"
OUT_DIR = ROOT / "public" / "assets" / "biomes"
SPRITES_DIR = ROOT / "public" / "assets" / "sprites"
PREVIEW_TILES_PATH = ROOT / "docs" / "previews" / "biomes-tiles-sheet.png"
PREVIEW_PROPS_PATH = ROOT / "docs" / "previews" / "biomes-props-sheet.png"

BIOMES: tuple[tuple[str, str, float], ...] = (
    ("land", "Qingya Altar (Land)", 28.0),
    ("sea", "Guixu Abyss (Sea)", 28.0),
    ("crypt", "Youming Crypt (Crypt)", 28.0),
    ("volcano", "Fentian Caldera (Volcano)", 27.0),
    ("heaven", "Jiuchong Heaven (Heaven)", 30.0),
)


def load_sprite_helpers():
    spec = importlib.util.spec_from_file_location(
        "process_sprites",
        ROOT / "scripts" / "process-sprites.py",
    )
    if spec is None or spec.loader is None:
        raise RuntimeError("Cannot load scripts/process-sprites.py helpers")
    mod = importlib.util.module_from_spec(spec)
    sys.modules["process_sprites"] = mod
    spec.loader.exec_module(mod)
    return mod


def find_raw_file(stem: str) -> Path:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = RAW_DIR / f"{stem}{ext}"
        if p.exists():
            return p
    raise FileNotFoundError(f"Missing raw image for {stem} in {RAW_DIR}")


def make_seamless_tile(img: Image.Image, target_size: int = 256, target_luma: float = 28.0) -> Image.Image:
    rgb = img.convert("RGB")
    w, h = rgb.size
    side = min(w, h)
    if w != h:
        left = (w - side) // 2
        top = (h - side) // 2
        rgb = rgb.crop((left, top, left + side, top + side))

    work_size = 512
    base = rgb.resize((work_size, work_size), Image.Resampling.LANCZOS)
    shifted = ImageChops.offset(base, work_size // 2, work_size // 2)

    # Smooth periodic weight guarantee: zero discontinuity along X=0/511 and Y=0/511 wraps
    mask = Image.new("L", (work_size, work_size), 0)
    mpx = mask.load()
    sin_lookup = [math.sin(math.pi * i / work_size) ** 2.4 for i in range(work_size)]
    half = work_size // 2
    for y in range(work_size):
        wy0 = sin_lookup[y]
        wy1 = sin_lookup[(y + half) % work_size]
        for x in range(work_size):
            w0 = sin_lookup[x] * wy0
            w1 = sin_lookup[(x + half) % work_size] * wy1
            denom = w0 + w1
            alpha = w0 / denom if denom > 1e-6 else 0.5
            mpx[x, y] = max(0, min(255, int(round(alpha * 255))))

    blended = Image.composite(base, shifted, mask).resize(
        (target_size, target_size),
        Image.Resampling.LANCZOS,
    )

    # Grade brightness & shoulder-compress highlights so foreground characters/bullets pop clearly
    px = blended.load()
    total_luma = 0.0
    for y in range(target_size):
        for x in range(target_size):
            r, g, b = px[x, y]
            total_luma += 0.299 * r + 0.587 * g + 0.114 * b
    mean_luma = max(1.0, total_luma / (target_size * target_size))
    gain = target_luma / mean_luma

    for y in range(target_size):
        for x in range(target_size):
            r, g, b = px[x, y]
            sr = r * gain
            sg = g * gain
            sb = b * gain
            # Gentle saturation trim + soft highlight shoulder above 76 -> keep bright glare <= 110
            luma = 0.299 * sr + 0.587 * sg + 0.114 * sb
            sat = 0.88
            nr = luma + (sr - luma) * sat
            ng = luma + (sg - luma) * sat
            nb = luma + (sb - luma) * sat
            peak = max(nr, ng, nb)
            if peak > 76.0:
                shoulder = 76.0 + (peak - 76.0) * 0.35
                ratio = min(110.0, shoulder) / peak
                nr *= ratio
                ng *= ratio
                nb *= ratio
            px[x, y] = (
                max(6, min(112, int(round(nr)))),
                max(6, min(112, int(round(ng)))),
                max(6, min(112, int(round(nb)))),
            )
    return blended


def build_tile_qa_sheet(tiles: list[tuple[str, str, Image.Image]]) -> None:
    PREVIEW_TILES_PATH.parent.mkdir(parents=True, exist_ok=True)
    panel = 320
    margin = 16
    gap = 16
    header_h = 22
    cols = 3
    rows = 2
    sheet_w = margin * 2 + cols * panel + (cols - 1) * gap
    sheet_h = margin * 2 + rows * (header_h + panel + gap)

    canvas = Image.new("RGBA", (sheet_w, sheet_h), (15, 16, 20, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    player_path = SPRITES_DIR / "player.png"
    player_idle = None
    if player_path.exists():
        with Image.open(player_path) as ps:
            player_idle = ps.crop((0, 0, 128, 128)).resize((46, 46), Image.Resampling.LANCZOS)

    for idx, (biome_id, title, tile_img) in enumerate(tiles):
        col = idx % cols
        row = idx // cols
        x0 = margin + col * (panel + gap)
        y0 = margin + row * (header_h + panel + gap)

        draw.text((x0, y0 + 2), f"{biome_id}: {title} (2x2 seamless check)", fill=(235, 226, 204, 255), font=font)
        py = y0 + header_h

        # Tile 2x2 using 160x160 tiles so wrap seams cross the exact panel center
        half = panel // 2
        small_tile = tile_img.resize((half, half), Image.Resampling.LANCZOS).convert("RGBA")
        for ty in range(2):
            for tx in range(2):
                canvas.paste(small_tile, (x0 + tx * half, py + ty * half))

        draw.rectangle([x0, py, x0 + panel - 1, py + panel - 1], outline=(55, 62, 78, 255), width=1)
        # Overlay cultivator + sample bullets in panel center to verify gameplay figure-ground pop
        cx = x0 + panel // 2
        cy = py + panel // 2
        if player_idle is not None:
            canvas.paste(player_idle, (cx - 23, cy - 23), player_idle)
        for bx, by, col_rgb in (
            (cx - 64, cy - 42, (255, 110, 84)),
            (cx + 58, cy - 48, (235, 106, 210)),
            (cx + 48, cy + 56, (255, 212, 99)),
        ):
            draw.ellipse([bx - 7, by - 7, bx + 7, by + 7], fill=(13, 12, 16, 255))
            draw.ellipse([bx - 5, by - 5, bx + 5, by + 5], fill=col_rgb + (255,))
            draw.ellipse([bx - 2, by - 2, bx + 2, by + 2], fill=(255, 246, 223, 255))

    canvas.convert("RGB").save(PREVIEW_TILES_PATH, format="PNG", optimize=True)
    print(f"Saved tiles QA sheet: {PREVIEW_TILES_PATH} ({sheet_w}x{sheet_h})")


def build_props_qa_sheet(entries: list[tuple[str, Image.Image, list[tuple[str, Image.Image]]]]) -> None:
    PREVIEW_PROPS_PATH.parent.mkdir(parents=True, exist_ok=True)
    margin = 16
    cell = 128
    col_gap = 12
    row_gap = 14
    header_h = 20

    sheet_w = margin * 2 + cell * 2 + col_gap + 120
    sheet_h = margin * 2 + len(entries) * (header_h + cell + row_gap)
    canvas = Image.new("RGBA", (sheet_w, sheet_h), (16, 17, 21, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    y = margin
    for biome_id, tile_img, props in entries:
        draw.text((margin, y + 2), f"{biome_id} props over native biome floor:", fill=(235, 226, 204, 255), font=font)
        y += header_h
        bg_cell = tile_img.crop((0, 0, cell, cell)).convert("RGBA")
        for idx, (label, prop_img) in enumerate(props):
            x = margin + idx * (cell + col_gap)
            canvas.paste(bg_cell, (x, y))
            canvas.paste(prop_img, (x, y), prop_img)
            draw.rectangle([x, y, x + cell - 1, y + cell - 1], outline=(58, 66, 82, 255), width=1)
            draw.text((x + 6, y + cell - 14), label, fill=(220, 225, 235, 255), font=font)
        y += cell + row_gap

    canvas.convert("RGB").save(PREVIEW_PROPS_PATH, format="PNG", optimize=True)
    print(f"Saved props QA sheet: {PREVIEW_PROPS_PATH} ({sheet_w}x{sheet_h})")


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    helpers = load_sprite_helpers()
    total_bytes = 0
    tile_qa: list[tuple[str, str, Image.Image]] = []
    prop_qa: list[tuple[str, Image.Image, list[tuple[str, Image.Image]]]] = []

    for biome_id, label, target_luma in BIOMES:
        tile_raw = find_raw_file(f"tile-{biome_id}-raw")
        with Image.open(tile_raw) as im:
            tile_img = make_seamless_tile(im, target_size=256, target_luma=target_luma)
        tile_out = OUT_DIR / f"tile-{biome_id}.jpg"
        tile_img.save(tile_out, format="JPEG", quality=82, optimize=True, progressive=True)
        tb = tile_out.stat().st_size
        total_bytes += tb
        tile_qa.append((biome_id, label, tile_img))
        print(f"{tile_out.name}: 256x256 JPEG, {tb / 1024:.1f} KB")

        biome_props: list[tuple[str, Image.Image]] = []
        for suffix in ("a", "b"):
            prop_raw = find_raw_file(f"prop-{biome_id}-{suffix}-raw")
            with Image.open(prop_raw) as pim:
                keyed = helpers.key_and_defringe(pim)
                norm = helpers.normalize_sprite(keyed, 128, scale_bias=1.0, dy_bias=0)
            quant = norm.quantize(colors=160, method=Image.Quantize.FASTOCTREE).convert("RGBA")
            prop_out = OUT_DIR / f"prop-{biome_id}-{suffix}.png"
            quant.save(prop_out, format="PNG", optimize=True, compress_level=9)
            pb = prop_out.stat().st_size
            total_bytes += pb
            biome_props.append((prop_out.name, quant))
            print(f"{prop_out.name}: 128x128 PNG, {pb / 1024:.1f} KB")
        prop_qa.append((biome_id, tile_img, biome_props))

    build_tile_qa_sheet(tile_qa)
    build_props_qa_sheet(prop_qa)
    print(f"Total biomes assets size: {total_bytes / 1024:.1f} KB (15 files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
