# 仓库开发指南 — 微信小游戏合集（`FirstWechatGame`）

## Monorepo 目录结构
本仓库在 `games/` 下托管多款独立微信小游戏，根目录统一共享依赖、CI 与设计技能（`.agents/skills/`）：
- `.agents/skills/` — 跨游戏共享技能：
  - `sakurai/` — 樱井政博游戏设计原则与微信小游戏增补（含 [wechat-minigame.md](.agents/skills/sakurai/references/wechat-minigame.md)）
  - `create-game-assets/` — 美术规范、资产清单与 Pillow 栅格质检管线
  - `wechat-game-release/` — 微信提审/备案、合规核查与 4 阶段 Swarm 协作 Runbook
- `.github/workflows/` — CI 与 GitHub Pages 自动部署（`deploy-pages.yml`）
- `games/lingzhen-posha/` — **一号游戏：《灵阵破煞》**（详见 [games/lingzhen-posha/AGENTS.md](games/lingzhen-posha/AGENTS.md)）
- `games/decompress-lab/` — **二号游戏预留目录**（抖音强反馈解压 / ASMR 玩法，立项讨论中）

## 常用工作区命令（仓库根目录执行）
- `npm run lingzhen:dev`（或 `npm run dev`）— 启动《灵阵破煞》Vite 浏览器调试服（URL 加 `?debug=1` 开启调参面板）
- `npm run lingzhen:typecheck` / `npm run lingzhen:test` — 严格 TypeScript 类型检查与 Vitest 单元测试
- `npm run lingzhen:build` — 打包浏览器预览版（`games/lingzhen-posha/dist/browser/`）
- `npm run lingzhen:build:wechat` — 打包微信合规小游戏包（`games/lingzhen-posha/dist/wechat/`，校验 `< 4MB`）
- `npm run lingzhen:smoke:wechat` — 运行无 DOM `wx` 沙箱冒烟测试

> 新增带独立 `package.json` 的游戏时，须在根目录 `package.json` 的 `"workspaces"` 数组中**显式登记**路径，避免尚未建工程的占位目录破坏 `npm ci`。

## 跨游戏通用红线
1. **沟通与协作语言**：面向用户的回复、文档更新及 `/swarm` 看板汇报优先使用简洁中文，代码标识符、命令与微信 API 名称保持精确英文原样。
2. **强制樱井三道门禁**：所有里程碑均须通过 `.agents/skills/sakurai/SKILL.md` 与 `references/wechat-minigame.md` Gates 1–3（清晰玩法与秒进引导、打击感/顿帧/音频优先级/反馈、微信右上角胶囊安全区、`game.js < 500KB`、`dist/wechat < 4MB`）。
3. **Canvas 2D 性能与触控规范**：每帧热循环严禁使用 `ctx.shadowBlur`，改用多层描边/填充或离屏缓存蒙版；所有可点击按钮热区 `>= 44×44` 逻辑像素；高频飘字/电弧等 VFX 优先使用预分配环形池或 `Float32Array`，避免每帧 GC 抖动。
4. **微信首审合规与死代码消除（DCE）**：受限素材与敏感文案须通过编译期常量 `__WECHAT_COMPLIANCE__` 门控，使 `build:wechat` 自动剔除禁用资源并触发 esbuild 死代码消除以严控 `game.js < 500KB`。微信运行时凡 `adUnitId` 为空必须隐藏/禁用广告按钮（`isRewardedAdAvailable() === false`），**严禁把 3 秒模拟假广告发到微信首审包**（仅限浏览器开发态）。
5. **浏览器安全单元测试（`src/__tests__/*.ts`）**：`tsconfig.json` 不含 `@types/node`，严禁在 `src/__tests__/*.ts` 中导入 `node:fs`/`node:path` 或引用 `process`。文件存在性、包体大小与静态正则扫描（如 `openDataContext` 禁改尺寸、违禁词检测）统一放进 Node 脚本 `scripts/*.mjs`。
6. **暂停安全的局内计时器**：连击、连破、狂潮、增益等战斗衰减计时器必须门控在活跃游玩态（`phase === 'PLAYING' && !modalOpen`），防止玩家在选牌、祭坛或暂停界面读文案时白白掉连击（保留 `PLAYING` 内的 hit-stop 顿帧步进）。
7. **迭代先查闲置与测试契约**：做大功能迭代前先只读审计代码中的闲置音轨、死状态与可复用图集，并给每个大模块预估压缩后 KB 预算；新增入场动画不得在 `0ms` 禁用按钮 hitbox，新增动态事件须尊重既有测试哨兵。
8. **Windows PowerShell 5.1 与并行协作纪律**：命令一律使用 `;` + `$LASTEXITCODE`（严禁 `&&`/`||`）。独立 worktree 缺少被忽略的 `node_modules` 时，使用 `cmd /c mklink /J node_modules D:\Desktop\FirstWechatGame\node_modules` 联接。严禁多个并行 worker 同时编辑同一核心 `engine.ts` / `renderer.ts` 文件。
9. **资质安全与 Git / Monorepo 纪律**：严禁提交或推送 `for-permissions/` 目录、原始企业资质 JPG 或任何密钥/AppSecret。存在未跟踪敏感目录时**严禁使用 `git add -A`**，必须显式暂存并核对 `git status --short`。执行 `git mv` 重组目录前后须核对未跟踪/忽略目录（`for-permissions/`、`assets-raw/`）的文件数一致，CI 工作流须同时兼容 `games/<name>/dist/browser` 与历史 `dist/browser` 预览分支。
10. **双分支 GitHub Pages 同步（《灵阵破煞》）**：推送 `main` 前，须先执行 `git branch -f feat/control-a-auto-ring main` 并先推送 `feat/control-a-auto-ring`，确保线上 `/` 与 `/a/` 始终一致。
