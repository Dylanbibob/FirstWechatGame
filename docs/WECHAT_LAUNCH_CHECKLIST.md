# 《灵阵破煞》微信小游戏上线与真机调试清单

## 1. 一键导出小游戏工程
1. 运行构建与沙盒冒烟检查：
   ```bash
   npm run typecheck
   npm test
   npm run build:wechat
   npm run smoke:wechat
   ```
2. 构建完成后，`dist/wechat/` 即为可直接导入**微信开发者工具**的完整小游戏目录，包含：
   - `game.js`（纯代码逻辑与渲染主包）
   - `game.json`（竖屏与 `openDataContext` 配置）
   - `project.config.json`
   - `openDataContext/index.js`（好友排行开放数据域脚本）
3. 包体体积校验：脚本会自动统计 `dist/wechat/` 总体积，确保远低于微信 4MB 首包上限（实测目标 `< 500KB`）。

---

## 2. 微信开发者工具导入步骤
1. 打开 **微信开发者工具** → 选择 **小游戏** → **导入项目**。
2. 目录选择：`D:\Desktop\FirstWechatGame\dist\wechat`。
3. AppID：调试阶段可使用 `touristappid`（游客模式）或填入你在微信公众平台申请的正式小游戏 AppID（正式版同步修改 `wechat-template/project.config.json`）。
4. 在开发者工具右上角「详情 → 本地设置」中：
   - 勾选 **不校验合法域名...**（游客调试阶段）。
   - 关闭 **ES6 转 ES5** 与 **增强编译** 若已由 Vite 目标直接编译；如遇老机型报错可开启兼容。

---

## 3. 接入真实激励视频广告（IAA）
1. 在微信公众平台小游戏后台开通 **流量主**（累计独立访客 UV > 500 或满足游戏圈/同主体复用条件后即可开通）。
2. 为 4 个激励场景分别创建 **激励式视频广告位**，获取各自 `adunit-xxxxxxxxxxxxxxxx` 广告位 ID。
3. 在 `src/config/params.ts` 或通过构建环境变量配置各点位 ID：
   - 独立点位变量：`VITE_WX_AD_UNIT_REVIVE`、`VITE_WX_AD_UNIT_REROLL`、`VITE_WX_AD_UNIT_DOUBLE_STONES`、`VITE_WX_AD_UNIT_FORGE_CHARM`
   - 通用兜底变量：`VITE_WX_REWARDED_AD_UNIT_ID`
   - **首审安全隔离**：微信包在未配置真实 `adUnitId` 时会自动隐藏全部激励广告入口（死亡直接进结算、禁用 3 秒模拟假广告倒计时），确保首审不被误判“假广告/功能异常”；浏览器端仍保留 3 秒模拟预览流程。
4. 审核要点：确保**无强制插屏**、激励点文案诚实明确（“观看视频复活”、“观看视频重随功法”、“观看视频灵石翻倍”），不诱导误触。

---

## 4. 真机验收核对表（对应樱井 #090 / #139 实机原则）
- [ ] **胶囊区遮挡**：在 iPhone 刘海屏 / Android 挖孔屏真机上确认左上角气血/灵石、右上角暂停图标完全避开微信胶囊按钮。
- [ ] **单指防误触**：手掌边缘轻触边缘时，正在拖动的主手指聚灵环不被打断。
- [ ] **微震动体感**：开启/关闭震动设置生效，`天人合一` 触发 `light/medium` 震动不过度麻手。
- [ ] **音频静音开关**：切后台（`wx.onHide`）自动暂停游戏与音频，返回（`wx.onShow`）后点击恢复，不出现音画错位。
- [ ] **开放数据域好友榜**：真机使用正式 AppID 后，验证分数写入 `wx.setUserCloudStorage` 并在排行榜界面正确渲染好友头像与分数。

---

## 5. 提审与合规（纯 IAA 免版号路线 & 合规发布开关）
- 类目选择：游戏 → 休闲游戏（如动作/闯关相关二级类目，按最新微信公众平台规则选择）。
- 准备材料：软件著作权登记证书（建议提前申请）、《小游戏自审自查报告》、无内购纯广告变现声明、微信公众平台小游戏备案（ICP 备案流程）。
- 确保所有文案、角色、图标均为原创国风设计，无任何侵权/敏感词素材。

### 微信合规发布开关（`__WECHAT_COMPLIANCE__`）
- **默认开启**：`npm run build:wechat` 与 `npm run smoke:wechat` 默认启用微信合规模式（`__WECHAT_COMPLIANCE__ = true`），构建脚本会自动进行双层过滤与校验：
  1. **敏感角色与贴图剔除**：编译期裁剪 `teyoupu`、`matela`，并阻止 `hero-teyoupu*.png`、`hero-matela*.png`（共 8 张精灵表）打入 `dist/wechat/assets/sprites/`；保留 4 名安全角色（`cultivator`、`kapibula`、`facai`、`manong`），沙盒验收资源数为 50 项。
  2. **敏感词条脱敏替换**：
     - `万佛大橘仙` → `蓬莱大橘仙`
     - `赌城雀圣` / `大牌成胡` → `金殿雀圣` / `妙手连阵`
     - `实习牛马` / `kill -9` / `404 BSOD` → `实习极客` / `进程清零` / `终端蓝屏`
     - `连杀` → `连破`、`鬼灯` → `幽灯`、`杀意` → `煞意`
     - 构建脚本 `scripts/build-wechat.mjs` 会自动扫描 `dist/wechat/game.js`，若残留任何禁用词或被拦截资源路径直接报错阻断发布。
- **浏览器预览合规版**：运行 `npm run dev -- --mode compliance` 或 `npm run build:compliance` 即可在浏览器预览微信合规版文案与 4 角色布局。
- **全量版本覆盖**：浏览器默认构建（`npm run build`）保持全 6 角色；若需在微信本地全量调试，可显式运行 `npm run build:wechat:full` 与 `npm run smoke:wechat:full`（切勿将该全量包用于微信提审）。
