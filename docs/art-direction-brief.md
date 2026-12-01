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
