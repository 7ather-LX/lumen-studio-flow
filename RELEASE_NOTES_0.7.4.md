# Lumen Studio Flow 0.7.4 · 现实模拟脸红颜色与脚着地姿态修复

本版针对你新报告的两点做定向修复：写实风格中脸红像“辣椒油灼红”，以及插件现实模拟（UltraReal）等写实风格在正常站姿/脚着地时总爱把脚抬到镜头前。版本按小版本策略从 v0.7.3 递增到 v0.7.4。

## 1. 脸红颜色：不再把颜色标签直接丢给写实模型

### 根因

- 现实模拟、半现实模拟、插件现实模拟使用写实底模和皮肤/材质 LoRA，对 `blush`、`flushed cheeks`、`heavy blush`、`flustered` 这类 Danbooru 表情/颜色词的响应与动漫模型不同，容易生成边界生硬的亮红或暗红斑块、整片灼红，而不是害羞的柔和红晕。
- 旧流程没有对写实风格的脸红词做自然语言化或负向约束，所以“检测到脸红关键词”就会把原始标签原样交给模型。

### 修复

- 新增共享函数 `applyRealisticBlushGuidance(prompt, negative, styleId)`，只对现实模拟、半现实模拟、插件现实模拟生效。
- **仅替换“颜色词”**：`blush`、`blushing`、`flushed cheeks`、`flushed face`、`heavy/light/soft blush`、`rosy cheeks`、`red cheeks`、`red face`、`tomato face`、中文“脸红/微微脸红/满脸通红/羞红/绯红/潮红”等被替换为自然语言脸颊颜色描述：
  - 默认：自然玫瑰粉双颊、低饱和柔边粉红颊晕，其余面部保持正常自然肤色，绝不灼伤/起疹/发炎；
  - `light blush` / “微微脸红”：很淡、若隐若现的暖粉颊晕；
  - `heavy blush` / `flushed face` / “满脸通红”：清楚可见的柔边玫瑰粉双颊，稍强自然暖意，但仍低饱和、与肤色融合。
- **表情词保留**：`shy`、`shy smile`、`shy expression`、`embarrassed`、`bashful`、`flustered`、`ahegao`、`torogao` 等情绪/表情标签不被删除；它们本身也会触发同一条“自然脸颊颜色”控制，避免“害羞/慌张/阿黑颜”等标签单独出现时把脸染成灼红。阿黑颜等强烈表情只做提示词级单元验证，没有生成相关图像。
- **定向负向**：新增 `(sunburn:1.3)`、`(windburn:1.25)`、`(skin rash on face:1.3)`、`(rosacea:1.3)`、`(allergic skin reaction:1.25)`、`(inflamed red skin:1.3)`、`(blotchy red patches:1.3)`、`(redness across the whole face:1.3)`、`(red forehead and chin:1.25)`、`(red ears and nose:1.2)`、`(over-saturated red skin:1.25)`、`(harsh red makeup:1.2)`、`(clown blush:1.2)`，只压灼烧感、斑块和过饱和红，不抹掉正常害羞红晕。
- 其他画风完全不经过此函数；作品详情仍保留原始关键词。

### 验证

- 新增 `qa-realism-polish.cjs`，其中脸红/表情相关测试覆盖：
  - 三种写实风格：原始 `blush / flushed cheeks / flustered` 颜色标签被替换，`flustered` 表情词保留，自然粉颊描述与 7 类以上防灼红负向存在；
  - `light` 与 `heavy` 的强度分级；
  - 中文标签与中文句子“她害羞地脸红”；
  - 单独出现 `shy`、`shy expression + embarrassed`、`bashful + flustered`、`ahegao`、“阿黑颜 + 害羞”时均保留表情原词并加上脸颊颜色控制与防灼红负向；
  - 非脸红提示、非写实画风完全不变；重复调用幂等。
- 安全 A/B（seed 20270741、768×1024 轻量档、成人、完整着装、非性行为、仅安全替代提示词）：
  - 测试表情 `blush, flushed cheeks, flustered` 与 `heavy blush, flushed cheeks, flustered`；
  - v0.7.3 基线的现实/半现实出现明显圆形亮粉红斑块，重脸红更突出；
  - v0.7.4 同 seed 下变为可见但柔和、与肤色融合的自然红晕；另用只含 `shy, shy smile, flustered`、不含任何 blush 词的 2 张安全图确认害羞也得到自然红晕，而不是灼红。
  - 证据：`results/realism-v074/20261231/baseline-v073`、`after-v074b` 与各目录 `manifest.json`。

## 2. 脚总抬向镜头：正常落地姿势不再附带“展示脚部”锚点

### 根因

- 写实风格旧流程只要提示词含 `feet/foot/脚/裸足/袜类` 等词，就会追加大量展示型脚部锚点：`detailed feet`、`detailed toes`、`detailed soles`、`two feet, ten toes`，或“双脚被丝袜包住、五趾清晰”的长段脚部解剖句。
- 这些锚点是给“脚部特写/展示脚底”用的；模型为了满足它们，会在普通站姿/坐姿/脚着地请求里主动把脚抬到镜头前，导致用户看到“明明没写抬脚却脚底对着镜头”。
- 普通站姿同时被当作“脚部展示机会”，提示词越长，脚部权重越高，问题越明显。

### 修复

- 新增 `isRealisticGroundedPose(text, styleId)`，只判定三种写实风格的普通单人落地姿势：`standing`、`sitting/seated`、`walking/stepping`、`feet on the floor/ground`、`双脚着地/站立/坐着` 等，并要求画面确实包含脚/全身。
- 命中时，主流程：
  - 不再追加 `detailed feet / detailed toes / detailed soles`；
  - 不再追加多层 LoRA 袜类脚趾展示句与 `two feet, ten toes` 类放大锚点；
  - 加入 `natural grounded foot placement` 自然语言，明确双脚在身体下方自然落地/垂放、绝不抬向镜头、不把脚底呈给观众；
  - 加入定向负向 `(feet lifted toward the camera:1.3)`、`(feet raised toward the viewer:1.3)`、`(soles facing the camera:1.3)`、`(soles presented to the viewer:1.25)`、`(foot close-up:1.2)`、`(foot in the foreground:1.25)`、`(leg raised toward the camera:1.2)`、`(floating feet:1.2)`。
- **不误伤明确脚部请求**：`foot focus`、`feet focus`、`soles facing viewer/camera`、`foot close-up`、抬腿/翘脚/交叉腿/腿弯曲、低机位/仰拍/鱼眼/特写、深蹲/跪姿/杂技/跳跃、多人请求，以及所有非写实风格都不进入此守卫；原有脚部保护和测试继续通过。
- 这次修复只影响写实三风格的最终生成提示词，其他画风的步骤/参数/底模/LoRA 不变；作品详情仍保留原始关键词。

### 验证

- `qa-realism-polish.cjs` 覆盖三种写实风格的站姿/行走姿势、落地自然语言与全部脚部负向；同时验证显式抬腿/脚底朝镜头/低机位/多人/非写实不被误改。
- 安全 A/B（seed 20270741、768×1024）：提示词明确要求成人女性`standing naturally, both feet flat on the floor, feet on the floor, full body`。
  - v0.7.3 基线的半现实模拟：模型生成坐姿、两只巨大脚底正对镜头并占满前景，是用户描述问题的直接复现；
  - v0.7.4 同一 seed/风格：不再把脚底抬向镜头，人物坐姿自然、双脚从床沿自然垂下；
  - 现实模拟与 UltraReal 的同 seed 对照没有新增抬脚，保持自然落地/自然放置。
  - 证据：`results/realism-v074/20261231/baseline-v073/v073_semirealsimulation_grounded.png` 与 `after-v074/v074_semirealsimulation_grounded.png`（其余风格同名对照与 manifest 同目录）。

## 3. 范围与限制

- 仅现实模拟（`real-simulation`）、半现实模拟（`semi-real-simulation`）、插件现实模拟（`ultrareal`）三种写实风格使用上述脸红颜色与落地姿势约束；其他画风未改。
- 这是 prompt 层的颜色/姿态约束加负向，不是像素级滤镜，也不是对任意 seed/任意姿势的绝对保证。模型对 `heavy blush` 的强度、脚趾细节、身体比例仍会有随机波动；建议对高难度姿势固定 seed 多抽择优。
- 没有生成任何性化、裸露或幼态化测试图；阿黑颜等强烈表情只做了提示词级单元验证；所有实际生成使用成人、完整着装、非性行为安全替代提示词。

## 4. 版本与验证

- 版本：`app/package.json` 0.7.3 → **0.7.4**；README、图文手册（新增 20.20）、内置帮助、`docs/STYLE_TUNING.md`（第 10 节）同步更新。
- 新增 `qa-realism-polish.cjs`（7 项）；原有 `qa-realism-anatomy.cjs`、`qa-realism-fidelity.cjs` 适配新参数后通过；全量 QA、构建、Release 资产哈希与本机安装结果见 `REPORT-v0.7.4.md`。
