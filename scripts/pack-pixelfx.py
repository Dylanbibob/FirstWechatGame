from __future__ import annotations

import json
import shutil
from dataclasses import dataclass
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC_OUT = Path(
    r"C:\Users\dingy\.gemini\antigravity-cli\brain\5c2d4868-a707-406b-9463-6459a2a0d944\scratch\pixelfx_out"
)
ATLAS_PATH = ROOT / "public" / "assets" / "ui" / "vfx-heroes.png"
PREVIEW_PATH = ROOT / "docs" / "previews" / "vfx-heroes-sheet.png"
BRAIN_PREVIEW_PATH = Path(
    r"C:\Users\dingy\.gemini\antigravity-cli\brain\5c2d4868-a707-406b-9463-6459a2a0d944\vfx_heroes_preview.png"
)

CELL = 96
COLS = 8


@dataclass(frozen=True)
class VfxRowSpec:
    row: int
    key: str
    effect_path: str
    frame_indices: tuple[int, ...]
    tint_rgb: tuple[int, int, int] | None  # None preserves original pixelfx palette; RGB tints luminance ramp
    anchor: str  # "center" | "left" (left-anchored directional cone like fire-breath)


SPECS: tuple[VfxRowSpec, ...] = (
    VfxRowSpec(
        row=0,
        key="mana_burst",
        effect_path="arcane/mana-burst",
        frame_indices=(1, 2, 4, 5, 6, 8, 10, 12),
        tint_rgb=(255, 214, 92),  # Warm golden-xianxia burst for Cultivator / Golden nova
        anchor="center",
    ),
    VfxRowSpec(
        row=1,
        key="crit_hit",
        effect_path="impacts/crit-hit",
        frame_indices=(0, 1, 1, 2, 2, 3, 4, 5),
        tint_rgb=None,  # Keep crisp original white/gold/red comic crit burst
        anchor="center",
    ),
    VfxRowSpec(
        row=2,
        key="plasma_explosion",
        effect_path="explosions/plasma-explosion",
        frame_indices=(0, 1, 2, 3, 4, 5, 6, 7),
        tint_rgb=(82, 232, 255),  # Cyan-white Ma Tela orbital / Starship EMP
        anchor="center",
    ),
    VfxRowSpec(
        row=3,
        key="fire_breath",
        effect_path="fire/fire-breath",
        frame_indices=(0, 2, 4, 6, 8, 10, 12, 14),
        tint_rgb=None,  # Golden-amber-red 75deg cone for Te Youpu megaphone wave
        anchor="left",
    ),
    VfxRowSpec(
        row=4,
        key="whirlpool",
        effect_path="water/whirlpool",
        frame_indices=(0, 4, 8, 12, 16, 20, 24, 28),
        tint_rgb=(255, 178, 86),  # Warm onsen orange-gold swirl for Kapibula puddles
        anchor="center",
    ),
    VfxRowSpec(
        row=5,
        key="heal_aoe",
        effect_path="holy/heal-aoe",
        frame_indices=(3, 5, 7, 9, 12, 15, 19, 23),
        tint_rgb=None,  # Clean jade-emerald heal ring for Kapibula heal + Spring absorb
        anchor="center",
    ),
    VfxRowSpec(
        row=6,
        key="heavy_cleave",
        effect_path="melee/heavy-cleave",
        frame_indices=(1, 2, 3, 4, 5, 7, 9, 12),
        tint_rgb=(72, 255, 138),  # Neon terminal green for Ma Nong Jun kill -9 slice
        anchor="center",
    ),
)


def recolor_preserving_core(rgba: Image.Image, target_rgb: tuple[int, int, int]) -> Image.Image:
    arr = np.array(rgba, dtype=np.float32)
    rgb = arr[:, :, :3]
    alpha = arr[:, :, 3]
    # Luminance normalized 0..1
    lum = (0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]) / 255.0
    # Push bright core (>0.82) toward pure crisp white highlight
    core = np.clip((lum - 0.80) / 0.20, 0.0, 1.0)
    tr, tg, tb = target_rgb
    boost = np.clip(lum * 1.35, 0.0, 1.0)
    out_r = boost * tr * (1.0 - core) + 255.0 * core
    out_g = boost * tg * (1.0 - core) + 255.0 * core
    out_b = boost * tb * (1.0 - core) + 255.0 * core
    arr[:, :, 0] = np.clip(out_r, 0, 255)
    arr[:, :, 1] = np.clip(out_g, 0, 255)
    arr[:, :, 2] = np.clip(out_b, 0, 255)
    arr[:, :, 3] = alpha
    return Image.fromarray(arr.astype(np.uint8), "RGBA")


def load_effect_frames(spec: VfxRowSpec) -> list[Image.Image]:
    name = spec.effect_path.split("/")[-1]
    base_dir = SRC_OUT / Path(spec.effect_path)
    sheet = Image.open(base_dir / f"{name}.png").convert("RGBA")
    meta = json.loads((base_dir / f"{name}.json").read_text(encoding="utf-8"))
    frame_defs = meta["frames"]
    frames: list[Image.Image] = []
    for idx in spec.frame_indices:
        rect = frame_defs[idx]["frame"]
        f_img = sheet.crop(
            (rect["x"], rect["y"], rect["x"] + rect["w"], rect["y"] + rect["h"])
        )
        if spec.tint_rgb is not None:
            f_img = recolor_preserving_core(f_img, spec.tint_rgb)
        frames.append(f_img)
    return frames


def pack_atlas() -> None:
    rows = len(SPECS)
    atlas = Image.new("RGBA", (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    preview = Image.new("RGB", (COLS * CELL + 180, rows * CELL + 24), (19, 21, 28))
    draw = ImageDraw.Draw(preview)
    font = ImageFont.load_default()

    for spec in SPECS:
        frames = load_effect_frames(spec)
        # Union bounding box across all 8 selected frames for rock-solid zero-jitter playback
        ux0, uy0, ux1, uy1 = 9999, 9999, 0, 0
        for f in frames:
            bb = f.getchannel("A").point(lambda p: 255 if p > 8 else 0).getbbox()
            if bb:
                ux0 = min(ux0, bb[0])
                uy0 = min(uy0, bb[1])
                ux1 = max(ux1, bb[2])
                uy1 = max(uy1, bb[3])
        if ux1 <= ux0 or uy1 <= uy0:
            raise RuntimeError(f"Empty bbox for {spec.effect_path}")

        bw = ux1 - ux0
        bh = uy1 - uy0
        target_span = CELL - 6
        scale = min(target_span / bw, target_span / bh)
        nw = max(1, round(bw * scale))
        nh = max(1, round(bh * scale))

        y_off = spec.row * CELL
        draw.text((8, 12 + y_off + CELL // 2 - 6), f"r{spec.row} {spec.key}", fill=(235, 226, 204), font=font)

        for col, f in enumerate(frames):
            cropped = f.crop((ux0, uy0, ux1, uy1))
            resized = cropped.resize((nw, nh), Image.Resampling.NEAREST)
            cell_img = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
            ox = 3 if spec.anchor == "left" else (CELL - nw) // 2
            oy = (CELL - nh) // 2
            cell_img.paste(resized, (ox, oy), resized)
            atlas.paste(cell_img, (col * CELL, y_off), cell_img)

            px = 170 + col * CELL
            py = 12 + y_off
            draw.rectangle([px, py, px + CELL - 1, py + CELL - 1], fill=(24, 26, 34), outline=(45, 50, 64))
            preview.paste(cell_img, (px, py), cell_img)

    ATLAS_PATH.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(ATLAS_PATH, format="PNG", optimize=True)
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    preview.save(PREVIEW_PATH, format="PNG", optimize=True)
    BRAIN_PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(PREVIEW_PATH, BRAIN_PREVIEW_PATH)
    print(f"Packed Pixel FX atlas: {ATLAS_PATH} ({atlas.width}x{atlas.height})")


if __name__ == "__main__":
    pack_atlas()
