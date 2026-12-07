---
name: wechat-game-release
description: >-
  微信小游戏（TypeScript + Canvas 2D）的立项建仓、企业提审与备案顺序、合规构建门禁、弱网与发版检查清单，以及多智能体 /swarm 协作交付流程。在新建小游戏、准备微信提审/流量主合规、或执行大型迭代交付时使用。
---

# 微信小游戏发版合规与 Swarm 交付指南

## 1. 企业主体备案与变现前置顺序（勿踩顺序坑）
1. **备案顺序红线**：**资质提交 + 小游戏备案 + 微信认证** 三项全部完成后，才可发起 **小程序备案**（在完成小程序备案前**切勿**更改游戏名称或迁移主体）。
2. **IAA 流量主前置**：开通广告组件变现需满足平台要求及准备《计算机软件著作权登记证书》（软著建议提前筹备；自有后端 HTTPS 服务器需单独 ICP 备案，优先考虑免费微信云开发 TCB 或先用免费好友榜 + 分享裂变）。
3. **资质目录安全**：所有企业证照、备案截图统一放在本地 `docs/for-permissions/`，任何时候**严禁暂存或推送到 GitHub**。

## 2. 发版与合规核查清单
按顺序从仓库根目录或游戏目录执行（PowerShell 5.1 用 `;` + `$LASTEXITCODE`）：
1. **类型与单测**：`npm run typecheck; if ($LASTEXITCODE -eq 0) { npm test }`
   - 确认 `src/__tests__/*.ts` 不含 `node:fs` / `node:path` / `process`。
2. **开放数据域语法**：`node --check wechat-template/openDataContext/index.js`
3. **浏览器 & 微信合规构建**：`npm run build; if ($LASTEXITCODE -eq 0) { npm run build:wechat }`
   - 核对 `dist/wechat/game.js` 严格 `< 500 KB`（利用 `__WECHAT_COMPLIANCE__` 做死代码消除）。
   - 核对总包体 `< 4096 KB`（4MB）。
   - 确认 `adUnitId` 为空时无假广告倒计时且广告入口已隐藏/禁用。
4. **DOM-less 微信沙箱烟雾**：`npm run smoke:wechat`
   - 核对精准资源数加载完成、零 `shadowBlur`、零违禁词、`openDataContext/index.js` 无 `sharedCanvas.width/height =` 赋值。
5. **5 档竖屏无头布局抽检**：分别校验 `320×568`、`360×640`、`375×667`、`390×844`、`430×932` 下的右上角胶囊避让、右下拇指拖曳区避让、按钮 `>= 44×44`、零 NaN 坐标与零核心元素重叠。
6. **Git 推送前复核**：
   - 显式 `git add <files>`，**严禁 `git add -A`**；检查 `git status --short` 确保零 `for-permissions/` 或密钥出现。
   - 《灵阵破煞》推送 `main` 前先 `git branch -f feat/control-a-auto-ring main` 并先推送 `feat/control-a-auto-ring`。

## 3. 新建小游戏接入 Monorepo 清单
- 在 `games/<new-game>/` 建独立工程（建议直接复用手感/音效/零 GC 经验：`PlatformAdapter`、优先级抢占 Web Audio、固定对象池、预留 `adUnitId` 开关）。
- 在根目录 `package.json` 的 `"workspaces"` 数组中**显式列出** `"games/<new-game>"`（未建 `package.json` 的占位目录勿加通配符 `games/*`，以免破坏 CI `npm ci`）。
- 若需接入 GitHub Pages，在 `.github/workflows/deploy-pages.yml` 配置构建导出。

## 4. 大型特性 4 阶段 `/swarm` 协作模板
当主工作区已有未提交改动时，切勿直接对多个作者开 `share` worktree；改用以下无冲突流水线（看板消息统一用中文）：
1. **只读审计阶段**（2–3 位专家并行，禁止改文件）：挖出既有闲置音轨/状态/可复用图集，评估各自改动对 `500 KB` 主包的压缩体积预算。
2. **独立纯模块并行开发**（严格文件互斥）：每位作者只写新增纯配置/纯逻辑/纯渲染辅助模块 + 对应 `.test.ts`，绝不碰 `engine.ts`、`renderer.ts`、`uiRenderer.ts`、`types.ts`、`storage.ts`。
3. **单一 `integrator` 串行接线**：汇总模块出口，保护原有 `SaveData.version`、测试哨兵（`spawnCooldown > 10`）与注册表长度不变，并跑通全套 `typecheck + test + build:wechat + smoke:wechat`。
4. **独立只读 `verifier` 验收**：跑全量构建/沙箱测试 + 5 档视口碰撞探测；发现 P0/P1 直接 `@integrator` 点对点返修，全绿后再向 `@coordinator` 汇报 `[done] PASS`。
