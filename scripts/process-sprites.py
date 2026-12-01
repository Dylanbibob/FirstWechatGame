#!/usr/bin/env python3
"""Deterministic chroma-keying, green-defringing, spritesheet packing, and QA sheet generation."""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets-raw" / "characters"
OUT_DIR = ROOT / "public" / "assets" / "sprites"
PREVIEW_PATH = ROOT / "docs" / "previews" / "combat-actions-sheet.png"
EVOLUTION_PREVIEW_PATH = ROOT / "docs" / "previews" / "player-evolution-sheet.png"


@dataclass(frozen=True)
class FrameSpec:
    stem: str
    label: str
    scale_bias: float = 1.0
    dy_bias: int = 0


@dataclass(frozen=True)
class SheetSpec:
    sheet_id: str
    out_name: str
    cell_size: int
    frames: tuple[FrameSpec, ...]


SHEETS: tuple[SheetSpec, ...] = (
    SheetSpec(
        sheet_id="player-orb",
        out_name="player-orb.png",
        cell_size=128,
        frames=(
            FrameSpec("player-orb-raw", "idle_a", 0.88, 0),
            FrameSpec("player-orb-idle-b-raw", "idle_b", 0.88, -4),
            FrameSpec("player-orb-charge-raw", "charge", 0.96, 0),
        ),
    ),
    SheetSpec(
        sheet_id="player",
        out_name="player.png",
        cell_size=128,
        frames=(
            FrameSpec("player-raw", "idle_a", 1.0, 0),
            FrameSpec("player-idle-b-raw", "idle_b", 1.0, 0),
            FrameSpec("player-charge-raw", "charge", 1.0, 0),
            FrameSpec("player-release-raw", "release", 1.04, 2),
            FrameSpec("player-hit-raw", "hit", 1.0, 0),
        ),
    ),
    SheetSpec(
        sheet_id="player-sword",
        out_name="player-sword.png",
        cell_size=128,
        frames=(
            FrameSpec("player-sword-raw", "idle_a", 1.0, 0),
            FrameSpec("player-sword-idle-b-raw", "idle_b", 1.0, -3),
            FrameSpec("player-sword-charge-raw", "charge", 1.02, 0),
            FrameSpec("player-sword-release-raw", "release", 1.05, 1),
        ),
    ),
    SheetSpec(
        sheet_id="player-immortal",
        out_name="player-immortal.png",
        cell_size=128,
        frames=(
            FrameSpec("player-immortal-raw", "idle_a", 1.0, 0),
            FrameSpec("player-immortal-idle-b-raw", "idle_b", 1.0, -3),
            FrameSpec("player-immortal-charge-raw", "charge", 1.03, 0),
            FrameSpec("player-immortal-release-raw", "release", 1.06, 0),
        ),
    ),
    SheetSpec(
        sheet_id="enemy-moth",
        out_name="enemy-moth.png",
        cell_size=128,
        frames=(
            FrameSpec("enemy-moth-raw", "fly_a", 1.0, 0),
            FrameSpec("enemy-moth-fly-b-raw", "fly_b", 1.0, 0),
        ),
    ),
    SheetSpec(
        sheet_id="enemy-feather",
        out_name="enemy-feather.png",
        cell_size=128,
        frames=(
            FrameSpec("enemy-feather-raw", "fly_a", 1.0, 0),
            FrameSpec("enemy-feather-fly-b-raw", "fly_b", 1.0, 0),
            FrameSpec("enemy-feather-aim-raw", "aim", 1.04, 0),
        ),
    ),
    SheetSpec(
        sheet_id="enemy-iron",
        out_name="enemy-iron.png",
        cell_size=128,
        frames=(
            FrameSpec("enemy-iron-raw", "march_a", 1.0, 0),
            FrameSpec("enemy-iron-march-b-raw", "march_b", 1.0, 0),
            FrameSpec("enemy-iron-broken-raw", "broken", 1.0, 0),
        ),
    ),
    SheetSpec(
        sheet_id="enemy-bolt",
        out_name="enemy-bolt.png",
        cell_size=128,
        frames=(
            FrameSpec("enemy-bolt-raw", "prowl_a", 1.0, 0),
            FrameSpec("enemy-bolt-prowl-b-raw", "prowl_b", 1.0, 0),
            FrameSpec("enemy-bolt-lunge-raw", "lunge", 1.05, -4),
        ),
    ),
    SheetSpec(
        sheet_id="enemy-wisp",
        out_name="enemy-wisp.png",
        cell_size=128,
        frames=(
            FrameSpec("enemy-wisp-raw", "float_a", 1.0, 0),
            FrameSpec("enemy-wisp-float-b-raw", "float_b", 1.0, 0),
            FrameSpec("enemy-wisp-cast-raw", "cast", 1.0, 0),
        ),
    ),
    SheetSpec(
        sheet_id="boss-xuanming",
        out_name="boss-xuanming.png",
        cell_size=192,
        frames=(
            FrameSpec("boss-xuanming-raw", "hover_a", 1.0, 0),
            FrameSpec("boss-xuanming-hover-b-raw", "hover_b", 1.0, 0),
            FrameSpec("boss-xuanming-cast-raw", "cast", 1.04, -2),
            FrameSpec("boss-xuanming-weak-raw", "weak", 0.94, 10),
        ),
    ),
)


def find_raw_file(stem: str) -> Path:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = RAW_DIR / f"{stem}{ext}"
        if p.exists():
            return p
    raise FileNotFoundError(f"Missing raw image for {stem} in {RAW_DIR}")


def sample_corner_bg(pixels, w: int, h: int) -> tuple[int, int, int]:
    rs: list[int] = []
    gs: list[int] = []
    bs: list[int] = []
    patch = 12
    for cy in (0, h - patch):
        for cx in (0, w - patch):
            for y in range(cy, cy + patch):
                for x in range(cx, cx + patch):
                    r, g, b, _ = pixels[x, y]
                    rs.append(r)
                    gs.append(g)
                    bs.append(b)
    return int(median(rs)), int(median(gs)), int(median(bs))


def is_bg_pixel(r: int, g: int, b: int, bg: tuple[int, int, int], strict: bool = False) -> bool:
    dr = r - bg[0]
    dg = g - bg[1]
    db = b - bg[2]
    dist_sq = dr * dr + dg * dg + db * db
    green_dom = g - max(r, b)
    if strict:
        return dist_sq < 54 * 54 or (green_dom > 45 and g > 135 and b < 135)
    return dist_sq < 70 * 70 or (green_dom > 30 and g > 110)


def key_and_defringe(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    bg = sample_corner_bg(px, w, h)

    bg_mask = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        if 0 <= x < w and 0 <= y < h and not bg_mask[y][x]:
            r, g, b, _ = px[x, y]
            if is_bg_pixel(r, g, b, bg):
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

    # Clear exterior flood-filled background AND enclosed pure chroma-green pockets (lantern windows / boss rune ring)
    for y in range(h):
        for x in range(w):
            if bg_mask[y][x]:
                px[x, y] = (0, 0, 0, 0)
            else:
                r, g, b, _ = px[x, y]
                if is_bg_pixel(r, g, b, bg, strict=True):
                    px[x, y] = (0, 0, 0, 0)

    # 2-pass fringe cleanup: suppress green spill on border pixels & darken edge halos toward ink (#0c0c10)
    for _pass in range(2):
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
                green_spill = g - max(r, b)
                if green_spill > 8:
                    to_fade.append((x, y))
        for x, y in to_fade:
            r, g, b, a = px[x, y]
            green_spill = g - max(r, b)
            new_g = min(g, max(r, b))
            new_a = 0 if green_spill > 26 else max(0, min(a, int(255 * (1 - green_spill / 30))))
            px[x, y] = (int(r * 0.48), int(new_g * 0.48), int(b * 0.48), new_a)

    # Final global green-spill clamp along semi-transparent edges
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if 0 < a < 255 and g > max(r, b):
                px[x, y] = (r, max(r, b), b, a)

    return rgba


def normalize_sprite(
    rgba: Image.Image,
    target_size: int,
    scale_bias: float = 1.0,
    dy_bias: int = 0,
) -> Image.Image:
    alpha = rgba.getchannel("A")
    bbox = alpha.point(lambda p: 255 if p > 16 else 0).getbbox()
    if not bbox:
        raise ValueError("Sprite became completely transparent after chroma keying")
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    pad = max(6, round(target_size * 0.06))
    max_dim = (target_size - pad * 2) * scale_bias
    hard_cap = target_size - 4
    scale = min(max_dim / cw, max_dim / ch, hard_cap / cw, hard_cap / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    oy = max(2, min(target_size - nh - 2, (target_size - nh) // 2 + dy_bias))
    out.paste(resized, (ox, oy), resized)
    return out


def build_contact_sheet(
    built_sheets: list[tuple[SheetSpec, Image.Image]],
) -> None:
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    margin = 16
    row_gap = 14
    col_gap = 10
    header_h = 22
    label_h = 18

    max_row_w = max(
        len(spec.frames) * spec.cell_size + (len(spec.frames) - 1) * col_gap
        for spec, _ in built_sheets
    )
    sheet_w = margin * 2 + max_row_w
    sheet_h = margin * 2 + sum(
        header_h + spec.cell_size + label_h + row_gap for spec, _ in built_sheets
    )

    canvas = Image.new("RGBA", (sheet_w, sheet_h), (19, 19, 22, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    y = margin
    for spec, strip in built_sheets:
        header = (
            f"{spec.sheet_id} ({spec.out_name}: {strip.width}x{strip.height}, "
            f"{len(spec.frames)} frames): "
            + " | ".join(f"{idx} {f.label}" for idx, f in enumerate(spec.frames))
        )
        draw.text((margin, y + 3), header, fill=(235, 226, 204, 255), font=font)
        y += header_h

        cell = spec.cell_size
        for idx, frame in enumerate(spec.frames):
            x = margin + idx * (cell + col_gap)
            # Dark ink arena swatch + cell border + faint crosshair
            draw.rectangle(
                [x, y, x + cell - 1, y + cell - 1],
                fill=(22, 23, 28, 255),
                outline=(45, 50, 64, 255),
                width=1,
            )
            cx = x + cell // 2
            cy = y + cell // 2
            draw.line([cx, y + 4, cx, y + cell - 5], fill=(38, 42, 54, 255), width=1)
            draw.line([x + 4, cy, x + cell - 5, cy], fill=(38, 42, 54, 255), width=1)

            tile = strip.crop((idx * cell, 0, (idx + 1) * cell, cell))
            canvas.paste(tile, (x, y), tile)
            draw.text(
                (x + 4, y + cell + 2),
                f"[{idx}] {frame.label}",
                fill=(166, 178, 198, 255),
                font=font,
            )

        y += cell + label_h + row_gap

    canvas.convert("RGB").save(PREVIEW_PATH, format="PNG", optimize=True)
    print(f"Saved preview contact sheet: {PREVIEW_PATH} ({sheet_w}x{sheet_h})")


def build_evolution_sheet(
    built_sheets: list[tuple[SheetSpec, Image.Image]],
) -> None:
    EVOLUTION_PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    stage_titles = {
        "player-orb": "Stage 1: Taichu Spirit Orb (player-orb.png, 384x128)",
        "player": "Stage 2: Daoist Disciple (player.png, 640x128)",
        "player-sword": "Stage 3: Sword Lord (player-sword.png, 512x128)",
        "player-immortal": "Stage 4: Celestial Sovereign (player-immortal.png, 512x128)",
    }
    evo_rows = [(s, im) for s, im in built_sheets if s.sheet_id in stage_titles]
    if not evo_rows:
        return

    margin = 16
    row_gap = 14
    col_gap = 10
    header_h = 22
    label_h = 18
    max_cols = max(len(s.frames) for s, _ in evo_rows) + 1  # +1 checkerboard check tile
    cell = 128
    sheet_w = margin * 2 + max_cols * cell + (max_cols - 1) * col_gap
    sheet_h = margin * 2 + len(evo_rows) * (header_h + cell + label_h + row_gap)

    canvas = Image.new("RGBA", (sheet_w, sheet_h), (19, 19, 22, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    y = margin
    for spec, strip in evo_rows:
        draw.text((margin, y + 3), stage_titles[spec.sheet_id], fill=(245, 220, 152, 255), font=font)
        y += header_h

        for idx, frame in enumerate(spec.frames):
            x = margin + idx * (cell + col_gap)
            draw.rectangle(
                [x, y, x + cell - 1, y + cell - 1],
                fill=(22, 24, 31, 255),
                outline=(52, 58, 74, 255),
                width=1,
            )
            tile = strip.crop((idx * cell, 0, (idx + 1) * cell, cell))
            canvas.paste(tile, (x, y), tile)
            draw.text((x + 4, y + cell + 2), f"[{idx}] {frame.label}", fill=(176, 186, 206, 255), font=font)

        # Extra checkerboard alpha check cell on idle_a
        cx = margin + len(spec.frames) * (cell + col_gap)
        for by in range(0, cell, 16):
            for bx in range(0, cell, 16):
                c = (54, 56, 62, 255) if ((bx // 16 + by // 16) % 2 == 0) else (34, 36, 42, 255)
                draw.rectangle([cx + bx, y + by, cx + bx + 15, y + by + 15], fill=c)
        tile0 = strip.crop((0, 0, cell, cell))
        canvas.paste(tile0, (cx, y), tile0)
        draw.text((cx + 4, y + cell + 2), "[alpha check]", fill=(140, 212, 182, 255), font=font)

        y += cell + label_h + row_gap

    canvas.convert("RGB").save(EVOLUTION_PREVIEW_PATH, format="PNG", optimize=True)
    print(f"Saved evolution contact sheet: {EVOLUTION_PREVIEW_PATH} ({sheet_w}x{sheet_h})")


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    built_sheets: list[tuple[SheetSpec, Image.Image]] = []

    for spec in SHEETS:
        cell = spec.cell_size
        strip = Image.new("RGBA", (cell * len(spec.frames), cell), (0, 0, 0, 0))
        for idx, frame in enumerate(spec.frames):
            raw_path = find_raw_file(frame.stem)
            with Image.open(raw_path) as im:
                keyed = key_and_defringe(im)
                norm = normalize_sprite(
                    keyed,
                    cell,
                    scale_bias=frame.scale_bias,
                    dy_bias=frame.dy_bias,
                )
            strip.paste(norm, (idx * cell, 0), norm)

        quant_rgba = strip.quantize(colors=224, method=Image.Quantize.FASTOCTREE).convert("RGBA")
        out_path = OUT_DIR / spec.out_name
        quant_rgba.save(out_path, format="PNG", optimize=True, compress_level=9)
        b = out_path.stat().st_size
        total_bytes += b
        built_sheets.append((spec, quant_rgba))
        print(
            f"{spec.out_name}: {quant_rgba.width}x{quant_rgba.height} "
            f"({len(spec.frames)} frames), {b / 1024:.1f} KB"
        )

    build_contact_sheet(built_sheets)
    build_evolution_sheet(built_sheets)
    print(f"Total sprites size: {total_bytes / 1024:.1f} KB ({len(SHEETS)} sheets)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
