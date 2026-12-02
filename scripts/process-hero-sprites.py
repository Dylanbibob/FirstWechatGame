from __future__ import annotations

import shutil
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets-raw" / "heroes"
OUT_DIR = ROOT / "public" / "assets" / "sprites"
PREVIEW_PATH = ROOT / "docs" / "previews" / "heroes-v1-sheet.png"
BRAIN_PREVIEW_PATH = Path(
    r"C:\Users\dingy\.gemini\antigravity-cli\brain\5c2d4868-a707-406b-9463-6459a2a0d944\heroes_v1_preview.png"
)

CELL_SIZE = 128
FRAME_LABELS = ("0 idle", "1 move", "2 charge", "3 burst")


@dataclass(frozen=True)
class HeroSpriteSpec:
    hero_id: str
    title: str
    key_mode: str  # "green" | "magenta"


SPECS: tuple[HeroSpriteSpec, ...] = (
    HeroSpriteSpec("teyoupu", "Te Youpu (Wall Tycoon)", "magenta"),
    HeroSpriteSpec("matela", "Ma Tela (Starship Maniac)", "magenta"),
    HeroSpriteSpec("kapibula", "Kapibula (Chill Capybara)", "magenta"),
    HeroSpriteSpec("facai", "Fa Cai Jun (Mahjong God)", "magenta"),
    HeroSpriteSpec("manong", "Ma Nong Jun (Bug Summoner)", "magenta"),
)


def find_raw_path(hero_id: str) -> Path:
    stem = f"hero-{hero_id}-raw"
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = RAW_DIR / f"{stem}{ext}"
        if p.exists():
            return p
    raise FileNotFoundError(f"Missing raw image for {stem} in {RAW_DIR}")


def sample_corner_bg(pixels, w: int, h: int) -> tuple[int, int, int]:
    rs: list[int] = []
    gs: list[int] = []
    bs: list[int] = []
    patch = min(10, w // 8, h // 8)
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


def process_hero(spec: HeroSpriteSpec) -> Image.Image:
    raw_path = find_raw_path(spec.hero_id)
    src = Image.open(raw_path).convert("RGBA")
    w, h = src.size
    hw, hh = w // 2, h // 2
    # Trim a 1.5% inner safety inset on quadrant centerlines so any generator divider hairlines vanish cleanly
    inset = max(6, round(min(w, h) * 0.015))
    quadrants = (
        (0, 0, hw - inset, hh - inset),
        (hw + inset, 0, w, hh - inset),
        (0, hh + inset, hw - inset, h),
        (hw + inset, hh + inset, w, h),
    )

    strip = Image.new("RGBA", (CELL_SIZE * 4, CELL_SIZE), (0, 0, 0, 0))
    for idx, box in enumerate(quadrants):
        cell_raw = src.crop(box)
        keyed = key_and_defringe(cell_raw, spec.key_mode)
        norm = normalize_cell(keyed, CELL_SIZE)
        strip.paste(norm, (idx * CELL_SIZE, 0), norm)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"hero-{spec.hero_id}.png"
    strip.save(out_path, format="PNG", optimize=True)
    print(f"Saved {out_path} ({strip.width}x{strip.height}) from {raw_path.name}")
    return strip


def build_contact_sheet(built: list[tuple[HeroSpriteSpec, Image.Image]]) -> None:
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
        header = f"hero-{spec.hero_id}.png | {spec.title} | key={spec.key_mode} | {strip.width}x{strip.height}"
        draw.text((margin, y + 3), header, fill=(235, 226, 204, 255), font=font)
        y += header_h

        for idx, label in enumerate(FRAME_LABELS):
            x = margin + idx * (CELL_SIZE + col_gap)
            draw.rectangle(
                [x, y, x + CELL_SIZE - 1, y + CELL_SIZE - 1],
                fill=(24, 26, 34, 255),
                outline=(52, 58, 74, 255),
                width=1,
            )
            cx = x + CELL_SIZE // 2
            cy = y + CELL_SIZE // 2
            draw.line([cx, y + 4, cx, y + CELL_SIZE - 5], fill=(40, 46, 60, 255), width=1)
            draw.line([x + 4, cy, x + CELL_SIZE - 5, cy], fill=(40, 46, 60, 255), width=1)
            tile = strip.crop((idx * CELL_SIZE, 0, (idx + 1) * CELL_SIZE, CELL_SIZE))
            canvas.paste(tile, (x, y), tile)
            draw.text((x + 4, y + CELL_SIZE + 2), label, fill=(166, 178, 198, 255), font=font)

        y += CELL_SIZE + label_h + row_gap

    rgb = canvas.convert("RGB")
    rgb.save(PREVIEW_PATH, format="PNG", optimize=True)
    BRAIN_PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(PREVIEW_PATH, BRAIN_PREVIEW_PATH)
    print(f"Saved preview contact sheet: {PREVIEW_PATH} and {BRAIN_PREVIEW_PATH}")


def main() -> None:
    built: list[tuple[HeroSpriteSpec, Image.Image]] = []
    for spec in SPECS:
        strip = process_hero(spec)
        built.append((spec, strip))
    build_contact_sheet(built)


if __name__ == "__main__":
    main()
