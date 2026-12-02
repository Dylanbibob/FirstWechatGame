#!/usr/bin/env python3
"""Quantize runtime PNGs to indexed PNG-8 (with tRNS alpha) and re-compress share-card.jpg."""

from __future__ import annotations

import io
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "public" / "assets"
SHARE_CARD_PATH = ASSETS_DIR / "brand" / "share-card.jpg"


def optimize_png(path: Path, colors: int = 160) -> tuple[int, int, bool]:
    orig_bytes = path.stat().st_size
    with Image.open(path) as im:
        rgba = im.convert("RGBA")
        quant = rgba.quantize(
            colors=colors,
            method=Image.Quantize.FASTOCTREE,
            dither=Image.Dither.NONE,
        )
        buf = io.BytesIO()
        quant.save(buf, format="PNG", optimize=True, compress_level=9)

    new_data = buf.getvalue()
    new_bytes = len(new_data)
    if new_bytes < orig_bytes:
        path.write_bytes(new_data)
        return orig_bytes, new_bytes, True
    return orig_bytes, orig_bytes, False


def optimize_share_card(path: Path, quality: int = 78) -> tuple[int, int, bool]:
    orig_bytes = path.stat().st_size
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=quality, optimize=True, progressive=True)

    new_data = buf.getvalue()
    new_bytes = len(new_data)
    if new_bytes < orig_bytes:
        path.write_bytes(new_data)
        return orig_bytes, new_bytes, True
    return orig_bytes, orig_bytes, False


def main() -> int:
    total_before = 0
    total_after = 0

    png_paths = sorted(
        p for p in ASSETS_DIR.rglob("*.png") if p.name != "app-icon-512.png"
    )
    for path in png_paths:
        before, after, updated = optimize_png(path)
        total_before += before
        total_after += after
        rel = path.relative_to(ROOT).as_posix()
        status = "saved" if updated else "kept "
        print(
            f"[{status}] {rel:46s} "
            f"{before / 1024:7.2f} KB -> {after / 1024:7.2f} KB "
            f"(-{(before - after) / 1024:6.2f} KB)"
        )

    if SHARE_CARD_PATH.is_file():
        before, after, updated = optimize_share_card(SHARE_CARD_PATH)
        total_before += before
        total_after += after
        rel = SHARE_CARD_PATH.relative_to(ROOT).as_posix()
        status = "saved" if updated else "kept "
        print(
            f"[{status}] {rel:46s} "
            f"{before / 1024:7.2f} KB -> {after / 1024:7.2f} KB "
            f"(-{(before - after) / 1024:6.2f} KB)"
        )

    saved_bytes = total_before - total_after
    print(
        f"Total runtime assets optimized: "
        f"{total_before / 1024:.2f} KB -> {total_after / 1024:.2f} KB "
        f"(saved {saved_bytes / 1024:.2f} KB)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
