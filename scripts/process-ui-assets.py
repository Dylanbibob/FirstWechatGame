#!/usr/bin/env python3
"""Chroma-key, valley-slice, normalize, and pack world objects, UI atlases, and brand assets."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets-raw" / "ui-pack"
SLICED_DIR = ROOT / "assets-raw" / "sliced"
OUT_SPRITES = ROOT / "public" / "assets" / "sprites"
OUT_UI = ROOT / "public" / "assets" / "ui"
OUT_BRAND = ROOT / "public" / "assets" / "brand"


def load_sprite_helpers():
    path = Path(__file__).resolve().parent / "process-sprites.py"
    spec = importlib.util.spec_from_file_location("process_sprites", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules["process_sprites"] = mod
    spec.loader.exec_module(mod)
    return mod.key_and_defringe, mod.normalize_sprite


key_and_defringe, normalize_sprite = load_sprite_helpers()


def find_raw(stem: str) -> Path:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = RAW_DIR / f"{stem}{ext}"
        if p.exists():
            return p
    raise FileNotFoundError(f"Missing raw asset {stem} in {RAW_DIR}")


def pack_single_strip(
    items: list[tuple[str, str, float, int]],
    cell_size: int,
    out_path: Path,
    family_slug: str,
    max_colors: int = 224,
) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    slice_dir = SLICED_DIR / family_slug
    slice_dir.mkdir(parents=True, exist_ok=True)

    strip = Image.new("RGBA", (cell_size * len(items), cell_size), (0, 0, 0, 0))
    for idx, (stem, label, scale_bias, dy_bias) in enumerate(items):
        with Image.open(find_raw(stem)) as im:
            keyed = key_and_defringe(im)
            norm = normalize_sprite(keyed, cell_size, scale_bias=scale_bias, dy_bias=dy_bias)
        norm.save(slice_dir / f"{idx:02d}_{label}.png", format="PNG", optimize=True)
        strip.paste(norm, (idx * cell_size, 0), norm)

    quant = strip.quantize(colors=max_colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    quant.save(out_path, format="PNG", optimize=True, compress_level=9)
    b = out_path.stat().st_size
    print(f"{out_path.relative_to(ROOT)}: {quant.width}x{quant.height} ({len(items)} cells), {b / 1024:.1f} KB")
    return b


def find_valley(profile: list[int], lo: int, hi: int) -> int:
    best_i = (lo + hi) // 2
    best_v = profile[best_i]
    center = (lo + hi) / 2.0
    for i in range(max(0, lo), min(len(profile), hi + 1)):
        v = profile[i]
        # Prefer zero/lowest ink valley; break ties closest to geometric split
        if v < best_v or (v == best_v and abs(i - center) < abs(best_i - center)):
            best_v = v
            best_i = i
    return best_i


def extract_sheet_3x2(
    stem: str,
    labels: list[str],
    family_slug: str,
    cell_size: int = 96,
    scale_bias: float = 1.0,
) -> list[Image.Image]:
    slice_dir = SLICED_DIR / family_slug
    slice_dir.mkdir(parents=True, exist_ok=True)

    with Image.open(find_raw(stem)) as im:
        keyed = key_and_defringe(im)

    w, h = keyed.size
    alpha = keyed.getchannel("A")
    px = alpha.load()

    row_counts = [sum(1 for x in range(w) if px[x, y] > 24) for y in range(h)]
    y_split = find_valley(row_counts, int(h * 0.36), int(h * 0.64))

    rows = [(0, y_split), (y_split, h)]
    extracted: list[Image.Image] = []
    for r_idx, (y0, y1) in enumerate(rows):
        col_counts = [sum(1 for y in range(y0, y1) if px[x, y] > 24) for x in range(w)]
        x1 = find_valley(col_counts, int(w * 0.22), int(w * 0.44))
        x2 = find_valley(col_counts, int(w * 0.56), int(w * 0.78))
        cols = [(0, x1), (x1, x2), (x2, w)]
        for c_idx, (xa, xb) in enumerate(cols):
            slot_idx = r_idx * 3 + c_idx
            if slot_idx >= len(labels):
                break
            cell_img = keyed.crop((xa, y0, xb, y1))
            cell_alpha = cell_img.getchannel("A")
            opaque = sum(1 for a in cell_alpha.getdata() if a > 24)
            if opaque < 30:
                raise ValueError(
                    f"Slot {slot_idx} ({labels[slot_idx]}) in {stem} looks empty ({opaque} pixels)"
                )
            norm = normalize_sprite(cell_img, cell_size, scale_bias=scale_bias, dy_bias=0)
            norm.save(slice_dir / f"{slot_idx:02d}_{labels[slot_idx]}.png", format="PNG", optimize=True)
            extracted.append(norm)

    if len(extracted) != len(labels):
        raise ValueError(f"Expected {len(labels)} icons from {stem}, got {len(extracted)}")
    return extracted


def pack_grid_atlas(
    rows_icons: list[list[Image.Image]],
    cols: int,
    cell_size: int,
    out_path: Path,
    max_colors: int = 224,
) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    atlas = Image.new("RGBA", (cols * cell_size, len(rows_icons) * cell_size), (0, 0, 0, 0))
    for r_idx, row in enumerate(rows_icons):
        for c_idx, icon in enumerate(row):
            atlas.paste(icon, (c_idx * cell_size, r_idx * cell_size), icon)
    quant = atlas.quantize(colors=max_colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    quant.save(out_path, format="PNG", optimize=True, compress_level=9)
    b = out_path.stat().st_size
    print(f"{out_path.relative_to(ROOT)}: {quant.width}x{quant.height} ({cols}x{len(rows_icons)}), {b / 1024:.1f} KB")
    return b


def fit_cover(im: Image.Image, target_w: int, target_h: int) -> Image.Image:
    rgb = im.convert("RGB")
    sw, sh = rgb.size
    target_ratio = target_w / target_h
    src_ratio = sw / sh
    if src_ratio > target_ratio:
        new_w = round(sh * target_ratio)
        left = (sw - new_w) // 2
        cropped = rgb.crop((left, 0, left + new_w, sh))
    else:
        new_h = round(sw / target_ratio)
        top = (sh - new_h) // 2
        cropped = rgb.crop((0, top, sw, top + new_h))
    return cropped.resize((target_w, target_h), Image.Resampling.LANCZOS)


def main() -> int:
    total = 0

    total += pack_single_strip(
        [
            ("world-seal-start-raw", "00_seal_start", 0.94, 0),
            ("world-event-spring-raw", "01_event_spring", 0.94, 0),
            ("world-event-ore-full-raw", "02_event_ore_full", 0.94, 0),
            ("world-event-ore-cracked-raw", "03_event_ore_cracked", 0.94, 0),
            ("world-proj-sword-raw", "04_proj_sword", 0.98, 0),
            ("world-entity-decoy-raw", "05_entity_decoy", 0.98, 0),
        ],
        128,
        OUT_SPRITES / "world-objects.png",
        "world-objects",
    )

    total += pack_single_strip(
        [
            ("furnace-mortal-raw", "00_furnace_mortal", 0.95, 0),
            ("furnace-crimson-raw", "01_furnace_crimson", 0.95, 0),
            ("furnace-celestial-raw", "02_furnace_celestial", 0.95, 0),
        ],
        128,
        OUT_UI / "forge-furnaces.png",
        "forge-furnaces",
    )

    materials = extract_sheet_3x2(
        "materials-sheet-raw",
        ["stone", "iron", "crystal", "core", "charm"],
        "materials",
        96,
        0.94,
    )
    total += pack_grid_atlas([materials], 5, 96, OUT_UI / "materials.png")

    disks = extract_sheet_3x2(
        "artifacts-disks-sheet-raw",
        ["disk_bamboo", "disk_jade", "disk_sword", "disk_thunder", "disk_celestial"],
        "artifacts-disks",
        96,
        0.95,
    )
    robes = extract_sheet_3x2(
        "artifacts-robes-sheet-raw",
        ["robe_linen", "robe_cloud", "robe_bell", "robe_shadow", "robe_dragon"],
        "artifacts-robes",
        96,
        0.95,
    )
    orbs = extract_sheet_3x2(
        "artifacts-orbs-sheet-raw",
        ["orb_dew", "orb_amber", "orb_crimson", "orb_magnet", "orb_taiji"],
        "artifacts-orbs",
        96,
        0.94,
    )
    total += pack_grid_atlas([disks, robes, orbs], 5, 96, OUT_UI / "artifacts.png")

    skills1 = extract_sheet_3x2(
        "skills-row1-sheet-raw",
        ["sword_echo", "spirit_vortex", "bullet_needle", "thunder_chain", "golden_window", "swift_step"],
        "skills-row1",
        96,
        0.94,
    )
    skills2 = extract_sheet_3x2(
        "skills-row2-sheet-raw",
        ["blood_tribulation", "golden_bell", "ink_decoy", "armor_pierce", "quick_gather", "stone_magnet"],
        "skills-row2",
        96,
        0.94,
    )
    meta_roots = extract_sheet_3x2(
        "meta-roots-sheet-raw",
        ["qihai", "juling", "zhenwei", "shenfa", "lingmai", "jiyuan"],
        "meta-roots",
        96,
        0.94,
    )
    total += pack_grid_atlas([skills1, skills2, meta_roots], 6, 96, OUT_UI / "skills-meta.png")

    OUT_BRAND.mkdir(parents=True, exist_ok=True)
    with Image.open(find_raw("app-icon-raw")) as im:
        icon = fit_cover(im, 512, 512)
        icon_p = OUT_BRAND / "app-icon-512.png"
        icon.save(icon_p, format="PNG", optimize=True, compress_level=9)
        total += icon_p.stat().st_size
        print(f"{icon_p.relative_to(ROOT)}: 512x512, {icon_p.stat().st_size / 1024:.1f} KB")

    with Image.open(find_raw("share-card-raw")) as im:
        card = fit_cover(im, 500, 400)
        card_p = OUT_BRAND / "share-card.jpg"
        card.save(card_p, format="JPEG", quality=88, optimize=True, progressive=True)
        total += card_p.stat().st_size
        print(f"{card_p.relative_to(ROOT)}: 500x400, {card_p.stat().st_size / 1024:.1f} KB")

    print(f"Total new UI/World/Brand package size: {total / 1024:.1f} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
