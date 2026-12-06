# Raster, sprite, tile, background, and UI pipeline

Use this reference for production 2D art and raster textures. Generated output is source material;
dimensions, grids, alpha, anchors, and import settings remain deterministic engineering concerns.

## Sprites and animation

1. Approve one idle/neutral seed at the final view and approximate game scale.
2. Lock canvas size, baseline/ground point, facing, palette, outline, proportions, and costume.
3. For a short animation, request the whole action as one strip or sheet referenced to the seed.
   Independent frame requests drift more. Treat the returned grid as a candidate, not exact data.
4. Slice and normalize frames with one shared scale and one shared anchor—usually bottom-center.
5. If frame 1 must equal a shipped idle pose, restore the exact seed after slicing.
6. Preview as a contact sheet and in motion. Check volume, foot sliding, silhouette, and cadence.

For true pixel art, enforce a real pixel grid after generation. Remove blended pseudo-pixels,
single-pixel noise, excess colors, banding, and inconsistent clusters. Resize only with
nearest-neighbor unless a deliberate preprocessing pass says otherwise.

## Tiles and repeatable textures

- Define tile dimensions and neighbor rules before creating art.
- Produce a base, transitions, corners, isolated pieces, and decoration as one visual family.
- Keep gameplay edges and collision meaning legible; decorative shadows must not imply false walls.
- Test seamless materials in a 3×3 repeat at full size and at minified camera scale.
- Inspect terrain combinations in the engine's autotile/terrain system, not only in a sheet.
- Keep padding/extrusion compatible with the engine/atlas tool to prevent texture bleeding.

## Backgrounds and parallax

- Split sky, far, mid, near, and foreground layers according to intended parallax speed.
- Avoid unique landmarks near horizontal seams when layers must scroll/repeat.
- Preserve a low-contrast playfield behind characters and projectiles.
- Keep focal detail away from HUD safe areas and critical navigation silhouettes.
- Export layers independently with overlap so camera movement cannot expose gaps.

## UI art and icons

- Keep labels, numbers, dynamic copy, focus state, and accessibility text code-native.
- Generate or draw ornament, frames, portraits, and texture—not rasterized functional text.
- Prefer one established icon family. Simple geometric symbols should usually be SVG/vector.
- Provide normal, hover/focus, pressed, disabled, selected, and warning states when art changes.
- Design scalable panels as 9-slice/nine-patch assets; verify corners and borders at several sizes.

## Chroma-Keying, 2x2 Sheet Slicing & Windows QA

- **Collision-free chroma keys**: Use flat solid pure magenta (`#FF00FF`) instead of chroma green (`#00FF00`) whenever a character carries green props, emerald/jade items, foliage, or neon-green VFX.
- **2×2 grid slicing inset**: Use a minimal `2px` quadrant inset on clean borderless sheets so wide splashes and auras are not clipped; increase to ~`1.5%` inset only when a raw sheet contains generator crosshair divider lines. Visually inspect the compiled contact sheet before wiring assets into runtime code.
- **Swarm coordinator `image-generator` handoff**: Swarm workers do not expose `invoke_subagent`/`image-generator`. Have the coordinator generate 2×2 `#FF00FF` sheets in batches of at most 6–7 concurrent calls (avoiding `HTTP 503` spikes), visually inspect and copy the returned `.jpg` files into each worker's `assets-raw/` folder, and ensure processing scripts accept `.jpg`/`.png`/`.webp`.
- **Enclosed-pocket keying & PNG-8 budget**: Border flood-fill alone misses interior magenta holes (mesh chairs, wing struts, floating rune rings). Run enclosed-pocket cleanup (gating subjects that legitimately contain purple highlights separately), 2-pass spill defringe, and Pillow `FASTOCTREE` 160-color PNG-8 quantization (`Dither.NONE`) before contact-sheet verification.
- **Windows PowerShell CLI QA**: PowerShell does not expand globs like `hero-*.png` for Python tools; pass explicit file paths to `asset_report.py`.

## Procedural VFX Atlas Packing (`pixelfx`)

- **Export clean actor-free strips**: Render MIT-licensed effects from `patch-gg/pixelfx` with `node tools/render.mjs <category/effect> --bg none --no-actor --sheet --fps 10` so strips carry pure alpha and Aseprite JSON frame bounds.
- **Zero-jitter union bbox normalization**: Compute one shared union alpha bounding box across all selected frames of an effect before resizing (`NEAREST` resampling) into uniform cells (e.g., `96x96`), preventing frame-to-frame center drift; use left-edge anchoring (`anchor="left"`) for directional jets/cones (`fire/fire-breath`) so runtime rotation pivots cleanly around the caster origin.
- **Recolor & document provenance**: Preserve crisp bright cores during luminance-ramp tinting, quantize the packed atlas to PNG-8 (`optimize-assets.py`), visually inspect the preview contact sheet, and record attribution in `docs/ATTRIBUTION-pixelfx.md`.

## Import checkpoints

**Godot 4.7:** 2D filtering and repeat are not import options. Set
`rendering/textures/canvas_textures/default_texture_filter` to Nearest for a pixel-art project (or
`texture_filter` on one `CanvasItem` subtree), and enable `rendering/2d/snap/snap_2d_transforms_to_pixel`
when sprites shimmer while moving. Enable the `mipmaps/generate` import option only for non-pixel
textures that shrink substantially; set `texture_repeat` (or the 3D material's repeat) only for
textures designed to tile. Verify `Sprite2D`, `TileSet`, atlas regions, and animation frames in the
editor.

**Unity 6.3 LTS:** set Texture Type to Sprite (2D and UI), choose Single/Multiple correctly, set a
consistent Pixels Per Unit, filter mode, compression, mipmaps, mesh type, and sprite slicing.
Disable Read/Write unless runtime pixel access is actually required because it adds memory cost.

**Phaser/PixiJS/web:** keep atlas metadata and image filenames stable; use nearest sampling and
integer camera scaling for pixel art; prevent browser/CSS resizing from introducing blur; inspect
texture bleeding under the real renderer.

## Primary documentation

- [Godot 4.7 Image](https://docs.godotengine.org/en/4.7/classes/class_image.html)
- [Godot 4.7 Texture2D](https://docs.godotengine.org/en/4.7/classes/class_texture2d.html)
- [Unity 6.3 sprite import settings](https://docs.unity3d.com/6000.3/Documentation/Manual/texture-type-sprite.html)
- [Phaser asset concepts](https://docs.phaser.io/phaser/concepts/loader)
- [PixiJS Assets guide](https://pixijs.com/8.x/guides/components/assets)
