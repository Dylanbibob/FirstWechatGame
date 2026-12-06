# Repository Guide & Sakurai Design Workflow (`FirstWechatGame`)

## Project Overview
- **Title**: 《灵阵破煞》 (*Lingzhen Posha*)
- **Target**: Production-ready WeChat Mini Game (Light IAA, clean-room original TypeScript + Native Canvas 2D + Procedural Guofeng Web Audio)
- **Inspirations**:
  - Gameplay kernel decomposed from `Meritous` (referenced in `bobeff/open-source-games`): hold-drag to expand a Qi resonance ring, release to detonate, erase bullets, and trigger domino chain blasts.
  - Design, game feel, and polish methodology governed by `.agents/skills/sakurai/SKILL.md` (from `kociden/sakurai-skill`) + `.agents/skills/sakurai/references/wechat-minigame.md`.

## Directory Layout
- `.agents/skills/sakurai/` — Local Sakurai design skill & WeChat addendum
- `.agents/skills/create-game-assets/` — Art-direction brief, asset manifest, and Pillow raster QA pipeline (from `gamedev-skills/awesome-gamedev-agent-skills`, paired with built-in `image-generator` while keeping WeChat package `< 4MB`)
- `docs/` — GDD, Sakurai audit logs, and WeChat launch checklist
- `src/config/` — Externalized tunable gameplay parameters (`params.ts`, `skills.ts`, `metaUpgrades.ts`, `chapters.ts`)
- `src/platform/` — Browser & WeChat platform abstraction (`PlatformAdapter`)
- `src/audio/` — Procedural pentatonic Guofeng Web Audio synthesizer
- `src/game/` — Pure DOM-free game simulation, wave director, boss AI, Canvas 2D renderers, save storage
- `src/entries/` — Dual entrypoints (`browser.ts`, `wechat.ts`)
- `wechat-template/` — WeChat Mini Game manifest, project config, and `openDataContext/`
- `scripts/` — Cross-platform Node build (`build-wechat.mjs`) & DOM-less WeChat sandbox smoke test (`smoke-wechat.mjs`)

## Commands
- `npm run dev` — Start Vite browser hot-reload dev server (append `?debug=1` for live tuning HUD)
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `npm test` — Run Vitest simulation & progression tests
- `npm run build` — Build browser production bundle (`dist/browser/`)
- `npm run build:wechat` — Build self-contained WeChat Mini Game folder (`dist/wechat/`, asserts `< 4MB`)
- `npm run smoke:wechat` — Execute `dist/wechat/game.js` in a DOM-less mocked `wx` Node sandbox

## Mandatory Sakurai Review Gates
Before marking any milestone complete, review the work against `.agents/skills/sakurai/SKILL.md` and `references/wechat-minigame.md`:
1. **Gate 1 (Design & GDD)**: Risk-reward loop clarity, distinct enemy silhouettes, immediate playable onboarding, non-predatory IAA.
2. **Gate 2 (Core Feel & Combat)**: Hit-stop + freeze vibration, input buffering, charge sweet-spot feedback, 3-stage explosion, directional screen shake, priority-tiered audio.
3. **Gate 3 (Boss, Progression & Polish)**: Boss stagger/counterplay, 3-choice roguelite synergies, sub-0.3s retry flow, WeChat capsule safe area, `game.js < 500KB` code bundle & `< 4MB` total package budget.

## Character Skins, Balance & Deploy Guardrails
- **Art Style & Props Isolation**: Crossover/meme hero skins must NOT inherit Guofeng/xianxia robes or reference `player.png`. Follow the approved 2.3-head grounded comic-caricature style (`生活化、接地气`) with mature everyday outfits and 100% original props tied to gameplay mechanics—when referencing external clips, mask/crop out third-party weapons and checkerboards before passing images to `image-generator`.
- **Pip-Scale Stat & Progression Discipline**: Always inspect `src/config/params.ts` before authoring hero/forge bonuses (`playerBaseMaxHp = 4` heart pips, `maxPlayerHpCap = 6`, `player.shield` = 1-hit pips—never author large flat numbers like `+20` or `-10`). Crossover heroes stay locked behind `SaveData v5` milestones/currency (`cultivator` default), use zero-sum trade-offs, get 4-stage forms matching `cultivator` perks with non-circular distinct combat kits, apply logarithmic scaling to high-level forge stats (`+200`), and resolve trials deterministically rather than pure RNG failure.
- **On-Demand Asset, Hybrid BGM & WeChat Sync**: Keep unselected hero sheets lazy-loaded in browser (`SpriteBank.ensureHeroLoaded` across all 4 stages per hero) to protect GitHub Pages QPS, while queuing all 20 hero strips and 5 biome boss strips (`768×192`) in WeChat Priority 3 and updating `scripts/build-wechat.mjs` (`requiredFiles`) + `scripts/smoke-wechat.mjs` (`hero-*.png`/`boss-*.png` mock sizes, `createInnerAudioContext`, and exact asset count). Never fabricate dummy MP3s when external music API credentials are absent—ship hybrid `BgmManager` (MP3 + procedural Guofeng fallback + generator script).
- **Touch HUD & Drag Disambiguation**: Keep `PLAYING` secondary HUD buttons (e.g., `open_skill_draft`) clear of the bottom-right thumb drag zone, and clear `pressedButtonId` in `onPointerMove` once drag displacement exceeds `10px` so touch movement never stalls.
- **Windows & Parallel Swarm Discipline**: In PowerShell 5.1 use `;` + `$LASTEXITCODE` (never `&&`/`||`). When a shared worktree lacks gitignored `node_modules` or `.bin` shims, link via `cmd /c mklink /J node_modules D:\Desktop\FirstWechatGame\node_modules` and invoke `node node_modules/<pkg>/...` directly. Never let multiple parallel workers edit `src/game/engine.ts` or `src/game/renderer.ts` at once—land isolated domain modules cleanly onto `main` (without touching unrelated dirty files), then wire through a single `integrator` and final `verifier`.
- **Zone-Safe Anti-AFK & Consumable Buff Nodes**: Anti-AFK timers (`afkIdleTimerSec`) and `qiVein` decay must ALWAYS exempt sanctioned spatial objectives (`playerInSpring`, `tribulation altar_wait` hold zones) and surface a visual pre-warning ring (`afkWarnLeadSec`) before spawning hazards; prevent camping on buff nodes via timed absorption into portable buffs (`1.2s` drain -> `6s` `springSurgeTimerSec`) rather than penalizing players inside buffers.
- **VFX Atlas & Multi-Target Registry Sync**: When packing procedural/open-source VFX strips into `public/assets/ui/vfx-*.png`, add MIT/license attribution under `docs/`, register `AtlasMeta` in Priority 1 (`src/game/sprites.ts`), and update `scripts/build-wechat.mjs`, `scripts/smoke-wechat.mjs` (exact atlas dimensions & asset count), and `src/__tests__/sprites.test.ts` together.
- **Dual-Branch GitHub Pages Sync**: Before pushing `main`, run `git branch -f feat/control-a-auto-ring main` and push `feat/control-a-auto-ring` first so GitHub Pages `/` and `/a/` stay in lockstep.
