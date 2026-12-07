# 《灵阵破煞》局内战斗角色美术规范 (Art Direction Brief)

## Game Frame
- **Player fantasy**: 御阵除魔的玄门修仙者，在八卦墨坛中聚灵结阵、震散万妖、硬撼玄冥魔尊。
- **Core verbs**: 单指相对拖拽走位、按住蓄力扩张八卦聚灵阵、卡准「天人合一」松手破阵清弹。
- **Engine & renderer**: Pure TypeScript + Native Canvas 2D (`WorldRenderer`), zero DOM dependency inside simulation/rendering.
- **Target platforms**: WeChat Mini Game (`dist/wechat/`, `< 4MB` total budget) & Portrait Mobile/Desktop Browser (`390×844` logical viewport, DPR capped `1.5–2`).
- **Camera/view/facing**: Slight 3/4 top-down overhead arcade action view, upright front-facing silhouettes.
- **Typical asset size on screen**:
  - 修仙主角 (`player`): `~45×45px` logical
  - 5 类妖物 (`enemy-*`): `~38×38px` ~ `~54×54px` logical
  - 关底妖王 (`boss-xuanming`): `~110×110px` logical

## Visual System
- **Shape language**:
  - **主角 (`player`)**: 菱形道袍广袖剪影 + 温润青玉肩饰 + 鎏金胸前八卦灵核，动静分明。
  - **墨煞 (`enemy-moth`)**: 锐利倒三角黑煞飞蛾，腥红单眼极具攻击性。
  - **朱羽妖 (`enemy-feather`)**: 流线后掠朱红羽翼飞禽 + 鎏金锐喙，一眼识别为远程狙击怪。
  - **铁甲妖 (`enemy-iron`)**: 厚重八角形青铜石甲傀儡 + 鎏金护肩，与轻破减伤机制高度契合。
  - **奔雷精 (`enemy-bolt`)**: 锯齿紫电裂甲兽 + 双角电弧，呼应蓄势突进特性。
  - **裂阵魅 (`enemy-wisp`)**: 幽紫双环漂浮妖灯魅灵 + 飘带，辨识为三向散弹施法怪。
  - **玄冥魔尊 (`boss-xuanming`)**: 宏伟对称的紫黑魔甲魔尊 + 鎏金魔冠双角 + 背部旋转魔纹光轮，体量压迫感十足。
- **Silhouette priorities**: 每个角色即便涂黑剪影也必须一眼区分（Sakurai `#122` / `#204`），四肢/双翼/双角严禁与躯干糊成一团。
- **Value structure**: 深墨背景 `#131316` 之上，主角保持象牙白/青玉高明度脱颖而出（Sakurai `#035`）；敌人高饱和核心/边缘点缀保证在密集弹幕中一眼可读。
- **Palette roles & exact swatches**:
  - 粗墨描边轮廓: `#0c0c10`
  - 玄墨战场底色: `#131316` / `#1d1b18`
  - 主角道袍/玉灵: `#f0e6cf`, `#59d2b0`, `#d8b366`
  - 朱砂/警报/朱羽: `#ff6e54`, `#e05347`, `#6e2324`
  - 青铜/铁甲/鎏金: `#3c524b`, `#c9a65b`, `#ffd463`
  - 奔雷/幽魅/魔尊: `#342c5c`, `#9a7bff`, `#4f244d`, `#eb6ad2`, `#2a1536`
- **Edge/line treatment**: 统一粗硬玄墨勾线（`#0c0c10`）+ 赛璐璐明暗块面（Guofeng cel-shaded ink art），绝不使用边缘发光模糊或假透明灰白格。
- **Lighting direction & contrast**: 柔和上方斜射天光 + 角色固有法宝灵光反光，统一高对比度块面。
- **Explicit exclusions**: 禁止生成任何文字/汉字/字母/水印、禁止地面投影、禁止画框/UI 边框、禁止截断头角/衣袖/翅膀。

## Technical Contract
- **Asset dimensions (horizontal spritesheets)**:
  - `player.png`: `640×128` px RGBA PNG (5 frames × `128×128`: `0 idle_a`, `1 idle_b`, `2 charge`, `3 release`, `4 hit`)
  - `enemy-moth.png`: `256×128` px RGBA PNG (2 frames × `128×128`: `0 fly_a`, `1 fly_b`)
  - `enemy-feather.png`: `384×128` px RGBA PNG (3 frames × `128×128`: `0 fly_a`, `1 fly_b`, `2 aim`)
  - `enemy-iron.png`: `384×128` px RGBA PNG (3 frames × `128×128`: `0 march_a`, `1 march_b`, `2 broken`)
  - `enemy-bolt.png`: `384×128` px RGBA PNG (3 frames × `128×128`: `0 prowl_a`, `1 prowl_b`, `2 lunge`)
  - `enemy-wisp.png`: `384×128` px RGBA PNG (3 frames × `128×128`: `0 float_a`, `1 float_b`, `2 cast`)
  - `boss-xuanming.png`: `768×192` px RGBA PNG (4 frames × `192×192`: `0 hover_a`, `1 hover_b`, `2 cast`, `3 weak`)
- **Alpha/background**: True RGBA alpha (`alpha_min == 0` verified via `asset_report.py --require-alpha`), zero green spill/halos on `#131316`.
- **Anchor/pivot**: Centered `(frameWidth/2, frameHeight/2)` per strip cell with ~6–8% uniform outer padding.
- **Texture budget**: Total sprite folder target `< 450KB` (keeping `dist/wechat/` `~500KB`, far below `4MB`).
- **Naming and folders**:
  - Raw source outputs (git-ignored): `assets-raw/characters/<id>-raw.jpg`
  - Production normalized spritesheets: `public/assets/sprites/<id>.png`
  - QA preview sheet: `docs/previews/combat-actions-sheet.png`

## Visual Target
- **Approved seed/reference path**: `assets-raw/characters/player-raw.png` (and normalized `public/assets/sprites/player.png`)
- **Approval owner/date**: Milestone 3 Character Asset Pipeline (`2026-12-01`)

---

## Expanded Asset Families Contract (World Objects, Forge, Artifacts, Skills & Launch)

All expanded families keep the exact Guofeng cel-shaded `#0c0c10` bold-ink style, zero green interior hues (for chroma-key integrity), zero baked text/characters, and true RGBA alpha (except 5:4 share banner & 512 app icon).

### 1. World Combat Objects (`public/assets/sprites/world-objects.png`)
- **Canvas**: `768×128` RGBA PNG, 6 cells × `128×128` horizontal strip, center-anchored:
  - `[0] seal-start`: Ornate octagonal obsidian-vermilion-gold Bagua ancient talisman stone seal with crimson glowing core (NO text).
  - `[1] event-spring`: Carved ivory-jade stone lotus fountain basin filled with glowing sky-cyan spirit water and gold Bagua rim engravings (overhead 3/4 view).
  - `[2] event-ore-full`: Jagged obsidian-charcoal rock cluster studded with vivid crimson-vermilion & warm-gold spirit crystals.
  - `[3] event-ore-cracked`: Same crystal cluster split open by glowing golden-white stress fractures just before shattering.
  - `[4] proj-sword`: Horizontal flying spirit sword pointing **strictly RIGHT (`0 rad`)** with sky-cyan crystal blade and golden hilt/streak.
  - `[5] entity-decoy`: Ethereal royal-violet & sky-cyan astral phantom decoy silhouette derived from `player-raw`, bearing a crisp golden chest talisman.

### 2. Forge Furnaces (`public/assets/ui/forge-furnaces.png`)
- **Canvas**: `384×128` RGBA PNG, 3 cells × `128×128`:
  - `[0] mortal` (凡火炉), `[1] crimson` (赤炎炉), `[2] celestial` (仙雷炉) — front 3/4 cauldron progression anchored bottom-center.

### 3. Currency & Forging Materials (`public/assets/ui/materials.png`)
- **Canvas**: `480×96` RGBA PNG, 5 cells × `96×96`:
  - `[0] stone` (灵石), `[1] iron` (玄铁), `[2] crystal` (赤晶), `[3] core` (妖王内丹), `[4] charm` (护炉符).

### 4. Artifacts Atlas (`public/assets/ui/artifacts.png`)
- **Canvas**: `480×288` RGBA PNG, `5 cols × 3 rows` grid of `96×96` centered emblem icons matching exact `ARTIFACT_DEFS` order:
  - **Row 0 (`disk`)**: `[0] disk_bamboo`, `[1] disk_jade`, `[2] disk_sword`, `[3] disk_thunder`, `[4] disk_celestial`
  - **Row 1 (`robe`)**: `[5] robe_linen`, `[6] robe_cloud`, `[7] robe_bell`, `[8] robe_shadow`, `[9] robe_dragon`
  - **Row 2 (`orb`)**: `[10] orb_dew`, `[11] orb_amber`, `[12] orb_crimson`, `[13] orb_magnet`, `[14] orb_taiji`

### 5. Skills & Meta Roots Atlas (`public/assets/ui/skills-meta.png`)
- **Canvas**: `576×288` RGBA PNG, `6 cols × 3 rows` grid of `96×96` centered emblem icons:
  - **Row 0 (`SKILL_DEFS[0..5]`)**: `sword_echo`, `spirit_vortex`, `bullet_needle`, `thunder_chain`, `golden_window`, `swift_step`
  - **Row 1 (`SKILL_DEFS[6..11]`)**: `blood_tribulation`, `golden_bell`, `ink_decoy`, `armor_pierce`, `quick_gather`, `stone_magnet`
  - **Row 2 (`META_UPGRADES[0..5]`)**: `qihai`, `juling`, `zhenwei`, `shenfa`, `lingmai`, `jiyuan`

### 6. WeChat Brand & Share Artworks
- `public/assets/brand/app-icon-512.png`: `512×512` RGB PNG square store/favicon hero artwork (no baked text).
- `public/assets/brand/share-card.jpg`: `500×400` 5:4 landscape WeChat social share card illustration (no baked text).

### 7. ForgeTax Variant Inlays (`public/assets/ui/variant-inlays.png`)
- **Canvas**: `384×288` RGBA PNG, `4 cols × 3 rows` grid of `96×96` centered emblem icons (`#0c0c10` bold ink outlines, cel-shaded Guofeng/whimsical crossover props, chroma-keyed from solid `#FF00FF` magenta background with zero magenta halos, ~84–88% cell occupancy):
  - `[0] ufo_spaceship`: 银青外星飞碟/宇宙飞船带底部发光牵引束
  - `[1] kraken_octopus`: 紫红克系大章鱼触手张牙舞爪
  - `[2] iron_gate`: 沉重铆钉防盗玄铁大铁门
  - `[3] bbq_skewer`: 滋滋冒火星木炭烤串炉签肉
  - `[4] wok_bottom`: 天雷劈出金裂纹的黑铁大锅底
  - `[5] rgb_turbine`: 霓虹青紫赛博超频涡轮风扇
  - `[6] spicy_hotpot`: 红油翻滚九宫格麻辣火锅
  - `[7] lucky_cat`: 举金爪招财仙喵
  - `[8] gold_ingot_chain`: 土豪暴富大元宝粗金链
  - `[9] gatling_swords`: 青铜六管加特林剑筒
  - `[10] rubber_duck`: 头戴迷你金道冠的仙界小黄鸭
  - `[11] traffic_cone`: 橘白反光天道施工雪糕筒/路障

### 8. Forge Tools (`public/assets/ui/forge-tools.png`)
- **Canvas**: `256×128` RGBA PNG, `2 cols × 1 row` of `128×128` centered hero props (chroma-keyed from `#FF00FF` magenta):
  - `[0] hammer`: 45度挥锤视角的国风玄铁锻造神锤，金纹黑铁锤头配红绸木柄
  - `[1] anvil`: 赤焰八卦炼器巨砧，炽红余烬与古铜八卦铭文

### 9. Forge Relics (`public/assets/ui/forge-relics.png`)
- **Canvas**: `288×192` RGBA PNG, `3 cols × 2 rows` grid of `96×96` centered relic emblems (chroma-keyed from `#FF00FF` magenta):
  - `[0] phoenix_ash`: 凤凰余烬红金羽毛灰烬
  - `[1] sky_ruler`: 天工翡翠金尺/戒尺
  - `[2] blazing_charcoal`: 聚炎红莲灵炭
  - `[3] midas_seal`: 点金古玉仙印
  - `[4] thunder_anvil`: 奔雷紫金小雷砧
  - `[5] scrap_alchemist`: 废铁炼金紫铜葫芦壶
