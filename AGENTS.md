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
3. **Gate 3 (Boss, Progression & Polish)**: Boss stagger/counterplay, 3-choice roguelite synergies, sub-0.3s retry flow, WeChat capsule safe area, `< 500KB` package budget.
