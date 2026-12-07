# 游戏开发指南 — 《灵阵破煞》（`games/lingzhen-posha`）

> 跨游戏通用规范见仓库根目录 [AGENTS.md](../../AGENTS.md)。

## 项目概览
- **名称**：《灵阵破煞》（*Lingzhen Posha*）
- **定位**：可上线微信小游戏（轻度 IAA，净室原创 TypeScript + 原生 Canvas 2D + 国风五声音阶程序化 Web Audio）
- **灵感与方法论**：
  - 核心玩法源自对 `Meritous`（见 `bobeff/open-source-games`）的拆解：单指按住拖动扩张聚灵环，松手/满金引爆，消弹并触发多米诺连锁。
  - 设计、手感与打磨遵循仓库根目录共享技能 `../../.agents/skills/sakurai/SKILL.md`（来自 `kociden/sakurai-skill`）与 `../../.agents/skills/sakurai/references/wechat-minigame.md`。

## 目录结构（相对 `games/lingzhen-posha/`）
- `../../.agents/skills/sakurai/` — 共享樱井设计技能与微信增补
- `../../.agents/skills/create-game-assets/` — 共享美术规范、资产清单与 Pillow 栅格质检管线（搭配内置 `image-generator`，确保微信整包 `< 4MB`）
- `docs/` — GDD、樱井审计记录、上线核查表与 IAA 路线图（`docs/for-permissions/` 仅存本地，严禁入库）
- `src/config/` — 外置可调参数与纯配置表（`params.ts`、`skills.ts`、`metaUpgrades.ts`、`chapters.ts`、`bosses.ts`、`awakenings.ts`、`shrines.ts`、`dailyAndFeats.ts`、`compliance.ts`）
- `src/platform/` — 浏览器与微信平台抽象层（`PlatformAdapter`）
- `src/audio/` — 国风五声音阶合成器（`SynthAudio`）与混成 BGM 管理器（`BgmManager`）
- `src/game/` — 纯无 DOM 模拟引擎、波次/奇遇导演、BOSS AI、手感与视觉表现模块、Canvas 2D 渲染器与存档管理
- `src/entries/` — 双端入口（`browser.ts`、`wechat.ts`）
- `wechat-template/` — 微信小游戏 `game.json`、`project.config.json` 与开放数据域 `openDataContext/`
- `scripts/` — 跨平台 Node 打包脚本（`build-wechat.mjs`）与无 DOM 微信沙箱冒烟测试（`smoke-wechat.mjs`）

## 常用命令（本目录内执行，或在根目录加 `lingzhen:` 前缀）
- `npm run dev` — 启动 Vite 浏览器热更新调试服（加 `?debug=1` 开启调参 HUD）
- `npm run typecheck` — 严格 TypeScript 类型检查（`tsc --noEmit`）
- `npm test` — 运行 Vitest 模拟与成长回归测试
- `npm run build` — 打包浏览器生产版（`games/lingzhen-posha/dist/browser/`）
- `npm run build:wechat` — 打包微信合规小游戏目录（`games/lingzhen-posha/dist/wechat/`，校验 `< 4MB`）
- `npm run smoke:wechat` — 在无 DOM 模拟 `wx` Node 沙箱中执行 `games/lingzhen-posha/dist/wechat/game.js`

## 强制樱井评审门禁
每次里程碑完成前须对照 `../../.agents/skills/sakurai/SKILL.md` 与 `references/wechat-minigame.md` 复核：
1. **Gate 1（设计与 GDD）**：风险收益循环清晰、敌我轮廓鲜明、首屏即玩零说教引导、克制非诱导 IAA。
2. **Gate 2（核心手感与战斗）**：顿帧 + 衰减抖动、输入缓冲、蓄力甜点反馈、三段式爆炸、方向性震屏、优先级抢占音频。
3. **Gate 3（BOSS、成长与打磨）**：BOSS 破防反制、三选一肉鸽协同、`< 0.3s` 极速重开、微信胶囊安全区、`game.js < 500KB` 与总包 `< 4MB`。

## 角色皮肤、数值平衡与发布守则
- **美术风格与道具隔离**：玩梗/联动风格英雄皮肤严禁沿用仙侠道袍或参考 `player.png`。统一采用 2.3 头身接地气漫画夸张风与日常服饰，100% 原创且绑定机制的道具；若参考外部素材，须先裁剪/遮罩第三方武器与假透明棋盘格再送入 `image-generator`。
- **格点级数值与成长纪律**：修改角色/法宝属性前须先核对 `src/config/params.ts`（`playerBaseMaxHp = 4` 心格、`maxPlayerHpCap = 6`、`player.shield` 为单次抵挡格点，严禁写 `+20` / `-10` 这类大平值）。拓展英雄须锁在 `SaveData v5` 里程碑/货币后（默认 `cultivator`），遵循零和权衡、完整 4 阶形态与不循环的独立技能组；高阶炼器（`+200`）采用对数缩放；渡劫试炼须确定性结算而非纯随机失败。
- **BOSS 次级破防缩放与兼容扩容**：主灵阵爆发/天雷造成 `1.0×` 破防值；所有高频次级衍生命中（追魂针、环绕麻将牌、多米诺连锁、合道绝技、爆裂妖丹、弹反金针等）**必须显式传入 `staggerScale`（`0.15`–`0.45`）**，防止把 BOSS 无限连晕。扩展灵根上限须用分段递减曲线保留低级原值/原价（`Lv 1–5` / 机缘 `Lv 1–3`）并在读档时按 `maxLevel` 钳制；新增 `SaveData` 字段一律设为可选以保持 `SaveData.version === 5`。
- **注册表不可变与测试哨兵**：新玩法（如合道绝技、精英词缀、妖丹/灵童）优先用外挂纯配置表或实体可选字段实现，**不要随意增删 `SKILL_DEFS`、`SKILL_INDEX`、`ENEMY_ARCHETYPES`、`SPRITE_META`、`CHAPTER_1_WAVES` 的既有长度/顺序**（防破坏索引断言）。新波次/奇遇刷怪导演必须尊重 `spawnCooldown > 10` 测试哨兵（单测常以 `spawnCooldown = 999` 冻结刷怪）。
- **按需资产、混成 BGM 与微信同步**：浏览器端对未选中英雄保持懒加载（`SpriteBank.ensureHeroLoaded` 覆盖 4 阶）以保护 GitHub Pages QPS；微信端在 Priority 3 预载全部合规英雄条与 5 大 BOSS 条（`768×192`），并同步更新 `scripts/build-wechat.mjs`（`requiredFiles`）与 `scripts/smoke-wechat.mjs`（mock 尺寸、`createInnerAudioContext` 与准确资源数）。无外部音乐 API 凭证时严禁伪造空 MP3，统一走混成 `BgmManager`（MP3 + 内置五声音阶合成降级 + 生成脚本）。
- **局中触控 HUD 与拖动退让**：`PLAYING` 阶段次级按钮（如 `open_skill_draft`）须避开右下角高频拇指拖曳区；`onPointerMove` 累计位移 `> 10px` 时立即清除 `pressedButtonId` 将输入平滑交还走位。
- **Windows 与并行 Swarm 纪律**：PowerShell 5.1 统一用 `;` + `$LASTEXITCODE`（禁 `&&`/`||`）。worktree 缺少 `node_modules` 时用 `cmd /c mklink /J node_modules D:\Desktop\FirstWechatGame\node_modules` 联接并直接 `node node_modules/<pkg>/...`。严禁多人并行改 `src/game/engine.ts` / `src/game/renderer.ts`——先各自产出独立纯模块，再由单一 `integrator` 接线并交独立 `verifier` 验收。
- **区域安全防挂机与可消耗增益节点**：防挂机计时（`afkIdleTimerSec`）与 `qiVein` / 狂潮衰减必须豁免合法空间目标（`playerInSpring`、`tribulation altar_wait`、`'shrine'` 天机坛），触发惩罚前须有视觉预警环（`afkWarnLeadSec`）；通过限时吸收转为便携增益（如 `1.2s` 吸收 → `6s` `springSurgeTimerSec`）防止原地挂机蹭泉。
- **VFX 图集与多目标注册表同步**：将程序化/开源特效条打包至 `public/assets/ui/vfx-*.png` 时，须在 `docs/` 补齐 MIT 署名，在 `src/game/sprites.ts` Priority 1 注册 `AtlasMeta`，并同步更新 `scripts/build-wechat.mjs`、`scripts/smoke-wechat.mjs` 与 `src/__tests__/sprites.test.ts`。
- **双分支 GitHub Pages 同步**：推 `main` 前先 `git branch -f feat/control-a-auto-ring main` 并先推 `feat/control-a-auto-ring`，保持 `/` 与 `/a/` 同步。
