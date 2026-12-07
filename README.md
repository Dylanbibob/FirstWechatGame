# 微信小游戏合集（WeChat Mini Game Collection）

本仓库存放多款原创 TypeScript + Canvas 2D 微信小游戏，根目录统一管理依赖、构建脚本与共享设计规范（`.agents/skills/`）。

## 项目一览

| 目录 | 游戏名 | 类型与核心特色 | 当前状态 | 微信开发者工具导入路径 |
| :--- | :--- | :--- | :--- | :--- |
| [games/lingzhen-posha/](games/lingzhen-posha/) | **《灵阵破煞》** | 国风修仙 · 按住聚气松手阵爆 · 肉鸽构筑 & 炼器 | 体验版已上线 / 持续打磨 | `games/lingzhen-posha/dist/wechat` |
| [games/decompress-lab/](games/decompress-lab/) | **二号小游戏（暂定名 `decompress-lab`）** | 抖音热门强反馈解压玩法转化（清洗地毯 / 整理收纳 / 喷漆 / 修旧物等） | 立项讨论中 | 筹备中 |

## 目录结构

```text
.
├── .agents/skills/          # 跨项目共享的设计与美术生成规范（sakurai / create-game-assets）
├── .github/workflows/       # GitHub Pages 自动构建与多分支对比预览
├── games/
│   ├── lingzhen-posha/      # 第一款小游戏：《灵阵破煞》完整源码、资源、文档与微信模板
│   └── decompress-lab/      # 第二款小游戏预留目录
├── AGENTS.md                # 合集仓库开发规范
└── package.json             # 根目录 npm workspace 入口与快捷命令
```

## 常用命令（根目录直接执行）

- `npm run lingzhen:dev`（或 `npm run dev`）：启动《灵阵破煞》浏览器热更新调试（地址加 `?debug=1` 可开调参面板）
- `npm run lingzhen:typecheck` / `npm run lingzhen:test`：类型检查与单元测试
- `npm run lingzhen:build`：打包浏览器预览版至 `games/lingzhen-posha/dist/browser/`
- `npm run lingzhen:build:wechat`：打包微信合规包至 `games/lingzhen-posha/dist/wechat/`（主包 `< 500 KB`，总包 `< 4 MB`）
- `npm run lingzhen:smoke:wechat`：无 DOM 微信沙箱冒烟测试
