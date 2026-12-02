#!/usr/bin/env python3
"""Chroma-key (#FF00FF magenta), valley-slice, normalize, and pack ForgeTax UI atlases."""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PRIMARY_REPO_RAW = Path(r"D:\Desktop\FirstWechatGame\assets-raw\forge-tax")
DEFAULT_RAW_DIRS = (
    ROOT / "assets-raw" / "forge-tax",
    PRIMARY_REPO_RAW,
    ROOT / "assets-raw" / "ui-pack",
    Path(r"D:\Desktop\FirstWechatGame\assets-raw\ui-pack"),
)
SLICED_DIR = ROOT / "assets-raw" / "sliced" / "forge-tax"
OUT_UI = ROOT / "public" / "assets" / "ui"
PREVIEW_PATH = ROOT / "docs" / "previews" / "forge-tax-sheet.png"

VARIANT_LABELS: tuple[str, ...] = (
    "ufo_spaceship",
    "kraken_octopus",
    "iron_gate",
    "bbq_skewer",
    "wok_bottom",
    "rgb_turbine",
    "spicy_hotpot",
    "lucky_cat",
    "gold_ingot_chain",
    "gatling_swords",
    "rubber_duck",
    "traffic_cone",
)

FORGE_TOOL_LABELS: tuple[str, ...] = (
    "hammer",
    "anvil",
)

FORGE_RELIC_LABELS: tuple[str, ...] = (
    "phoenix_ash",
    "sky_ruler",
    "blazing_charcoal",
    "midas_seal",
    "thunder_anvil",
    "scrap_alchemist",
)


def find_raw(stem: str, extra_dirs: list[Path] | None = None) -> Path:
    search_dirs = list(extra_dirs or []) + list(DEFAULT_RAW_DIRS)
    for directory in search_dirs:
        if not directory.exists():
            continue
        for ext in (".png", ".jpg", ".jpeg", ".webp"):
            p = directory / f"{stem}{ext}"
            if p.exists():
                return p
    raise FileNotFoundError(
        f"Missing raw asset '{stem}' in {[str(d) for d in search_dirs]}"
    )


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


def is_magenta_bg(
    r: int,
    g: int,
    b: int,
    bg: tuple[int, int, int],
    strict: bool = False,
) -> bool:
    dr = r - bg[0]
    dg = g - bg[1]
    db = b - bg[2]
    dist_sq = dr * dr + dg * dg + db * db
    mag_dom = min(r, b) - g
    if strict:
        return dist_sq < 54 * 54 or (mag_dom > 110 and r > 185 and b > 185 and g < 72)
    return dist_sq < 76 * 76 or (mag_dom > 78 and r > 150 and b > 150 and g < 110)


def key_and_defringe_magenta(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Check if image already has native transparent corners
    corner_alphas = [
        px[0, 0][3],
        px[w - 1, 0][3],
        px[0, h - 1][3],
        px[w - 1, h - 1][3],
    ]
    if max(corner_alphas) < 16:
        return rgba

    bg = sample_corner_bg(px, w, h)
    bg_mask = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        if 0 <= x < w and 0 <= y < h and not bg_mask[y][x]:
            r, g, b, a = px[x, y]
            if a < 16 or is_magenta_bg(r, g, b, bg, strict=False):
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
                if is_magenta_bg(r, g, b, bg, strict=True):
                    px[x, y] = (0, 0, 0, 0)

    # 2-pass border fringe cleanup & color decontamination against #FF00FF halos
    for _pass in range(2):
        updates: list[tuple[int, int, tuple[int, int, int, int]]] = []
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
                mag_spill = min(r, b) - g
                if mag_spill <= 22 or r < 95 or b < 95:
                    continue

                # Average non-magenta opaque neighbors to recover edge ink/color
                nr_sum = ng_sum = nb_sum = n_cnt = 0
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nr, ng, nb, na = px[x + dx, y + dy]
                        if na > 160 and (min(nr, nb) - ng) <= 28:
                            nr_sum += nr
                            ng_sum += ng
                            nb_sum += nb
                            n_cnt += 1
                if n_cnt > 0:
                    fg_r = nr_sum // n_cnt
                    fg_g = ng_sum // n_cnt
                    fg_b = nb_sum // n_cnt
                else:
                    # Fallback toward #0c0c10 bold ink outline
                    fg_r, fg_g, fg_b = 12, 12, 16

                spill_ratio = min(1.0, max(0.0, (mag_spill - 18) / 210.0))
                new_a = 0 if (mag_spill > 90 and g < 55) else max(0, int(a * (1.0 - spill_ratio * 0.9)))
                if new_a < 20:
                    updates.append((x, y, (0, 0, 0, 0)))
                else:
                    blend = min(1.0, spill_ratio * 1.15)
                    out_r = int(r * (1.0 - blend) + fg_r * blend)
                    out_g = int(g * (1.0 - blend) + fg_g * blend)
                    out_b = int(b * (1.0 - blend) + fg_b * blend)
                    updates.append((x, y, (out_r, out_g, out_b, new_a)))

        for x, y, rgba_val in updates:
            px[x, y] = rgba_val

    return rgba


def normalize_sprite(
    rgba: Image.Image,
    target_size: int,
    scale_bias: float = 0.98,
    dy_bias: int = 0,
) -> Image.Image:
    alpha = rgba.getchannel("A")
    bbox = alpha.point(lambda p: 255 if p > 18 else 0).getbbox()
    if not bbox:
        raise ValueError("Sprite became completely transparent after magenta keying")
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    # ~84-88% of cell occupancy (pad ~6.5% per side)
    pad = max(6, round(target_size * 0.065))
    max_dim = (target_size - pad * 2) * scale_bias
    hard_cap = target_size - 6
    scale = min(max_dim / cw, max_dim / ch, hard_cap / cw, hard_cap / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    oy = max(2, min(target_size - nh - 2, (target_size - nh) // 2 + dy_bias))
    out.paste(resized, (ox, oy), resized)
    return out


def find_valley(profile: list[int], lo: int, hi: int) -> int:
    lo = max(0, lo)
    hi = min(len(profile) - 1, hi)
    best_i = (lo + hi) // 2
    best_v = profile[best_i]
    center = (lo + hi) / 2.0
    for i in range(lo, hi + 1):
        v = profile[i]
        if v < best_v or (v == best_v and abs(i - center) < abs(best_i - center)):
            best_v = v
            best_i = i
    return best_i


def extract_grid_sheet(
    stem: str,
    cols: int,
    rows: int,
    labels: list[str],
    family_slug: str,
    cell_size: int,
    scale_bias: float = 0.98,
    extra_dirs: list[Path] | None = None,
) -> list[Image.Image]:
    slice_dir = SLICED_DIR / family_slug
    slice_dir.mkdir(parents=True, exist_ok=True)

    with Image.open(find_raw(stem, extra_dirs)) as im:
        keyed = key_and_defringe_magenta(im)

    w, h = keyed.size
    alpha = keyed.getchannel("A")
    px = alpha.load()

    row_counts = [sum(1 for x in range(w) if px[x, y] > 24) for y in range(h)]
    y_bounds = [0]
    for r in range(1, rows):
        nom = h * r / rows
        win = h * 0.14
        y_bounds.append(find_valley(row_counts, int(nom - win), int(nom + win)))
    y_bounds.append(h)

    extracted: list[Image.Image] = []
    for r_idx in range(rows):
        y0, y1 = y_bounds[r_idx], y_bounds[r_idx + 1]
        col_counts = [sum(1 for y in range(y0, y1) if px[x, y] > 24) for x in range(w)]
        x_bounds = [0]
        for c in range(1, cols):
            nom = w * c / cols
            win = w * 0.14
            x_bounds.append(find_valley(col_counts, int(nom - win), int(nom + win)))
        x_bounds.append(w)

        for c_idx in range(cols):
            slot_idx = r_idx * cols + c_idx
            if slot_idx >= len(labels):
                break
            xa, xb = x_bounds[c_idx], x_bounds[c_idx + 1]
            cell_img = keyed.crop((xa, y0, xb, y1))
            cell_alpha = cell_img.getchannel("A")
            opaque = sum(1 for a in cell_alpha.getdata() if a > 24)
            if opaque < 40:
                raise ValueError(
                    f"Slot {slot_idx} ({labels[slot_idx]}) in {stem} looks empty ({opaque} pixels)"
                )
            norm = normalize_sprite(cell_img, cell_size, scale_bias=scale_bias, dy_bias=0)
            norm.save(
                slice_dir / f"{slot_idx:02d}_{labels[slot_idx]}.png",
                format="PNG",
                optimize=True,
            )
            extracted.append(norm)

    if len(extracted) != len(labels):
        raise ValueError(f"Expected {len(labels)} cells from {stem}, got {len(extracted)}")
    return extracted


def pack_grid_atlas(
    icons: list[Image.Image],
    cols: int,
    rows: int,
    cell_size: int,
    out_path: Path,
    max_colors: int = 224,
) -> tuple[Image.Image, int]:
    if len(icons) != cols * rows:
        raise ValueError(f"Expected {cols * rows} icons for {out_path.name}, got {len(icons)}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    atlas = Image.new("RGBA", (cols * cell_size, rows * cell_size), (0, 0, 0, 0))
    for idx, icon in enumerate(icons):
        r_idx = idx // cols
        c_idx = idx % cols
        atlas.paste(icon, (c_idx * cell_size, r_idx * cell_size), icon)
    quant = atlas.quantize(colors=max_colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    quant.save(out_path, format="PNG", optimize=True, compress_level=9)
    b = out_path.stat().st_size
    print(
        f"{out_path.relative_to(ROOT)}: {quant.width}x{quant.height} "
        f"({cols}x{rows} @ {cell_size}px), {b / 1024:.1f} KB"
    )
    return quant, b


def build_forge_tools(extra_dirs: list[Path] | None = None) -> list[Image.Image]:
    # Prefer separate raw files (forge-hammer-raw, forge-anvil-raw); fall back to 2x1 sheet (forge-tools-sheet-raw)
    try:
        hammer_p = find_raw("forge-hammer-raw", extra_dirs)
        anvil_p = find_raw("forge-anvil-raw", extra_dirs)
    except FileNotFoundError:
        return extract_grid_sheet(
            "forge-tools-sheet-raw",
            cols=2,
            rows=1,
            labels=list(FORGE_TOOL_LABELS),
            family_slug="forge-tools",
            cell_size=128,
            scale_bias=0.98,
            extra_dirs=extra_dirs,
        )

    slice_dir = SLICED_DIR / "forge-tools"
    slice_dir.mkdir(parents=True, exist_ok=True)
    icons: list[Image.Image] = []
    for idx, (path, label) in enumerate(((hammer_p, "hammer"), (anvil_p, "anvil"))):
        with Image.open(path) as im:
            keyed = key_and_defringe_magenta(im)
            norm = normalize_sprite(keyed, 128, scale_bias=0.98, dy_bias=0)
        norm.save(slice_dir / f"{idx:02d}_{label}.png", format="PNG", optimize=True)
        icons.append(norm)
    return icons


def build_contact_sheet(
    sections: list[tuple[str, int, int, int, tuple[str, ...], Image.Image]],
) -> None:
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    margin = 16
    row_gap = 18
    col_gap = 12
    header_h = 24
    label_h = 18

    max_row_w = max(
        cols * max(cell, 112) + (cols - 1) * col_gap
        for _, cols, _, cell, _, _ in sections
    )
    sheet_w = margin * 2 + max_row_w
    sheet_h = margin * 2 + sum(
        header_h + rows * (cell + label_h + 6) + row_gap
        for _, _, rows, cell, _, _ in sections
    )

    canvas = Image.new("RGBA", (sheet_w, sheet_h), (19, 19, 22, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    y = margin
    for title, cols, rows, cell, labels, atlas in sections:
        draw.text((margin, y + 3), title, fill=(240, 222, 168, 255), font=font)
        y += header_h

        slot_w = max(cell, 112)
        for r_idx in range(rows):
            for c_idx in range(cols):
                idx = r_idx * cols + c_idx
                x = margin + c_idx * (slot_w + col_gap)
                cx0 = x + (slot_w - cell) // 2
                # Checkerboard alpha backdrop inside cell to expose any magenta fringe or opaque leak
                tile_step = 16
                for by in range(0, cell, tile_step):
                    for bx in range(0, cell, tile_step):
                        c = (44, 46, 54, 255) if ((bx // tile_step + by // tile_step) % 2 == 0) else (28, 30, 36, 255)
                        draw.rectangle(
                            [cx0 + bx, y + by, min(cx0 + cell - 1, cx0 + bx + tile_step - 1), min(y + cell - 1, y + by + tile_step - 1)],
                            fill=c,
                        )
                draw.rectangle([cx0, y, cx0 + cell - 1, y + cell - 1], outline=(76, 84, 104, 255), width=1)
                tile = atlas.crop((c_idx * cell, r_idx * cell, (c_idx + 1) * cell, (r_idx + 1) * cell)).convert("RGBA")
                canvas.paste(tile, (cx0, y), tile)
                draw.text(
                    (x + 2, y + cell + 3),
                    f"[{idx}] {labels[idx]}",
                    fill=(196, 206, 224, 255),
                    font=font,
                )
            y += cell + label_h + 6
        y += row_gap

    canvas.convert("RGB").save(PREVIEW_PATH, format="PNG", optimize=True)
    print(f"Saved preview contact sheet: {PREVIEW_PATH.relative_to(ROOT)} ({sheet_w}x{sheet_h})")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--raw-dir",
        type=Path,
        default=None,
        help="Optional directory containing the raw ForgeTax sheets",
    )
    parser.add_argument(
        "--max-colors",
        type=int,
        default=224,
        help="FASTOCTREE color budget per PNG atlas (default: 224)",
    )
    args = parser.parse_args()
    extra_dirs = [args.raw_dir] if args.raw_dir else None

    inlays_1 = extract_grid_sheet(
        "variant-inlays-1-raw",
        cols=2,
        rows=2,
        labels=list(VARIANT_LABELS[0:4]),
        family_slug="variant-inlays-1",
        cell_size=96,
        scale_bias=0.98,
        extra_dirs=extra_dirs,
    )
    inlays_2 = extract_grid_sheet(
        "variant-inlays-2-raw",
        cols=2,
        rows=2,
        labels=list(VARIANT_LABELS[4:8]),
        family_slug="variant-inlays-2",
        cell_size=96,
        scale_bias=0.98,
        extra_dirs=extra_dirs,
    )
    inlays_3 = extract_grid_sheet(
        "variant-inlays-3-raw",
        cols=2,
        rows=2,
        labels=list(VARIANT_LABELS[8:12]),
        family_slug="variant-inlays-3",
        cell_size=96,
        scale_bias=0.98,
        extra_dirs=extra_dirs,
    )
    all_inlays = inlays_1 + inlays_2 + inlays_3
    inlays_atlas, b_inlays = pack_grid_atlas(
        all_inlays, 4, 3, 96, OUT_UI / "variant-inlays.png", max_colors=args.max_colors
    )

    tools = build_forge_tools(extra_dirs=extra_dirs)
    tools_atlas, b_tools = pack_grid_atlas(
        tools, 2, 1, 128, OUT_UI / "forge-tools.png", max_colors=args.max_colors
    )

    relics = extract_grid_sheet(
        "forge-relics-sheet-raw",
        cols=3,
        rows=2,
        labels=list(FORGE_RELIC_LABELS),
        family_slug="forge-relics",
        cell_size=96,
        scale_bias=0.98,
        extra_dirs=extra_dirs,
    )
    relics_atlas, b_relics = pack_grid_atlas(
        relics, 3, 2, 96, OUT_UI / "forge-relics.png", max_colors=args.max_colors
    )

    total_bytes = b_inlays + b_tools + b_relics
    print(f"Total ForgeTax UI atlases: {total_bytes / 1024:.1f} KB (budget < 350.0 KB)")

    build_contact_sheet(
        [
            ("variant-inlays.png (384x288, 4x3 @ 96px)", 4, 3, 96, VARIANT_LABELS, inlays_atlas),
            ("forge-tools.png (256x128, 2x1 @ 128px)", 2, 1, 128, FORGE_TOOL_LABELS, tools_atlas),
            ("forge-relics.png (288x192, 3x2 @ 96px)", 3, 2, 96, FORGE_RELIC_LABELS, relics_atlas),
        ]
    )

    if total_bytes >= 350 * 1024:
        print("WARNING: Total PNG size >= 350 KB, re-run with lower --max-colors (e.g. 160)")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
