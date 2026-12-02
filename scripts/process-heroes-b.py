#!/usr/bin/env python3
"""Key, normalize, PNG-8 quantize, and preview-sheet builder for Crossover Hero S2-S4 strips (Batch B).

Targets 9 evolution strips (512x128, 4 frames x 128x128: 0 idle, 1 move, 2 charge, 3 burst):
  - hero-kapibula-s2.png, hero-kapibula-s3.png, hero-kapibula-s4.png
  - hero-facai-s2.png, hero-facai-s3.png, hero-facai-s4.png
  - hero-manong-s2.png, hero-manong-s3.png, hero-manong-s4.png

Raw inputs are expected at:
  assets-raw/heroes/hero-<hero_id>-s<stage>-raw.{png,jpg,jpeg,webp}
as 2x2 grids on a solid #FF00FF magenta chroma background (no fake checkerboard).
"""

from __future__ import annotations

import argparse
import io
import json
import shutil
from collections import deque
from dataclasses import asdict, dataclass
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets-raw" / "heroes"
OUT_DIR = ROOT / "public" / "assets" / "sprites"
PREVIEW_PATH = ROOT / "docs" / "previews" / "heroes-b-sheet.png"
BRAIN_PREVIEW_PATH = Path(
    r"C:\Users\dingy\.gemini\antigravity-cli\brain\961d54f4-d374-4c45-a1c8-893fbd84bcfd\heroes_b_preview.png"
)

CELL_SIZE = 128
MAX_FILE_BYTES = 28 * 1024
QUANTIZE_COLORS = 160
FRAME_LABELS = ("0 idle", "1 move", "2 charge", "3 burst")

STYLE_LOCKS = (
    "2.3-head grounded mature comic-caricature 2D game sprite style, crisp dark #0c0c10 ink "
    "outlines, sharp 2-tone cel shading, right-facing 3/4 overhead arcade angle, solid flat "
    "#FF00FF pure magenta background, 2x2 grid of 4 distinct frames (top-left idle, top-right "
    "move, bottom-left charge, bottom-right burst), NO text, NO labels, NO checkerboard, "
    "NO player.png reference, NO Guofeng/xianxia robes."
)


@dataclass(frozen=True)
class HeroEvoSpec:
    hero_id: str
    stage: int
    cn_title: str
    ascii_title: str
    seed_sprite: str
    key_mode: str
    visual_spec: str

    @property
    def output_name(self) -> str:
        return f"hero-{self.hero_id}-s{self.stage}.png"

    @property
    def raw_stem(self) -> str:
        return f"hero-{self.hero_id}-s{self.stage}-raw"


SPECS: tuple[HeroEvoSpec, ...] = (
    HeroEvoSpec(
        hero_id="kapibula",
        stage=2,
        cn_title="顶橘汤客",
        ascii_title="Tangerine Spa Patron",
        seed_sprite="public/assets/sprites/hero-kapibula.png",
        key_mode="magenta",
        visual_spec=(
            "Chill brown capybara bathhouse patron matching S1 proportions and deadpan sleepy eyes; "
            "twin stacked orange tangerines balanced on head, white bathhouse wrap towel around torso, "
            "blue-striped slippers, carrying a steaming bamboo bath pail; F0 calm idle holding pail, "
            "F1 waddling forward with steam trail, F2 meditating with steaming pail aura, F3 splashing "
            "hot orange-water burst forward."
        ),
    ),
    HeroEvoSpec(
        hero_id="kapibula",
        stage=3,
        cn_title="温泉住持",
        ascii_title="Onsen Abbot",
        seed_sprite="public/assets/sprites/hero-kapibula.png",
        key_mode="magenta",
        visual_spec=(
            "Chill brown capybara onsen master matching S1 proportions; 3-tier citrus tangerine pyramid "
            "on head, cool amber-tinted round bath shades, white spa towel drape, holding wooden onsen "
            "ladle with swirling warm steam ring; F0 ladle idle, F1 brisk spa stride, F2 lotus zen "
            "charge inside steam ring, F3 sweeping hot-spring ladle splash."
        ),
    ),
    HeroEvoSpec(
        hero_id="kapibula",
        stage=4,
        cn_title="万佛大橘仙",
        ascii_title="Bathhouse Zen King",
        seed_sprite="public/assets/sprites/hero-kapibula.png",
        key_mode="magenta",
        visual_spec=(
            "Comic bathhouse zen king capybara sitting inside a hovering luxury cedar soaking tub, "
            "halo of orbiting floating orange tangerines and warm spa steam plumes, wearing spa towel "
            "and cool shades (comic bathhouse sovereign, NO xianxia robe); F0 serene tub float, "
            "F1 tub surfing splash, F2 glowing tangerine halo meditation, F3 golden steam-wave eruption."
        ),
    ),
    HeroEvoSpec(
        hero_id="facai",
        stage=2,
        cn_title="茶馆雀霸",
        ascii_title="Teahouse Tile Boss",
        seed_sprite="public/assets/sprites/hero-facai.png",
        key_mode="magenta",
        visual_spec=(
            "Middle-aged balding uncle with slight belly and wide cheeky grin matching S1 face/body; "
            "flashy floral silk Hawaiian resort shirt over white undershirt, shorts and sandals, jade "
            "thumb ring, floating stacked green-gold Mahjong wall tiles; F0 smug tile fan idle, "
            "F1 brisk strut with rattling tiles, F2 double-hand tile-wall charge, F3 slamming glowing "
            "Mahjong wall forward."
        ),
    ),
    HeroEvoSpec(
        hero_id="facai",
        stage=3,
        cn_title="赌城雀圣",
        ascii_title="Casino Tile Saint",
        seed_sprite="public/assets/sprites/hero-facai.png",
        key_mode="magenta",
        visual_spec=(
            "Middle-aged uncle matching S1 face and receding hairline, upgraded into emerald casino "
            "tuxedo vest over crisp white shirt with rolled sleeves and gold-framed sunglasses; fanning "
            "luminous green-red-white Mahjong tiles and floating golden dice; F0 cool dice-toss idle, "
            "F1 confident casino dash, F2 levitating luminous tile arc charge, F3 explosive golden-dice "
            "and tile-fan burst."
        ),
    ),
    HeroEvoSpec(
        hero_id="facai",
        stage=4,
        cn_title="天胡财神",
        ascii_title="God of Gamblers",
        seed_sprite="public/assets/sprites/hero-facai.png",
        key_mode="magenta",
        visual_spec=(
            "Middle-aged uncle matching S1 face, dressed in neon-gold Hong Kong gambling-god luxury "
            "tailored trench coat draped over shoulders and tuxedo vest (comic casino king, NO "
            "traditional xianxia robe); orbiting radiant Mahjong tile crown and spinning gold casino "
            "chips; F0 boss arms-crossed smirk, F1 floating chip-glide dash, F2 radiant tile-crown "
            "jackpot charge, F3 dazzling gold-chip and Mahjong burst."
        ),
    ),
    HeroEvoSpec(
        hero_id="manong",
        stage=2,
        cn_title="全栈通宵侠",
        ascii_title="Fullstack All-Nighter",
        seed_sprite="public/assets/sprites/hero-manong.png",
        key_mode="magenta",
        visual_spec=(
            "Tired 38-year-old software engineer with receding hairline, thick dark glasses, and dark "
            "eye bags matching S1 face; open dark zip hoodie over blue plaid shirt, jeans, lanyard, "
            "energy drink cans clipped at belt, wielding glowing RGB mechanical keyboard with floating "
            "green terminal code windows; F0 hunched typing idle, F1 caffeine-fueled sprint, F2 RGB "
            "keyboard overclock charge, F3 green code-wave slam."
        ),
    ),
    HeroEvoSpec(
        hero_id="manong",
        stage=3,
        cn_title="架构头发仙",
        ascii_title="Architect Hair Sage",
        seed_sprite="public/assets/sprites/hero-manong.png",
        key_mode="magenta",
        visual_spec=(
            "Tired programmer matching S1 receding hairline and face, riding a hovering ergonomic mesh "
            "office chair rig with glowing cyan-green thrusters, neon AR visor over glasses, compact "
            "blinking server-rack backpack, and floating glowing matrix code cube; F0 chair hover idle, "
            "F1 high-speed chair lean forward, F2 spinning code-cube compile charge, F3 matrix laser "
            "burst from cube."
        ),
    ),
    HeroEvoSpec(
        hero_id="manong",
        stage=4,
        cn_title="赛博造物主",
        ascii_title="Cyber Creator",
        seed_sprite="public/assets/sprites/hero-manong.png",
        key_mode="magenta",
        visual_spec=(
            "Veteran programmer matching S1 receding hairline and glasses, wearing sleek dark-cyan "
            "cyberpunk techwear coat over plaid shirt, glowing matrix visor, and holographic terminal "
            "code wings behind shoulders with floating green command shards (comic techwear caricature, "
            "NO xianxia robe); F0 hovering command idle, F1 winged cyber dash, F2 dual-wing terminal "
            "overload charge, F3 full-wingspan emerald shockwave burst."
        ),
    ),
)


def find_raw_path(spec: HeroEvoSpec) -> Path:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = RAW_DIR / f"{spec.raw_stem}{ext}"
        if p.exists():
            return p
    raise FileNotFoundError(f"Missing raw image for {spec.raw_stem} in {RAW_DIR}")


def sample_corner_bg(pixels, w: int, h: int) -> tuple[int, int, int]:
    rs: list[int] = []
    gs: list[int] = []
    bs: list[int] = []
    patch = max(2, min(10, w // 8, h // 8))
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
                continue
            r, g, b, a = px[x, y]
            if is_bg_pixel(r, g, b, bg, key_mode, strict=True):
                px[x, y] = (0, 0, 0, 0)
                continue
            if key_mode == "magenta":
                mag = min(r, b) - g
                if mag <= 12:
                    continue
                # 1) Warm golden/orange glow over magenta (e.g. facai-s4 gold ring glow): neutralize blue bleed
                if r - b > 32 and g >= 115:
                    new_b = min(b, int(g * 0.72))
                    px[x, y] = (r, g, new_b, a)
                # 2) Bright translucent white steam over magenta (e.g. kapibula-s2 bucket steam):
                #    un-premultiply pink cast into clean warm-ivory steam with soft alpha
                elif r > 198 and b > 175 and g >= 120:
                    steam_a = max(40, min(235, int(255 * (g - 85) / 145)))
                    ivory = min(255, int((r + b) * 0.49))
                    px[x, y] = (
                        min(255, ivory + 6),
                        min(255, ivory + 2),
                        max(0, ivory - 8),
                        steam_a,
                    )
                # 3) Enclosed magenta pockets (mesh chair holes, wing/arm gaps, purple hologram backdrop)
                elif mag > 16 and max(r, b) < 225:
                    px[x, y] = (0, 0, 0, 0)
                elif mag > 26:
                    px[x, y] = (0, 0, 0, 0)
                else:
                    # Mild magenta fringe inside semi-transparent edges (e.g. AR visor / steam edges)
                    cap = max(g, int((r + b) * 0.35))
                    px[x, y] = (min(r, cap), g, min(b, cap), a)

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
                if spill > 6:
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
                new_a = 0 if spill > 26 else max(0, min(a, int(255 * (1 - spill / 30))))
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


def quantize_png8(rgba: Image.Image, colors: int = QUANTIZE_COLORS) -> bytes:
    quant = rgba.quantize(
        colors=colors,
        method=Image.Quantize.FASTOCTREE,
        dither=Image.Dither.NONE,
    )
    buf = io.BytesIO()
    quant.save(buf, format="PNG", optimize=True, compress_level=9)
    return buf.getvalue()


def process_hero(spec: HeroEvoSpec) -> tuple[Image.Image, int]:
    raw_path = find_raw_path(spec)
    src = Image.open(raw_path).convert("RGBA")
    w, h = src.size
    hw, hh = w // 2, h // 2
    inset = 2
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
    out_path = OUT_DIR / spec.output_name
    png_bytes = quantize_png8(strip, QUANTIZE_COLORS)
    if len(png_bytes) > MAX_FILE_BYTES:
        raise ValueError(
            f"{spec.output_name} exceeds {MAX_FILE_BYTES} bytes ({len(png_bytes)} bytes)"
        )
    out_path.write_bytes(png_bytes)
    print(
        f"Saved {out_path} ({strip.width}x{strip.height}, {len(png_bytes) / 1024:.2f} KB) "
        f"from {raw_path.name}"
    )
    return strip, len(png_bytes)


def build_contact_sheet(built: list[tuple[HeroEvoSpec, Image.Image, int]]) -> None:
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
    for spec, strip, size_bytes in built:
        header = (
            f"{spec.output_name} | S{spec.stage} {spec.ascii_title} | "
            f"{strip.width}x{strip.height} | {size_bytes / 1024:.1f} KB"
        )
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


def dump_prompts() -> None:
    payload = [
        {
            **asdict(spec),
            "output_name": spec.output_name,
            "raw_stem": spec.raw_stem,
            "full_prompt": f"{spec.visual_spec} {STYLE_LOCKS}",
        }
        for spec in SPECS
    ]
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def main() -> int:
    parser = argparse.ArgumentParser(description="Process Batch B hero S2-S4 sprite sheets.")
    parser.add_argument(
        "--dump-prompts",
        action="store_true",
        help="Print structured image-generator prompt specs as JSON and exit.",
    )
    parser.add_argument(
        "--check-raw",
        action="store_true",
        help="Verify whether all 9 raw sheets exist in assets-raw/heroes without failing early.",
    )
    args = parser.parse_args()

    if args.dump_prompts:
        dump_prompts()
        return 0

    if args.check_raw:
        missing = []
        for spec in SPECS:
            try:
                p = find_raw_path(spec)
                print(f"[OK] {spec.output_name} <- {p.name}")
            except FileNotFoundError:
                missing.append(spec.raw_stem)
                print(f"[MISSING] {spec.output_name} <- {spec.raw_stem}.png")
        return 1 if missing else 0

    built: list[tuple[HeroEvoSpec, Image.Image, int]] = []
    for spec in SPECS:
        strip, size_bytes = process_hero(spec)
        built.append((spec, strip, size_bytes))
    build_contact_sheet(built)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
