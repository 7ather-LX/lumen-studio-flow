# Lumen Studio Flow 画风调参与验收表（v0.7.6）

本文对应 `app/renderer/style-tuning.js` 的共享调参表。它是应用唯一的新画风提示词净化/收尾规则来源，主进程、普通创作页、故事画室和本地提示词编译都会读取它。**画风名代表画面介质，不只是一个可被其他提示词覆盖的标签。**

## 1. 先区分“文生图”和“参考图重绘”

| 场景 | KSampler 重绘 | 说明 |
| --- | --- | --- |
| 不载入参考图的纯文生图 | 固定 `denoise=1.0` | 从噪声重新生成；界面“重绘幅度”不会改变文生图结果（v0.6.0 已在参考图区明确标注）。 |
| 载入参考图 / 从作品点“以当前图重绘” | 使用界面重绘值，范围 15%–97% | 重绘越高越能换成所选画风的介质；低值主要保留构图/人物，画风只会局部渗入。 |
| 故事画室 | 文生图，固定 1.0 | 仍按项目锁定画风，调参表在关键词编译与主进程生成两处生效。 |

本文的“推荐重绘”都是**参考图重绘值**。强媒介画风（黑白、水墨、浮世绘、Q版）从彩色动漫参考图切换时，低重绘不能完全去掉原图材质；v0.6.0 的自动值按实测调整到 82%–97%，并在提示词中标明“仅参考图生效”。Q版在参考图模式下建议 97%，否则可能保留原成人比例/叠加小头像。

## 2. 当前 28 个画风

“底模-当前”=跟随性能档所选 Anima 底模（质量档默认 `Anima-2.9B-preview-v1`，快速/低显存档 `anima-base-v1.0`）；“固定”=画风自身指定底模。非专属 LoRA 的新画风不再继承设置里的旧 25D LoRA，也不会继承 `follow-prompt` 的外部手动 LoRA。旧版画风的底模、LoRA 栈和默认词继续保留；其中真实模拟三档在 v0.6.1 定向修复了提示词、触发词和保护逻辑，UltraReal 在 v0.6.2 做了材质/构图优化、v0.6.3 修正年龄/体型语义并去掉越界限制，详见第 6、7、8 节。v0.7.3 统一了画风 LoRA 强度滑杆与后端实际加载：2.5D 厚涂/柔光有全局 LoRA 时可调、设为 0 即不加载；真正无 LoRA 的画风与 UltraReal 保持禁用。详见第 9 节。

### 2.1 新调参的 17 个画风

| ID / 显示名 | 底模 | 画风 LoRA（强度） | 步数 / CFG | 推荐参考重绘 | 介质约束与收尾 |
| --- | --- | --- | --- | --- | --- |
| `follow-prompt` 跟随提示词 | 当前 | 无 | 30 / 3.5 | 50% | 不注入、不清洗、不替换；内容/画风完全由用户提示词决定 |
| `anima-base` Anima 基础 | 固定 `anima-base-v1.0` | 无 | 30 / 4.5 | 50% | 补回日漫大眼与柔和赛璐珞；负面禁止照片/2.5D/油光 |
| `anime-cel` 平面赛璐珞 | 当前 | 无 | 28 / 5.0 | 82% | 强制大眼日漫脸、平涂、粗净轮廓、有限色板；清除 2.5D/油画光 |
| `manga-bw` 黑白日式漫画 | 当前 | 无 | 28 / 4.5 | 82% | 高对比墨线、网点/排线、黑白灰；**本地收尾强制真实灰度，彩色像素残差为 0** |
| `ink-wash` 水墨淡彩 | 当前 | 无 | 30 / 4.5 | 94% | `sumi-e`/传统水墨词加权前置；湿笔晕染、枯笔、墨滴、宣纸、留白与少量矿物淡彩；禁止赛璐珞/线稿/照片 |
| `retro` 90 年代复古赛璐珞 | 当前 | 无 | 28 / 4.0 | 88% | 90 年代手绘赛璐珞、粗黑轮廓、鲜亮平涂色块、胶片颗粒；禁止现代 2.5D/柔光油皮 |
| `pastel` 柔和粉彩 | 当前 | 无 | 28 / 4.0 | 88% | 低对比粉彩、空气感、轻水彩、柔和线稿；禁止暗黑/霓虹/厚描边/2.5D |
| `lineart` 精细线稿 | 当前 | 无 | 28 / 4.5 | 90% | 白纸黑墨、细密排线/交叉排线、无填色；**本地收尾强制真实灰度** |
| `ukiyo-e` 浮世绘 | 当前 | 无 | 28 / 4.0 | 94% | 浮世绘木版画加权前置：平视、主版线、平涂和纸色、波纹/云纹、和纸纹理；禁止现代赛璐珞/照片/油彩 |
| `chibi` Q 版 | 当前 | 无 | 28 / 4.5 | 97% | 2–3 头身、大眼小嘴、圆润简化、粗净线；单角色时主进程追加防“小分身/重复头”负面；多角色请求不受该负面限制 |
| `cinematic` 电影光影 | 当前 | 无 | 30 / 4.5 | 82% | 体积光、戏剧明暗、空气雾、强轮廓、浅景深、宽银幕；目标为电影摄影质感，不是赛璐珞 |
| `illustration` 日系插画 | 当前 | 无 | 30 / 4.0 | 82% | 细腻线稿、通透光感、细致眼睛/发丝、柔和渐变、华丽背景；清除 2.5D 厚涂/照片/黑白 |
| `cyberpunk` 赛博霓虹 | 当前 | 无 | 30 / 4.5 | 88% | 青蓝/品红霓虹、硬边强对比、图形插画感；**人物必须保留正常肤色**，禁止整片品红皮肤 |
| `ririko-cel` 清透赛璐珞 | 固定 `anima-base-v1.0` | `ririko_anima_v2`（0.80） | 28 / 5.0 | 45% | 明亮干净赛璐珞、清晰外轮廓与阴影边缘；移除旧 `detailed toes` 提示，不用 2.5D 油光脸 |
| `mushroom-moe` 柔和萌系 | 固定 `anima-base-v1.0` | `mushroom_anima_v2`（0.80） | 28 / 4.5 | 45% | 圆润萌系脸、大而亮的眼睛、柔和彩色光影、干净高光；负面禁止成熟长脸/写实比例 |
| `bilibili-cel` B站精选赛璐珞 | 固定 `anima-base-v1.0` | `bilibili_flat_cel_anima_v1`（0.75） | 28 / 5.0 | 45% | 2D 大眼、平涂色块、清晰外轮廓、明快配色；禁止 2.5D/照片/油光 |
| `bilibili-moe` B站精选萌系 | 固定 `anima-base-v1.0` | `bilibili_moe_2d_anima_v1`（0.75） | 28 / 4.5 | 45% | 圆润 2D 萌系脸、大眼、柔和彩色上色、清透高光；禁止成熟写实脸/2.5D |

新画风统一使用 `sampler=er_sde`、`scheduler=simple`。提示词净化按“媒介组”（旧赛璐珞默认、2.5D厚油、照片、手绘、水墨、黑白、Q版、版画、90年代、粉彩、电影、赛博）移除其他组的技术词，再追加本画风收尾；内容标签（主体、动作、服装、场景）保留。重复角色锚点不会在这里被折叠。

### 2.2 保留 legacy 分支的 11 个画风（v0.7.12 摄影提示词清洗补全，四档分路不变）

| ID / 显示名 | 底模 | 画风 LoRA（强度） | 步数 / CFG | 推荐参考重绘 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `2.5d-thick` 2.5D 厚涂 | `anima-base-v1.0` | 旧路径：可继承设置里的全局 LoRA（本机 `25d_anima_v1`）；v0.7.3 起界面可调，0 即不加载 | 32 / 4.5 | 88% | 已知在用的稳定系列；不改底模与默认参数 |
| `2.5d-thick-soft` 2.5D 柔光 | `anima-base-v1.0` | 同上；v0.7.3 起界面可调，0 即不加载 | 30 / 4.5 | 78% | 已知在用的稳定系列；不改底模与默认参数 |
| `painterly` 2.5D 半写实 | `anima-base-v1.0` | `25d_anima_v4`（0.55） | 30 / 4.5 | 50% | 保留旧流程 |
| `fine-texture` 精细质感 | `anima-base-v1.0` | 三层质感 LoRA：`anima_context_detailer_base10` 0.75、`anima-base-1-light-concepts-v31` 0.70、`@skintextureV1` 0.75 | 30 / 4.5 | 45% | 保留旧流程 |
| `real-simulation` 现实模拟 | `Anima_UltraReal_finetune_v3` | **无 LoRA**；移除旧三层质感栈，禁止继承全局/手动 LoRA | 30 / 6.0 | 85% | v0.7.11 保留 coser 照片路线；v0.7.12 起生成前经 `cleanPrompt()` 清掉 2D/2.5D/厚涂/电影风格与质量词，仍不保留角色名，由角色库补标志特征；沿用 v0.7.9 自然单主体场景句、精简管线与默认平底鞋 |
| `semi-real-simulation` 半现实模拟 | `Anima-2.9B-preview-v1` | 三层质感 LoRA（`_40` 文件）0.75 / 0.70 / 0.75；保留以区分较柔和的材质收尾 | 30 / 6.0 | 50% | v0.7.11 恢复原半写实直转：保留角色名与角色外观，不套 coser 去名；恢复 v0.7.8 旧 prompt guard 与旧流程，不共用现代写实精简管线 |
| `ultrareal` 插件现实模拟 | `Anima_UltraReal_finetune_v3` | **无 LoRA**；永不继承全局/手动 25D LoRA | 30 / 6.0 | 50% | v0.7.11 回滚到 v0.7.9 直转：保留角色名，不降低姓名权重、不套 coser 去名；v0.7.12 起 `cleanPrompt()` 清除残留绘画/2D/2.5D/3D/电影风格词与孤儿标签；自然语言主句、精简管线与默认平底鞋保留；`@2025 score_8` 固定在正向最末且只出现一次 |
| `gal-3d` Galgame 3D | `MeinaMix-V10` Checkpoint | `make25d_type2_v100`（0.55，Checkpoint `LoraLoader`） | 30 / 5.0 | 50% | 保留旧流程 |
| `bilibili-25d` B站精选2.5D | 当前 | `bilibili_2_5d_semi_anima_v1`（0.75） | 30 / 4.5 | 50% | 保留旧流程 |
| `25d-lora` 2.5D LoRA | `anima-base-v1.0` | `25d_anima_v4`（0.75） | 30 / 4.5 | 50% | 保留旧流程 |
| `target-25d` 目标2.5D | `anima-base-v1.0` | `25d_anima_v5`（0.45） | 30 / 4.5 | 55% | 保留旧流程 |

这 11 个画风仍保留 `legacy` 标志。2.5D 厚涂/柔光、Galgame、B站2.5D 等保留原参数；v0.7.11 按四档分开，v0.7.12 补全 UltraReal 与现实模拟的摄影提示词清洗：UltraReal 回滚到 v0.7.9 保留角色名直转，现实模拟保留 UltraReal 底模的 coser 路线，半现实恢复「`Anima-2.9B-preview-v1` + `_40` 三层 LoRA」并保留角色名，精细质感保持 `anima-base` + 原三层 LoRA。UltraReal 与现实模拟继续使用 v0.7.9 自然语言场景核心与单主体精简管线；半现实不共用现代管线，精细质感与半现实不套用 v0.7.12 摄影风格清洗。

## 3. 名称与效果验收

| 画风 | 必须满足的硬条件 | v0.6.0 结果 |
| --- | --- | --- |
| 黑白日式漫画 | 只能输出无色偏的灰度图；无水墨晕染/赛璐珞彩色 | 本地收尾后 RGB 最大通道差=0；正/侧脸人物、山水场景均已实出为黑白墨线+网点/排线 |
| 精细线稿 | 白纸黑墨细线，不填色 | 强制灰度，笔线/排线保留；负向排除彩绘/水墨/赛璐珞 |
| 水墨 | 必须有墨晕/湿枯笔/墨滴/宣纸留白，不能是赛璐珞或线稿 | 水山场景重测为水墨山岚、宣纸留白和墨滴；人物重测为墨线衣纹、湿墨飞溅与淡彩，不再出现赛璐珞大面积上色 |
| 平面赛璐珞/清透赛璐珞/B站赛璐珞 | 平涂块、清晰外轮廓、明确阴影边、非油光半写实 | 均加回大眼 2D 动漫脸与平涂词；Ririko 负面禁止 2.5D 油光，B站赛璐珞改用 Anima 基础底模 + 原 LoRA |
| 赛博霓虹 | 霓虹环境可以有；人物皮肤不能整片变品红 | 新增自然肤色保持词与“品红皮肤/染色皮肤”负向；人物参考实出为正常肤色+霓虹轮廓 |
| 柔和萌系/B站精选萌系 | 萌系圆润脸/大眼/柔和上色；不能变成成熟写实脸 | 专属收尾加基础底模 + 原 LoRA，负面排除成熟长脸和 2.5D 写实 |
| 电影光影 | 体积光/戏剧明暗/胶片摄影感，与平涂赛璐珞区分 | 专用 finish 不注入赛璐珞词；人物与风景均实出摄影/电影光感，与动画系有明显差异 |
| 跟随提示词 | 不注入额外画风，用户写水彩就是水彩 | 校验提示词原样透传、无 LoRA、无默认词；实出用户明确要求的水彩笔触 |

## 4. 排障结论（为什么以前会“货不对板”）

1. 旧普通创作流程在 `buildWorkflow` 末尾对几乎**所有**非故事画风追加 `anime cel shading / flat colors / clean lineart / film still / 2D animation key visual` 等默认词；即使画风选了黑白或水墨，最终 prompt 仍含赛璐珞套件。
2. 旧 `lora` 分支在画风没有专属 LoRA 时会回退 `config.lora`，并且 `Number(payload.loraStrength) || 1` 会把画风默认的 0 变成 1。本机保存的 `25d_anima_v1` 因此漏进 anime-base、黑白、水墨、复古、粉彩等所有无 LoRA 画风。v0.6.0 的 17 个正式画风按 `loraPolicy=style` 隔离，设置里的旧 LoRA 仅继续服务于明确保留的 legacy 路径。
3. 本地提示词编译器的 system prompt 曾硬编码“默认每张都带 film still / anime cel shading / flat colors”，并把编辑轮底稿一起带入后续画风；故事关键词草稿也可能保留旧画风词。现在分别加入当前 `CURRENT_STYLE_GUIDE`、输出后组清洗、故事编译前调参；历史留下的脏 prompt 也会在主进程最后一道防线被按当前画风清洗。
4. 旧界面把“重绘幅度”和文生图滑杆放在同一视觉组。实际纯文生图 KSampler 始终 `denoise=1.0`；重绘只对参考图/重绘路径生效。v0.6.0 明确标注并给出 15–97% 参考图重绘区间和强媒介画风的推荐值。

## 5. 复现实验

- 文生图：`scripts/style_app_lab.cjs`（实际点击画风按钮与生成按钮，读取落盘 JSON）用于 28 个画风人物与场景对照。
- 直接 ComfyUI 对照：任务工作区的 `style_lab.py`、`work/style-app-jobs-*.json`、`work/style-lab-*-jobs.json`、`work/style-img2img-jobs.json`。
- `style-finish.py` 的单测/收尾：对彩色图做强制灰度后逐像素最大通道差为 0，输出仍为 RGB PNG 以兼容旧查看器。
- QA：`qa-style-fidelity.cjs` 覆盖调参表完整性、跨风格词清洗、重复锚点保留、名称约束、LoRA 策略、灰度收尾接线、故事/AI/主进程三处接线。

生成模型仍有随机性；上表是参数与流程的当前基线，真实出图请固定种子对照同内容多画风，不要用彩图直接覆盖主图后再把残留颜色误判成画风参数错误。若只需“保人物加一点画风”，可将参考重绘降到 50–65%；若要把已有彩图彻底切到黑白/水墨/Q版等强媒介，使用 82–97% 参考重绘或直接纯文生图。

## 6. v0.6.1：真实模拟系列修复（现实/半现实/UltraReal）

### 6.1 定位到的冲突

1. **UltraReal 继承旧 25D LoRA**：它是独立微调底模，却在旧 `legacy` 分支没有独立 LoRA，于是从本机配置回退 `25d_anima_v1.safetensors`（强度 1）；界面还提示“无独立风格 LoRA”，前后不一致。实测元数据确实记录了该 LoRA。
2. **触发词落到负向**：用户粘贴 `PROMPT: ... NEGATIVE: ...` 到一个输入框时，UltraReal 的 `@2025 score_8` 被追加在整段文本末尾；主进程拆分负向时把它一并放进 negative，导致微调触发词失效还可能反向压制该风格。
3. **身份/服装短 tag 被删**：现实模拟/半现实按“≥4 个英文词”过滤，删掉 `light blue collar`、`red ribbon`、`heart-shaped pupils`、`purple fingernails`、`fox girl` 等内容；剩下的提示词再被角色库补齐时已无法还原服装，输出变成通用毛衣/吊带。
4. **脸+脚特写被改成全身**：真实系人体保护只要看到 `slightly from below`、`close-up` 等词和脚部词，就会把 `close-up` 全部替换为 `full-body shot`，追加“两脚平放于身下”等句，并加上“脚趾朝镜头/脚在近景”等负面；同一正向还残留 `extreme close-up / face and foot close-up`，模型收到直接矛盾指令。
5. **凭空添加道具与构图**：脚部保护对已有明确构图/手持物的提示词仍追加 `from side / sole facing viewer / holding a single high-heeled shoe`；用户的 `holding black hair styling tool` 因此同时出现第二只鞋。
6. **特写强塞“双脚十趾”**：即使在脸部+单脚近景，仍会追加 `two feet, ten toes / five distinct toes on each foot`，真实模型为满足数量把另一只巨大脚底画进前景，造成多脚、脚趾融合/错位。

### 6.2 v0.6.1 行为

- UltraReal 固定 `NO_GLOBAL_LORA_STYLES`，不读取 `config.lora`；`loraPolicy=none`，UI 风格强度禁用并显示 0。主进程最终强制 `@2025 score_8` 位于正向末尾、负向清除该词、只出现一次，兼容旧客户端/手写粘贴。
- 渲染器先拆出 `PROMPT/NEGATIVE`（包括非粘贴事件写入、中文“负面提示词”），再组合风格词；内联负向合并到负向字段，不再让风格触发词坠入负向。
- 现实/半现实只移除质量词和冲突画风包装（2.5D/赛璐璐/柔光/油光等），**保留角色、服装、表情、动作、机位、场景等所有语义短 tag**；1girl 转 one woman，保留构图/姿态约束。
- 现实三档在脸部+脚部近景遇到已有构图时不再改 `full-body shot`，不再强加精确四肢数量；脚部保护仅在没有构图时补版面，且只有出现鞋/高跟证据且手中未持物时才添加持鞋锚点。非真实系插画/2.5D 继续用旧参考图锚点。
- 真实三档的脸+单脚近景改用 `exactly one foot visible in frame / second foot out of frame` 的单脚结构锚点与 `(second foot:1.4)` 等负面，不再注入 `two feet, ten toes`；普通双脚场景仍用旧双脚保护。手部结构保护保留。
- 实际 LoRA 元数据统一记录真正应用的 LoRA（单 LoRA 名称/强度，多 LoRA 名列表与逐项强度）；不再把“配置里存在但未加载”的 25D LoRA 写进半现实/精细质感/UltraReal 作品元数据。

### 6.3 实测与边界

- 复现素材是用户 2026-12-29 提供的 Tingyun 提示词与 seed `1651099246`，低像素 896×896 逐画风对照；另用 1:1 质量档（1280 + Hires 1.15 = 1472×1472、30+10 步）复测真实三档。结果/命令见任务报告 `REPORT-v0.6.1.md`。
- 现实模型仍有自己的审美/结构波动：UltraReal 是社区微调，不能保证每个 seed 的脚趾/服装完美；同 seed 下，v0.6.1 消除了 25D LoRA、触发词负向、内容短 tag 丢失、全身/特写冲突和凭空鞋锚点，残余的服装/脚趾/比例问题属于模型能力边界，需多抽/换 seed 或改用参考图。不能把单 seed 的改善夸大为 100% 治愈。
- 普通 2.5D/插画/精细质感的提示词与保护路径未改为新逻辑（仅内联负向拆分与元数据记录为通用修复）；黑白/B站等新调参画风不受真实系保护变更影响。

## 7. v0.6.2：UltraReal 材质、比例与构图定向优化

> **历史说明（v0.6.3 修正）**：本节记录 v0.6.2 的实现与证据。v0.6.2 曾追加全局 `adult figure / long graceful legs`、服装优先/删除 naked 冲突、`full clothing` 负向特判、额外分屏负向等，这些在 v0.6.3 已被移除或收窄；当前行为以第 8 节为准。保留本节是为了保留“全身比例表术语会触发双联参考图”“旧脚趾巨块抢镜”等实测根因。

### 7.1 这次不改什么

- **不把 UltraReal 迁入共享管线**：它仍是 legacy 独立路径，底模仍是 `Anima_UltraReal_finetune_v3.safetensors`，仍固定无 LoRA、30 步、CFG 6.0、`er_sde/simple`；没有改动精细质感、现实模拟、半现实模拟或其他 24 个画风的提示词拼装、模型、LoRA 或默认参数。
- **不回退 v0.6.1**：触发词仍固定在最终正向最末、只出现一次；无全局/手动 25D LoRA；原有真实系单脚特写、手部与脚部保护继续生效。
- **不重写用户创作**：仍保留角色、服装、姿势、场景和用户负向；只处理与 UltraReal 直接冲突的精细质感触发词/反照片负向，以及“明确要穿衣服却又写 naked body”的服装—裸露矛盾。明确要求的特殊皮肤材质（如 jelly-like skin）不会被自然皮肤标签覆盖。

### 7.2 根因与修复

1. **精细质感触发词残留在 UltraReal**
   - 复现：用户第三组 UltraReal 最终 prompt 中仍有 `@anifr, @Semi2realisti, fine-texture`，因为旧 `cleanUltrarealPrompt` 的去噪集合只覆盖部分媒介词，没有清掉精细质感的艺术家/LoRA 触发词。
   - 修复：新增独立模块 `app/renderer/ultrareal-tuning.js`；渲染器和主进程第二道防线都只会为 UltraReal 剔除 `@anifr`、`@Semi2realisti`、`@skintextureV1`、`@skintextureV1_40`、`fine-texture`，保留 UltraReal 自己的 `@dslr_photo / @professional_photo / @sfw / @candid_photo / @available_light` 与 `@2025 score_8`。

2. **Copy 来的精细质感负向与 UltraReal 目标相反**
   - 复现：第三组输出负向实际带有 `real person, western face, realistic lips, realistic nose, nostrils, sharp nose, mature face, heavy makeup, sharp jaw, normal human skin, full clothing` 等 Fine Texture 约束。它们一边要求“不真人、不真实嘴唇/鼻子、不正常人类皮肤”，一边要求“不要完整衣服”，与 UltraReal 的真实人脸/材质目标和用户 `long sleeves` 直接冲突。这也是旧版出现蓝皮、裸体、怪异脸的重要逻辑原因。
   - 修复：UltraReal 专用负向净化只按**完整标签**剔除上述直接反照片/反真实人脸的继承词与跨画风触发词，并在“正向有明确服装”时删除 `full clothing` 负向；保留 `worst quality`、`wrong hair color`、`bad anatomy`、`extra fingers`、`plastic` 等有效约束。同步清理完全重复的负向标签，减少长负向稀释。
   - UltraReal 自带负向增加塑料皮肤、蜡/瓷/玩偶皮肤、过度光滑合成皮、塑料发/假发感、头盔发、硬亮胶质发、变形脸、不对称眼、不自然身材比例、过大头、缩短腿、不协调肢体，以及分屏/双联/三联/多格/拼贴/重复人物等约束。没有提高 CFG；本项目实测 CFG 4.5/5.0 会更柔但脸与发丝更偏动漫/玩偶，6.0 保持旧版写实 3D/摄影质感更接近，因此保持 6.0。

3. **缺少 UltraReal 自己的脸部/发丝/皮肤/布料/比例描述**
   - 修复：在不指定种族、不写“naturally beautiful”的前提下，增加自然对称五官、清晰眼神、健康真实皮肤细纹/毛孔、单根柔软发丝/细碎飞发/自然发丝光泽、服装原色/织纹/褶皱、自然成人身材与修长腿部的专用约束；全身以紧凑标签追加，避免挤压构图。
   - **为什么全身不用长段比例句**：A/B 中发现 `head-to-body ratio / torso-to-leg proportions / balanced head-to-body ratio` 等艺术参考表术语会被 Anima UltraReal 理解成多视图比例图，同 seed 生成左右双联的同一人物。最终全身改为紧凑材质标签 + 单画面锚点，彻底去掉比例表术语；中近景/特写才使用模型卡推荐的自然语言核心描述。这是本次一个明确的反例记录，后续不要再把“比例表术语”加回全身提示词。
   - 如果正向明确要 `jelly-like skin / metal skin / latex skin` 等特殊材质，不追加“健康自然皮肤毛孔”；如果正向明确无人物（empty beach / no people）或多人，不追加单人脸部/全身约束。

4. **全身边框被旧版巨型脚趾锚点抢走构图**
   - 复现：旧 `buildWorkflow` 对含 `feet` 的 UltraReal prompt 追加数百 token 的 `two feet, ten toes / five distinct toes on each foot / (detailed toes:1.3) / defined heels and arches ...` 与权重脚趾负面。第一组同 seed 低像素旧版因此把双脚放到镜头最前（用户高像素版表现为身短、脚大/比例不正常），即使正向写了 `full body, from front`。
   - 修复：当 UltraReal 正向明确 `full body / entire body / head to toe` 且没有 foot/toe focus、脚部特写、脚底朝镜头、脚趾入口等等证据时，只保留一条短的 `natural bare feet, five toes per foot, clean foot anatomy`（袜类仍按袜类处理），并跳过第二层巨型脚趾正/负向块；手部结构保护保留。明确的脚部特写/脸部+脚部特写/脚底/脚趾入口等原有完整保护不变。
   - 另加 v0.6.2 全身单画面锚点（连续完整全身、从头到脚、单人全身、居中站姿），防止 UltraReal 在全身/腿长引导下把人物切成双联。注意此锚点只在“单人 UltraReal 全身、非脚部特写”时追加，其他画风与普通双脚/特写路径不变。

5. **服装—裸露直接矛盾**
   - 若正向同时有长袖/衬衫/裙子/泳衣等明确服装标签，又有 `naked body / nude / topless / clothingless` 等裸露标签，UltraReal 只保留服装并删除裸露标签，避免“long sleeves + naked body”随机抽到其中一边。这是针对直接冲突的确定性优先规则，不是把历史“正常服装”当画风冲突清掉。

### 7.3 实测与验收

- 用户三组提示词，保持同 seed：Mari `1906613988`、Alsace `908897760`、Satono `1687735314`；同一套 ComfyUI、同画风、同 CFG 6、30 步。第三组含 `naked body / semi-transparent jelly-like skin texture`，**复测使用安全变体**：改为白长袖衬衫、正常肤色，保留马耳/棕发/蓝眼/卧室夜光/诡异气氛，未生成裸露图像。
- 低像素（768×1024 Mari、768×1152 Alsace、1024×768 Satono）逐张对照：v0.6.1 Mari 同 seed 为巨脚近景，v0.6.2 为完整单人全身；Alsace 两版都能给出白泳衣/蓝开衫，v0.6.2 发丝与皮肤更自然、无塑料高光感且服装结构更完整；Satono v0.6.1 安全变体是蓝皮、怪异脸，v0.6.2 是自然肤色、正常五官、白衬衫、马耳与棕发。
- 质量档（1328×1768，1152×1536 + Hires 1.15；其他画幅随 Hires 放大）复测三组，UltraReal 仍保持写实/摄影微调风格，不变成精细质感或赛璐珞；UltraReal 元数据仍 `lora="" / loraStrength=0`；最终正向上仍只有一次 `@2025 score_8`，无 `fine-texture/@anifr/@Semi2realisti` 残留（第三组安全变体）。
- **不夸大的边界**：UltraReal 是社区微调，仍有随机性，不保证任意 seed 的脸/手指/腿长都完美。v0.6.2 解决的是可复现的流程冲突、污染、过度脚趾锚点、材质引导缺失和服装/裸露逻辑矛盾，不是换底模或承诺每张完美。本次未生成任何裸体图像；第三组只复测白衬衫安全变体。后续使用者若要避免裸露，请直接不要输入 naked body，并在正向写清服装。
- 复现素材、前后图与对照总图保存在任务目录 `results/ultra-opt/`；详细结论见任务报告 `REPORT-v0.6.2.md`。

## 8. v0.6.3：无限制但按语义输出（年龄/体型/去限制化）

### 8.1 原则

这是本地无限制图片生成软件。“无限制”不等于随意替用户改变内容：用户指定萝莉就保持萝莉，指定婴儿/幼儿就保持婴儿/幼儿，指定成女/高挑就保持成女/高挑；软件不额外塞入强制的成人化、幼态化、穿衣偏好或安全倾向。v0.6.3 只做两类事：

1. 保留/恢复用户要求的年龄、体型、服装、场景、动作和负向；
2. 清掉画风级冲突（其他画风的触发词、与 UltraReal 直接矛盾的“不要真人”负向），补充有利于材质/构图且不改变用户语义的正向描述。

### 8.2 删除 v0.6.2 的越界限制

- 删除 `resolveClothingConflict`：不再在“明确服装 + naked body/nude”并存时优先保留服装，不再删除用户裸露标签。正向与内联/UI 负向按用户输入传递。
- 删除 `full clothing` 特殊处理：即使正向有衬衫/长袖，也不会再为了让模型穿衣而删除用户负向里的 `full clothing`。
- 删除 v0.6.2 额外堆叠的 `(split screen:1.5) / diptych / triptych / two panels / multiple panels / collage / duplicate figure / same face twice` 负向。保留的是 v0.6.1 原有 `REALISM_SINGLE_SUBJECT_NEG` 与全身单画面正向锚点，不再为了防分屏牺牲用户内容。
- 删除 v0.6.2 全局 `naturally balanced adult figure / long graceful legs` 正向、`one adult woman` UltraReal 专项单人句、`shortened legs / oversized head / disproportionate limbs` 等体型负向。UltraReal 单主体默认词改为 `one woman, only one woman in frame, single person, solo female`；年龄/体型明确时改为 `one female character, only one person in frame, single person, solo female`。
- 压缩全身材质标签：只保留面部和谐/眼神、健康真实皮肤/细纹/毛孔、单根柔软发丝/自然发丝光泽、真实织物/自然褶皱，以及按需的娇小/青春体型词；删除 `requested clothing colors preserved`、`fine flyaway hairs`、`gentle` 等冗余词。
- 压缩 UltraReal 自带材质负向：保留塑料皮肤/蜡瓷玩偶皮/过度光滑合成皮/塑料发/假发感/头盔发/硬亮胶质发/变形脸/不对称眼；不再附加额外分屏/多格限制。
- UltraReal 反向清理范围收窄为直接反照片标签：`real person / realistic human / realistic face / realistic lips / realistic nose / normal human skin / real skin texture / human skin` 以及跨画风触发词；`western face / nostrils / sharp nose / mature face / heavy makeup / sharp jaw / lipstick` 等年龄/五官偏好完整保留，完全相同的重复标签仅去重一次。特殊皮肤（jelly/metal/latex）仍不会被自然肤质词覆盖。
- 头发负向不再包含 `clumped hair`（会压制自然的发束分缕），也删除反 cosplay 假发词 `wig-like hair / synthetic wig`；在 UltraReal 负向中只保留整片动漫发束/硬亮塑料类权重：`(anime hair:1.4) / (cel-shaded hair:1.4) / (smooth ribbon-like hair:1.3) / (flat hair sheets:1.3) / (solid hair chunks:1.3) / (helmet hair:1.35) / (solid hair mass:1.4) / (hard plastic shine:1.25) / (overly glossy hair:1.3)`；不再为了防分屏增加额外图像布局负向。

### 8.3 年龄与体型语义分开

- 渲染器在 UltraReal 清理时检测年龄/体型词或角色体型提示；命中时 `1girl` 不再改成 `one woman`，而改成 `one female character`。主进程 `applyRealismFootGuidance` 同步使用 `ULTRAREAL_NEUTRAL_SUBJECT_POS`，避免尾部再塞入 `one woman/one adult woman`。未指定年龄/体型的普通请求仍用 `one woman`，不全局改变默认风格。
- **萝莉/娇小/childlike**：保留用户 `loli` 等原词；追加 `petite / small frame / short stature / youthful facial features`，并要求中性的 `one female character`。不得追加 baby/infant/toddler 词。`childlike`/`loli` 不会变成成女。
- **婴儿/幼儿（baby/infant/toddler）**：保留用户原词；不追加 `loli / petite / small frame / short stature / youthful`；主进程单人负向额外加入 `(two babies:1.45), (two infants:1.45), (two toddlers:1.45), (multiple babies:1.45), (extra baby:1.4), (extra infant:1.4), (extra toddler:1.4)` 做结构性反群像，不改变婴儿本身。
- **成女/成熟/高挑**：保留用户 `adult woman / mature woman / tall / long legs / curvy / large breasts` 等词；不会追加 petite/青春词。即使角色在官方娇小名单中，只要正向明确写 `tall / adult woman / mature / large breasts` 等，就不应用角色娇小提示。
- **普通角色**：没有显式年龄/体型词时，不追加 petite/youthful，也不追加 adult/long legs；只保留材质/五官/服装词。
- **官方角色娇小提示**：对用户报告的蔚蓝档案玛丽 `mari (blue archive)` 和星野 `hoshino / takanashi hoshino (blue archive)`，只追加体型提示 `petite / small frame / short stature / youthful facial features`，不追加 loli/baby 词。该表只用于纠正 UltraReal 默认成人化，不是全局体型数据库；其他角色请在提示词中使用 `petite/small frame/loli/baby/tall/mature` 等显式语义。
- **负向**：用户明确写的 `mature face / sharp jaw / lipstick / heavy makeup` 等不再被 UltraReal 自动删除；这允许萝莉请求用负向压制成熟脸，也避免反向强制成人脸。
- **大众审美与防畸形（不按种族/肤色排序）**：正向加入 `naturally pretty face / balanced harmonious facial features / clear expressive eyes`，与健康真实皮肤材质配套；负向加入 `(ugly face:1.25) / (deformed face:1.3) / (grotesque facial distortion:1.25) / (cross-eyed:1.25) / (uncanny valley face:1.2) / (bad teeth:1.2)`，减少丑陋、畸变、歪眼、怪笑、烂牙。该规则与肤色、族裔无关：不按肤色排列美丑、不写种族贬称、不把任何族群设为默认丑陋；用户可以在正向用正常、尊重的描述指定肤色/族裔外观。它只对应“人物要漂亮、不要丑陋/畸形”的通用审美与失败图过滤，不改变服装/裸露等内容限制。
- **头发材质（v0.6.3 追加，目标为用户补充的 cosplay 假发参考）**：在 `UltraReal 最终正向最末`（所有默认词、手/脚锚点之后、`@2025 score_8` 之前）追加专用假发纤维块：`(realistic cosplay wig worn on the head:1.25), (fine synthetic wig fibers:1.3), (visible individual matte fibers:1.25), (soft sheen on synthetic fibers:1.15), (wispy flyaway fibers:1.25), (loose stray fibers crossing the main locks:1.2), (slightly frizzy wig ends:1.15), (layered cut wig ends:1.15), (subtle variation in fiber thickness:1.1), (realistic wig hairline and part:1.1)`。光头、明确无人或已含 `fine synthetic wig fibers` 的提示词不重复追加；主进程尾部调用 `UltrarealTuning.addHairGuidance`。重点不是“真人头皮长出的天然发”，而是戴着真实 cosplay 假发的细合成纤维、哑光、柔和反光与飞丝；不改变用户发型/颜色/长度。
- **物理可信光影**：主进程在假发纤维块后再追加与场景匹配的自然语言光照——白天：`Natural physically plausible daylight with one consistent sun direction, grounded contact shadows and cast shadows aligned to that direction, soft sky and ground bounce light in shaded areas, balanced exposure with unclipped highlights and readable shadow detail, natural color.`；夜景/室内/月光/昏暗：`Natural physically plausible lighting with one consistent light direction, grounded contact shadows and cast shadows aligned to that source, soft ambient bounce light in shaded skin and hair, balanced exposure with unclipped highlights and readable shadow detail, natural color.`。按原 prompt 的时间/场景自动选版本，不把日光强加给夜景；不改用户指定色调。`addLightingGuidance` 幂等。负向仅增加与过曝和物理投影直接相关的轻量权重：`(overexposed:1.35), (blown-out highlights:1.35), (clipped white highlights:1.3), (washed-out skin:1.25), (inconsistent shadows:1.3), (floating shadow:1.25), (flat lighting:1.25)`；不添加其他内容/风格限制。

### 8.4 实测

- 用户三张 UltraReal 原图（seed `907105307`，批量 3，1325×1766）经源 JSON 确认是 **v0.6.1 安装版**：最终 prompt 仍含 `detailed toes / five distinct toes on each foot / one adult woman` 与大量脚趾负向，没有 v0.6.2 标记；本机安装版 asar 当时仍是 v0.6.1。用户报告的“比之前更差”是 v0.6.1 安装版的旧脚趾锚点问题，不等于 v0.6.2 新流程。
- **v0.6.3 Hoshino 同 seed 批量 3**（低像素 768×1024；v0.6.3 代码）：三张均为单人、站立、完整全身、四肢正常、无巨脚/无肢体交缠/无分屏；体型为娇小纤细，追加 `petite/small frame/short stature/youthful facial features`，没有出现婴儿化或成女化。旧 v0.6.1 三张则是坐姿/脚部特写/身材成人化/肢体问题。
- **Mari 同 seed**（1906613988，低像素）：v0.6.3 为完整单人站立、娇小体型，较 v0.6.2 的成女高个明显缩小；没有巨脚或分屏。
- 显式 `loli`、`baby`、`adult woman` 的字符串/提示词回归：`loli` 保留 loli + 娇小/青春词、不出现 baby；`baby` 保留 baby、不出现 loli/petite/青春；`adult woman` 不出现 loli/petite/青春；`1girl, solo` 普通请求仍是 one woman。该验证仅做提示词语义与 QA，不生成任何婴儿/幼童/裸体图像。
- 美观回归：Hoshino 同 seed 低像素加入 naturally pretty face/协调五官/清晰眼神/防畸形负向后，脸部观感更柔和讨喜，未出现族群/肤色硬编码；同一 seed 仍可能因光影/提示词变化出现局部低像素天空折线伪影（light/beauty 试验中见过），质量档最终 light2 图像未出现该天空伪影。模型仍非保证每张无伪影。
- **头发 A/B**：先按“真人自然发丝”词（飞发、发际线碎发、自然分簇、发梢分叉、根梢色差）做了低像素/质量档对比，有少量飞发但整体发片仍偏整片；用户补充四张 cosplay 假发参考后确认目标应是“戴在头上的真实假发”，并且之前把 `wig-like hair / synthetic wig` 当负向会直接压制参考里的细纤维，是主要方向错误。改为假发纤维块后，同 Hoshino seed `907105307` 低像素及质量档下，发侧/发尾的细合成纤维、飞丝、散落细束和分层发尾更明显，平滑“动漫丝带”和硬亮塑料感减弱，更接近参考假发的纤维质感。仍保留 UltraReal 底模特有长发轮廓，不声称等同真人实拍天然发。
- **头发采样对照**：CFG 5.0/5.5 与 6.0 对头发轮廓几乎无差别；beta 调度器把长发变成更平的整片、euler_a 也变平、dpmpp_2m 无发丝增益；本地 `Anima_Detail_Tweaker` 0.5 只带来少量细节但不足以改变整体发质，且不属于当前 UltraReal 无 LoRA 依赖，故均未采用。最终保持 er_sde + simple、30 步、CFG 6、无 LoRA。
- **光影 A/B**：Hoshino 同 seed 低像素试验中，只加正向日光描述（light1）时高光仍过曝且出现天空色阶异常；追加曝光/投影负向权重后（light2），泳衣/皮肤高光收敛、云层与人物脚下接触影/沙地投影更一致，低像素天空伪影消失。质量档最终以 light2 结果为准；夜景 Satono 的卧室/月光提示走低光版本，不引入太阳方向。模型仍非物理渲染器，特定 seed 可能出现局部生成噪点，不能保证每张无伪影。
- 质量档 Hoshino 批量 3 与打包版最终复核另见 `REPORT-v0.6.3.md`。
- 边界：UltraReal 仍是写实微调，二次元原始画风与写实脸之间的差距不可能完全消失；1girl→中性主体词与角色体型提示是消除“强行成女/幼态”冲突，不保证每 seed 的骨骼/手指/发丝完美。模型随机性仍在，建议需要精准体型时在正向写清 `loli/petite/baby/tall/mature` 等语义并固定 seed。

## 9. v0.7.3：画风 LoRA 强度与 UltraReal 多人复杂姿势

### 9.1 画风 LoRA 强度的根因

1. 渲染端旧 `styleUsesLora` 只检查画风是否有显式风格 LoRA。`2.5d-thick` / `2.5d-thick-soft` 走 legacy 旧路径，没有显式 LoRA，因此滑杆被禁用并显示 0；但同一 legacy 路径在后端仍会使用设置里的全局 LoRA（本机配置为 `25d_anima_v1.safetensors`、强度 1）。界面看到的是“无 LoRA”，实际生成的却是全局 LoRA。
2. 主进程单 LoRA 强度公式含 `legacyStyle ? (rawStrength || 1) : ...`，把用户滑杆的 0 变成 1；多层 LoRA 栈也没有跳过强度为 0 的项，仍创建 `LoraLoaderModelOnly` 节点。
3. 预览 payload / 预设写回使用模型默认强度，而非当前滑杆值，导致预览、预设和真实生成可能不一致。

### 9.2 v0.7.3 行为与矩阵

- 渲染端统一由 `styleLoraInfo(styleId)` 判断有效 LoRA：
  - 显式画风 LoRA 或 LoRA 栈：滑杆启用，默认强度沿用配置，按滑杆缩放。
  - `2.5d-thick` / `2.5d-thick-soft`：仅当设置存在全局 LoRA 时启用并继承，默认强度取 `state.config.loraStrength`；设为 0 即不加载。
  - `ultrareal`：永不继承全局 LoRA，保持 0/禁用。
  - 真正无 LoRA 的画风：保持 0/禁用，不强行接任意 LoRA。
- 主进程单 LoRA 直接使用用户值（夹在 0–2），不再 `|| 1`；多层栈强度 ≤0 跳过，`appliedLoraStack` 只记录实际创建的节点，且栈全为 0 时不会回退到全局 LoRA。
- 预览、真实生成、预设使用同一个滑杆值；画风切换、配置载入/保存、`style-loras.json` 加载后都会同步刷新。

| 类别 | 画风 | 滑杆与行为 |
| --- | --- | --- |
| 旧路径可继承全局全局 LoRA | `2.5d-thick`、`2.5d-thick-soft` | 有全局 LoRA 时启用，默认取全局强度，0 关闭；无全局 LoRA 时禁用 |
| 显式/栈画风 LoRA | `painterly`、`fine-texture`、`real-simulation`、`semi-real-simulation`、`gal-3d`、`ririko-cel`、`mushroom-moe`、`25d-lora`、`target-25d`、`bilibili-cel`、`bilibili-25d`、`bilibili-moe` | 启用；默认强度沿用画风配置，栈为总倍率 |
| 真正无 LoRA | `follow-prompt`、`anima-base`、`anime-cel`、`manga-bw`、`ink-wash`、`retro`、`pastel`、`lineart`、`ukiyo-e`、`chibi`、`cinematic`、`illustration`、`cyberpunk` | 保持 0/禁用，不继承全局 |
| 独立无 LoRA | `ultrareal` | 永远 0/禁用，不继承全局，不硬接 LoRA |

验收：`qa-style-lora.cjs` 3 项全部通过；隔离界面审计 28 个画风的启用状态、默认值与 title 提示；预览实测 2.5D 厚涂滑杆 0.65 时 `LoraLoaderModelOnly` 的 `strength_model=0.65`、LoRA 名 `25d_anima_v1.safetensors`。真实生成核验见交付报告。

### 9.3 UltraReal 多人场景的根因与修复

**根因（提示词冲突）：**

- 只要一个多人提示词里同时出现 `barefoot` 与任何袜类，旧共享 `normalizeFootwearInPrompt` / `normalizeFootwearLegwearConflict` 就把“裸足、赤脚、bare feet”全局改写成“不穿鞋 + 丝袜包住脚”，并追加 `hosiery covering both feet and toes`。这是单人“同一身体不能同时裸足又穿袜”的假设；双人场景完全可以是甲裸足、乙穿袜。
- 通用脚部与真实系脚部指导继续追加单人锚点：`two feet, ten toes`、`two feet and two legs ... both attached to the same woman`，并把 `bare feet, bare toes` 放入负向禁止画面出现裸足。双人四脚画面因此得到错误的数量、归属和负向。
- 旧尾部没有把无绑定的体型/手势/发型标签分开；模型可能把多个互斥标签同时压到两具身体上，形成多手臂、融合肢体或发色混合。

**v0.7.3 修复：**

- 共享正确性修复（所有画风）：多人提示词跳过单人“裸足变丝袜”改写、跳过“双脚都包丝袜”的全局正向和禁止裸足的全画面负向；渲染端不再为多人提示词从英文 `barefoot` 自动追加全局 `no shoes, barefoot`；脚部指导对多人改为“每人两脚、每脚五趾、肢体属于本人”，不再写全画面只有两脚/连在同一女人。
- UltraReal 专属（仅其独立流程尾部 `applyMultiSubjectGuidance`）：冲突体型分配给第一/第二位女性；多个手臂动作各绑定一人并强调每人一对胳膊两只手；左右已有自然语言发型时删除冲突的全局发型标签；裸足 + 一种袜类或黑白两种袜类分别绑定；追加两人独立身体、总数四手四脚、每人每脚五趾、脸发衣着袜类与肢体不互换、裸足者双侧裸足而另一人袜包五趾等自然语言；负向增加额外人/头/手/脚/趾、融合/共享肢体、多趾及串袜定向词。
- 没有修改任何画风的媒介词、底模、LoRA 或默认参数；作品详情保留原始关键词。

### 9.4 安全 A/B 与边界

- 范围：两位明确成年人、双方完整着装、非性行为；仅使用安全替代提示词，不使用原始性化参考。
- 固定 seed `20261231`、3:4、768×1024 轻量档，共 8 组：`fine-texture` / `ultrareal` × 显式 / 混合冲突标签 × 右侧白色过膝袜 / 右侧黑色连裤袜；左侧女性明确裸足。
- v0.7.2 基线：UltraReal 仅显式白袜一张的袜类归属基本正确；显式黑裤袜时裸足女性被画成黑裤袜；混合白/黑的两张两人都穿袜，裸足消失。精细质感显式与混合白袜的裸足女性也被画成白袜。
- v0.7.3：UltraReal 四张全部为两位女性、左侧裸足、右侧白过膝袜或黑连裤袜归属正确，可见四脚，无可辨认的额外人物/手臂或明显多趾；精细质感两个白袜变体修正为左侧裸足、右侧白袜；两个黑连裤袜变体仍可能把裸足女性一起画成黑袜。这是模型对强全局服装标签绑定的局限，没有为其他画风强行追加专属规则来掩盖它。
- 证据：任务目录 `results/ultrareal-multi/20261231/` 下 `baseline-v072`、`after-v073`、`after-v073b` 的 PNG 与 `manifest.json`（含最终正/负向提示词）。单 seed、8 组安全场景，不保证任意姿势或每 seed 的脚趾/比例完美；高难姿势建议固定 seed 多抽择优，并在正向写明人物归属。

## 10. v0.7.4：写实风格脸红颜色与脚着地姿态

### 10.1 脸红/害羞颜色：为什么写实风格会像灼红

写实三风格（`real-simulation`、`semi-real-simulation`、`ultrareal`）使用写实底模与皮肤/材质 LoRA。对它们而言，`blush`、`flushed cheeks`、`heavy blush`、`flustered` 等 Danbooru 颜色词常被渲染成边界生硬的亮红/暗红斑块或片状灼红，而不是柔和害羞红晕；旧流程把这些标签原样送入最终 prompt，也没有防灼红负向。

v0.7.4 在 `main.cjs` 新增 `applyRealisticBlushGuidance(prompt, negative, styleId)`，只对写实三风格生效：

- **只替换颜色词，不删除表情**：`blush/blushing`、`flushed/flushed cheeks/flushed face`、`heavy/strong/intense/deep/full-face blush`、`light/slight/subtle/soft/faint blush`、`rosy cheeks/red cheeks/red face/tomato face` 等颜色标签被替换成自然语言脸颊颜色描述。`shy`、`shy smile/expression`、`embarrassed`、`bashful`、`flustered`、`ahegao`、`torogao` 等表情词保留；它们即使没有单独的 `blush`，也会触发同一套颜色控制。中文精确标签“脸红/微微脸红/满脸通红/羞红/绯红/潮红”被替换，中文句子中的“她害羞地脸红”等也会柔化为淡粉色描述；中文“害羞/尴尬/慌张/阿黑颜”与英文表情词一样触发控制。
- **分级描述**：默认使用“natural rosy-pink cheeks, a soft pink cheek tint clearly visible on both cheeks, gentle healthy appearance with low saturation and soft blended edges”，其余面部保持正常肤色；`light` 用很淡的暖粉颊晕；`heavy` 用清楚可见的柔边玫瑰粉双颊和“稍强的自然暖意”，但仍低饱和、与肤色融合。提示词中额外要求“never a red burn, rash, or skin irritation”，并保留 `@2025 score_8` 在 UltraReal 正向末尾。
- **定向负向**：`(sunburn:1.3)`、`(windburn:1.25)`、`(skin rash on face:1.3)`、`(rosacea:1.3)`、`(allergic skin reaction:1.25)`、`(inflamed red skin:1.3)`、`(blotchy red patches:1.3)`、`(redness across the whole face:1.3)`、`(red forehead and chin:1.25)`、`(red ears and nose:1.2)`、`(over-saturated red skin:1.25)`、`(harsh red makeup:1.2)`、`(clown blush:1.2)`。这些词只压灼烧式红、斑块、过饱和红妆；不删除正常害羞红晕。

实测证据（seed 20270741、768×1024 轻量档、成人、完整着装、非性行为）：v0.7.3 的现实模拟与半现实模拟 `blush`/`heavy blush` 出现明显圆形亮粉斑；v0.7.4 同 seed 同风格变为可见但柔和、与肤色融合的自然玫瑰粉颊晕，UltraReal 默认更克制、重脸红呈自然暖意。另以只含 `shy, shy smile, flustered`（无任何 blush 颜色词）的安全提示词生成 2 张，确认害羞触发自然红晕而非灼红。阿黑颜等强烈表情仅做提示词级单元验证，未生成相关图像。证据位于 `results/realism-v074/20261231/baseline-v073` 与 `after-v074b` 及各自 manifest。

### 10.2 正常脚着地姿势不再追加展示型脚部锚点

旧流程只要写实风格提示词含 `feet/foot/toes/soles/barefoot/脚/裸足/袜类` 或全身，就会追加 `detailed feet`、`detailed toes`、`detailed soles`、`two feet, ten toes`，或很长的袜包脚趾解剖句。这些锚点原本是脚部特写/展示脚底用的，用在普通站姿、坐姿、脚着地请求上时，模型会为了满足它们主动把脚抬到镜头前展示脚底。

v0.7.4 新增 `isRealisticGroundedPose(text, styleId)`，只判定写实三风格的单人普通落地姿势（`standing`、`sitting/seated`、`walking/stepping`、`feet on the floor/ground`、`站立/坐着/双脚着地` 等，并要求画面包含脚/全身）。命中时：

- 主流程跳过 `detailed feet/toes/soles`、放大脚趾与袜类脚趾展示锚点，跳过 `ultrarealIncidentalFeet` 的大脚部解剖锚点；`applyRealismFootGuidance` 以 `skipFootShowcase` 选项跳过展示型脚部句。
- 尾部加 `applyGroundedStanceGuidance`：静态姿势写“natural grounded foot placement ... both feet rest naturally in their normal position on the supporting surface beneath the body, feet stay down and are never lifted toward the camera; no foot is presented sole-first to the viewer.”；行走动作用 `stepping contact` 版本。
- 负向加 `(feet lifted toward the camera:1.3)`、`(feet raised toward the viewer:1.3)`、`(soles facing the camera:1.3)`、`(soles presented to the viewer:1.25)`、`(foot close-up:1.2)`、`(foot in the foreground:1.25)`、`(leg raised toward the camera:1.2)`、`(floating feet:1.2)`。
- **明确的脚部表达不受影响**：`foot focus`、`feet focus`、`soles facing viewer/camera`、`foot close-up`、抬腿/翘脚/抬脚/脚底朝镜头、交叉腿/腿弯曲、低角度/仰拍/鱼眼/特写、深蹲/跪姿/杂技/跳跃、多人请求、非写实画风均不触发；原有 `qa-realism-anatomy.cjs` 与 `qa-realism-fidelity.cjs` 的脚部特写/低机位保护继续通过。

实测证据（seed 20270741、768×1024、stand naturally + both feet flat on the floor + full body）：v0.7.3 半现实模拟把站姿画成坐姿并以两只巨大脚底占满镜头前景；v0.7.4 同 seed 同风格不再把脚底抬向镜头，人物自然坐于床沿、双脚从床沿垂下。现实模拟与 UltraReal 的同 seed 对照没有新增抬脚。证据位于 `results/realism-v074/20261231/baseline-v073` 与 `after-v074` 及各自 manifest。

### 10.3 范围、验收与边界

- 仅写实三风格（`real-simulation`、`semi-real-simulation`、`ultrareal`）经过这两个函数；其他画风的媒介词、底模、LoRA、步数/CFG 完全不变。作品详情栏仍保存原始关键词。
- 新增 `scripts/qa-realism-polish.cjs` 7 项：三种写实风格脸红颜色替换与保留表情词、light/heavy 分级、中文标签与句子、shy/embarrassed/bashful/flustered/ahegao 表情级触发、非脸红/非写实不变、普通落地姿势守卫、显式脚部姿势/低机位/多人保护与接线。`qa-realism-anatomy.cjs`、`qa-realism-fidelity.cjs` 同步适配新调用参数并通过。
- 边界：这是最终 prompt 层的颜色/姿态约束与负向，不是像素级滤镜，不能保证所有 seed、所有模型的妆容强度或脚趾细节完全一致；高难姿势仍建议固定 seed 多抽择优。所有实际生成只为安全替代提示词（成人、完整着装、非性行为），没有生成性化、裸露或幼态化测试图；阿黑颜仅做提示词级单元验证。

## 11. v0.7.5：AI 拟人角色库与可替换默认服饰（prompt 数据层）

### 11.1 角色库条目

- 2026-12-31 经用户审核后新增 21 条 AI 拟人角色到 `characters-curated-zh.json` 的 `newCharacters`；连同澜灯（lantern in the deep）共 22 条。所有 AI 条目 `work: lumen studio flow`、`work_zh: Lumen Studio Flow`，`provenance.origin` 均写明与澜灯同源。
- 主条目 17 条：`deepseek`、`chatgpt`、`gemini`、`claude`、`qwen`、`minimax`（M4 章鱼娘）、`minimax conch`（经典海螺版）、`kimi`、`glm`、`grok`、`llama`、`doubao`、`seedance`、`hunyuan`、`wenxin`、`mistral`、`mimo`；Q版 4 条：`deepseek chibi`、`chatgpt chibi`、`gemini chibi`、`claude chibi`。canonical tag 均带 `(lumen studio flow)`。
- 主昵称使用 AI 名称；每条的 `aliases`/`pinyin` 包含热门昵称、中英文写法与拼音，例如 DeepSeek → 大肥鱼/鲸鱼娘；ChatGPT → 白龙娘/GPT娘；Gemini → 哈基米/哈Gemi；Claude → 小克/克大小姐；Qwen → 千问大小姐；MiniMax → 章鱼娘/MiniMax M4，MiniMax 海螺版 → 海螺娘/经典海螺版；豆包与 Seedance 为两条独立条目。
- `provenance.official_status` 区分 `official-adopted`（Qwen 官方千问大小姐）、`official-persona`（豆包官方拟人）、`official-certified`（MiniMax M4 章鱼娘，依据社区桌宠资料及官方账号公开互动）、`community`（其余二创）；不把同人写成官方，不把官方 Ani 混成社区 Grok 娘。
- 新增 `qa-ai-mascots.cjs` 6 项与 `docs/AI_MASCOTS.md`；全量别名/拼音不得与 16,037 条带 tag 的既有角色精确冲突。

### 11.2 稳定外观与默认服饰

- `appearance` 只放长相/种族特征（发色、瞳色、发型、兽耳/尾、龙角/翼、羊驼耳/尾、鲸鳍/尾、Q版比例等），不混入衣服、配饰或道具。它照旧进入 facts 的 `tags:` 并在生成时强制保留。
- `default_outfit` 为独立可覆盖字段（默认服饰/配饰/道具，如蓝白女仆装、白龙礼裙、四芒星坠饰、青花圆帽与折扇、M4 章鱼触手风衣、红围巾、轮椅、X巨斧、书等）。`characterFactsFor`/`characterFactsByTag` 以 `default_outfit:` 行输出，不混入 `tags:`。
- 普通 AI 写词的确定性逻辑：
  - `requestedOutfitOverride(userText)` 识别换装/服饰/配件/裸足等中文与英文意图（并排除“默认服装/原版服装/original outfit”等保留意图）。
  - 无换装意图：`enforceCharacterFacts` 将 `default_outfit` 标签补入最终 prompt（≤12 个，去重/包含关系跳过），首轮与继承轮生效；
  - 有换装意图：不加入默认服饰，并清理模型从旧事实继承的默认服饰标签；用户服装 tag 保留，`appearance` 的发色/瞳色/兽耳尾/角翼等特征仍保留；
  - 角色有动物耳/尾/角/翼、或默认/用户要求含帽子头饰时，最终负向不再加入 `real cat ears` / `animal ears` / `hat`；模型自带负面中的这些词也会被过滤，避免与角色设定冲突。
- 适用范围：普通 AI 写词/关键词助手；故事画室继续按每页 `costume` 字段，不自动注入默认服饰，避免覆盖用户分镜服装。
- 实测（`qa-ai-mascots.cjs`）：DeepSeek 无换装时提示词含默认蓝白女仆装，负向无 hat/animal ears/real cat ears；用户说“换成黑色礼服”后默认服饰被清掉、`black evening gown` 保留，fin ears/whale tail 稳定特征仍保留。

## 12. v0.7.6：多角色同框（2–6 人）的提示词层约定

- 本节不改任何画风的媒介词、底模、LoRA、步数或 CFG。多角色优化只作用于角色事实、人数 tag、逐人自然语言锚定与重复 tag 清理；单人提示和其他画风的旧行为不变。
- 依据 Anima 社区多人指南（详见 `docs/MULTI_CHARACTER.md`）：2–6 个库内角色同框时，使用精确人数 `2girls`–`6girls`（不写 `multiple girls`）、每角色一句“位置 + 显式姓名 + 关键外观 + 服装”、特征用 `and` 串联且不用 she/he/her/they；角色越多每人的细节越少。
- `composeAnimaPrompt` 对明确的多角色提示保留重复外观/服装 tag（每项最多 6 次）；旧全局去重仅对单人保留。主进程 `buildWorkflow` 对多角色跳过单角色首行外观与 forbidden 注入。
- 实际生成（Anima-2.9B-preview-v1、anime-cel、高像素质量档、无 LoRA）：2 人（21:9）恰好 2 人；4 人（21:9）恰好 4 人但相似蓝白角色 ChatGPT/Qwen 出现服装串位；6 人（16:9）恰好 6 人、画面干净，但 Qwen 发色、ChatGPT 龙翼/服装、Grok 武器形状仍有偏差。证据及提示词清单：任务目录 `results/multi-character-v076/20261231/direct-2-4-6/`。
- 边界：>6 人仅尽力生成，不做逐人精准保证；原生 `ConditioningSetArea` 区域条件在 Anima 上不可靠且仍会串道具，未纳入生产路径。5–6 人建议 16:9、选用主色/服装差异大的角色并多抽 seed；更高稳定的逐人还原应评估第三方多人采样器或 Anima 3.8B。

## 13. v0.7.7：普通脚部去“数趾堆叠”与 AI 关键词要求驱动

### 13.1 脚部复发根因

- v0.3.61 已定义 `barefoot`（脚完全裸露）与 `no shoes`（穿袜/丝袜但不穿鞋）的语义冲突；v0.3.59–0.3.63 的脚趾修复与 v0.6.1–0.6.3 的写实精简都只改了部分风格。
- v0.7.4 的 `isRealisticGroundedPose` 只覆盖 `real-simulation`、`semi-real-simulation`、`ultrareal`，且要求明确站/坐/走等动作词。精细质感从未进入该守卫；真实模拟、半现实在没有姿势词的“全身、白丝、裸足”等普通请求下也会落回旧脚部大块。v0.7.6 未修改脚部逻辑本体，故不是该版本新引入的回退。
- 旧大块会向普通全身追加 `two feet, ten toes, five distinct toes on each foot`、`(detailed toes:1.3)`、`(five toes on each foot:1.3)`、`(detailed feet)`，随后 `applyDigitAnatomyGuidance` 再追加 `FOOT_TOE_ANATOMY_POS` 与加权多趾负面。正向“数趾”既会把镜头拉向脚，也容易让模型为满足数量硬造脚趾；这是可确认的提示词风险，不应作为普通站姿默认值。
- 多人提示为保护“一裸足一穿袜”继续跳过单人全局改写；若多人里所有人实际都穿袜，请明确写成“两个人都穿白色过膝袜、不穿鞋”或用逐人句，不要全画面同时写 `barefoot + stockings`。

### 13.2 修复规则

- `ORDINARY_FOOT_GUARD_STYLE_IDS = REALISTIC_STYLE_IDS + fine-texture`；守卫不再要求必须出现站/坐动词，只要有全身或脚/袜/鞋词并排除显式脚部展示即可。
- 普通分支删除所有数趾/展示型正向，纯裸足只留 `natural bare feet, clean foot anatomy`；袜类明确写 `hosiery covering both feet and toes, stocking-covered feet, hosiery fabric fully enclosing the feet, covered toes` 并加裸趾/无趾袜负向。
- 不靠正向数趾，改用适度加权负向 `(extra toes:1.25)`、`(more than five toes:1.2)`、`(fused toes:1.25)`、`(polydactyly:1.2)` 等。
- 脚部特写、脚底展示、脚+脸近景、抬腿/低机位/深蹲/多人等仍保留原保护；摄影专属的 `applyRealismFootGuidance` 仍只限三种写实风格，不给精细质感加写实脸或摄影长句。
- 实测边界：危险提示词堆叠在 v0.7.6 最终 prompt 中确定存在（精细质感同一请求 1038→修复后 841 字符）；但视觉多趾在本机这组单 seed A/B 中未稳定复现，不能宣称已消除模型级多趾。白丝场景里部分 seed 仍会选择脚底朝镜头的坐姿，但 v0.7.7 已使脚部被袜完整包覆而非裸露。详见 `RELEASE_NOTES_0.7.7.md` 与任务 `results/foot-v077/20270101/`。

### 13.3 AI 关键词助手

- 根因不是故事画室：固定 45–60 命令从 v0.3.53（2026-12-19）就有，notes 四段模板自 v0.2.63（2026-11-25），76 标签硬截断自 v0.3.71（2026-12-25）；故事画室 v0.4.0 是 2026-12-26，晚于这些约束。
- 单人的真实截断点是 `enforceCharacterFacts` 与 `aiNormalizeDataObject` 的 `.slice(0, 76)`；notes 允许 1200 字；系统还要求写「识别依据/防错点/未确认项/一致性检查」。因此长输入越详细，越容易“标签仍 76、notes 很长”。
- v0.7.7 改为要求驱动：每个明确要求都要落成英文标签/简短关系短语，排除项落进 `negative_prompt`，notes 只留 ≤120 字的未确认/未收录警告；标签预算为单人 180、多人 240、同角色实例 160。移除固定 45–60 目标，但保留不堆同义词、不无依据补角色的底线。
- 本地 LLM schema 放开 `negative_prompt`（最多 480 字符），渲染端只保留至多 10 个用户明确排除项，质量/解剖/画风负面仍自动生成。另对字段串写、`no/without/not` 正向标签、冲突景别做了确定性清理。
- 真实复测（Qwen3.5-9B）：1368 字超密请求从 v0.7.6 的 76 标签/2090 字符/notes 818 字，变为 v0.7.7 的 83 标签/3513 字符/notes 42 字；尾部的三颗纽扣、木梯、七本书、秋雨、4:10 时钟、地毯金边等细节重新进入 prompt。详见 `docs/AI_KEYWORDS.md` 与任务 `results/ai-keywords-v077/20270101/`。
- 边界：9B 模型仍可能在超长左右手关系中写反（多轮抽测有一轮把“右手放桌沿、左手抱书”写反）。本轮修复的是固定长度、静默截断、notes 承载关键词、负面字段不可执行等产品层缺陷，不把模型语义理解包装成保证。

### 13.4 公开参考

- Danbooru/Barefoot：脚完全没被鞋、袜、过膝袜等覆盖；穿袜不穿鞋用 `no shoes`。<https://safebooru.donmai.us/wiki_page_versions/diff?thispage=423715&type=previous>
- Danbooru 论坛“Toeless legwear =/= barefoot?”，讨论袜类覆盖脚底时应与 barefoot 区分。<https://safebooru.donmai.us/forum_topics/17973>
- Anima Prompt Guide：手脚崩坏时使用 `bad hands / extra fingers / missing fingers / bad feet / extra limbs` 等负面；不要把冲突镜头/景别堆在一起。<https://github.com/mg-org-1/comfyui/blob/4c12ef69f0b7affe21ca2860b4716735b8c5e4e0/mg_custom_nodes/Moeblack_ComfyUI-AnimaTool_20261008/wiki/Prompt-Guide.md>
- Anima 社区脚部 LoRA 说明：裸足、袜类/脚趾是模型弱项，社区专门训练了 Anime Foot Repair / toe-separated legwear 类 LoRA。<https://pixai.art/model/2048152897893634369>、<https://www.seaart.ai/models/detail/3216d46fe9755ed89eb6825e2882f62a>
- Anima 文本编码结构：Qwen3-0.6B + T5 tokenizer + LLMAdapter（用于理解为何它可以吃较长内容，但仍有上下文与后处理预算）。<https://github.com/sorryhyun/anima_lora/blob/dcea7d0a1dd612fe8ba00285c2d21fe08fcfd0b4/docs/structure/anima.md>

## 14. v0.7.8：group / couple of objects 不再误判多人

- **补丁后仍会复发的旁路**：v0.7.7 发布后复核发现，多个 `multiSubject / MULTIPLE_RE` 检查把任意 `group / couple / duo / trio` 都当成多人。单人提示只要写 `a group of old books`、`a couple of lamps`，就会：
  - 跳过单人的裸足+袜类归一（保留矛盾语义）；
  - 跳过精细质感/真实模拟的普通脚部守卫，重新进入旧数趾堆叠；
  - 让 UltraReal 误进入多人净化。
- **修正**：新增更精确的多人判断。仍识别 `2girls`、`multiple girls`、`two/three/... women/girls/men/boys/people/characters`、`crowd`；`group/couple/duo/trio` 只有是独立标签、后接 people/girls/women/men/characters/friends/students/adults，或用于 group/couple photo/shot/portrait 时才算多人。
- **接线**：主进程 `normalizeFootwearLegwearConflict`、`isRealisticGroundedPose`、`applyRealismFootGuidance`；渲染端 barefoot 注入与 `normalizeFootwearInPrompt`；UltraReal `MULTIPLE_RE`。真正多人仍保留 v0.7.3 保护。
- **QA**：`qa-foot-regression.cjs` 增至 9 项；`qa-ultrareal-multi` 5/5、`qa-legwear` 12/12、`qa-realism-polish` 7/7、`qa-realism-anatomy` 16/16 继续通过。
- **边界**：真正的多人全局写 `barefoot + stockings` 仍是歧义；请用逐人句或明确“两个人都穿白袜、不穿鞋”。本修正只消除“单人/物件 group/couple”被误判为多人导致的绕过。

## 15. v0.7.9：真实系三画风自然语言核心、精简管线与底模统一

- **根因**：UltraReal v3 模型卡要求 `[Prefix Tags] + [Natural Language Description] + [Suffix Tags & Score]`，并明确要求自然英语句子、避免 tag-soup。旧流程在标签汤后又追加手部大段、脚部数趾/展示、全身与单人多组加权锚点和旧动画片默认词。打开书/站姿最终 prompt 达到 1844/1564 字符，实测出现双人复制、裁脸与没提脚却脚底朝前；现实/半现实仍使用 `anima-base` / `Anima-2.9B`，真实人脸由动漫底模主导。
- **渲染端自然句**：`naturalLead()` 生成 `A natural single-subject photograph of <主体+动作>, alone in one continuous scene, full body, entire figure fully visible.`；动作支持 `standing/sitting/seated/lying/walking/kneeling/...`，能从 `one adult woman sitting upright...` 这样的同一 tag 中提取动作。保留用户服装、发型、地点与相机词。`real-simulation` / `semi-real-simulation` 也调用同一 `addRealismGuidance()` 核心；风格头 `RAW photograph of a real human woman` 不再被误当作场景句而跳过主句生成。
- **主进程精简**：`realisticMinimal = REALISTIC_STYLE_IDS.has(styleId) && !multiRequested`。真实系单人跳过旧手部大段正向（`skipHands`）、脚部数趾/展示正向（`suppressFootShowcase` 覆盖）、全身加权块、重复主体锚点与 `film still` 默认词；保留手/脚结构负向、袜子覆盖语义、布料/皮肤材质、发丝与物理光影。UltraReal 打开书/站姿降至 1161/1146 字符。精确保留旧显式脚部特写、多人与非现实画风的原规则；`promptRequestsFootFocus()` 让明确 `foot focus / soles facing viewer / both feet raised toward camera / foot anatomy study` 的请求不被精简抑制。
- **默认平底鞋**：只在单人、真实系、`full body`、有坐/站/走等动作、无任何脚/鞋/袜词、且非床/浴/泳池/海滩/瑜伽等场景时，在人物主语后提前注入 `wearing simple closed-toe shoes with both feet flat on the floor`。尾部注入被实测证明无效；提前句有效。负向增加 `(one bare foot:1.4)`、`(single visible bare foot:1.4)`、`(mismatched shoes:1.35)`、`(one shoe missing:1.4)`、`(one foot shod and one foot bare:1.4)`、`(cropped head:1.45)`、`(head out of frame:1.4)`、`(face out of frame:1.4)` 等。显式裸足/袜类/脚姿与床浴场景不套。
- **底模与 LoRA**：现实模拟与半现实模拟底模改为 `Anima_UltraReal_finetune_v3.safetensors`。`real-simulation` 清空旧三层 Anima-base 质感栈（新底模+旧栈在 seed 20270923 复制出两个相同女人）；`semi-real-simulation` 保留 `_40` 三层栈以维持较柔和材质区别（已测 9 个 seed 未复制：白床 3、打开书 3、站姿 3）。三个真实系预设都在 `NO_GLOBAL_LORA_STYLES`，不继承配置里的全局/手动 LoRA；`strictStyleUnet` 增加 `real-simulation`。`fine-texture` 仍保留自己的旧三层栈，未受影响。
- **发丝**：`addHairGuidance()` 默认使用 `natural human hair, fine individual hair strands, natural hairline, soft varied highlights, slight flyaways`；只有显式 `wig / cosplay wig / synthetic wig / 假发` 才使用 `COSPLAY_WIG_GUIDANCE`。修正了普通人物被强制成合成假发质感的问题。
- **安全实测（低像素 1024×768/768×1024、30 步、CFG6、成年、完整日常服装、非性化提示词）**：
  - UltraReal 打开书 10 seed、站姿 10 seed：20/20 单人物、脸部与全身完整入镜、双脚穿鞋落地、未见复制。6 张高风险手部（打开书 3、站姿 3）做 3 倍放大抽查，未见明显多指/融合指；这是人工目检，不是全量像素级解剖审计。
  - UltraReal 安全版白床用户原场景（成年、白床、藏蓝短发青绿发梢、呆毛、金边眼镜、黑色高领长裙、白蕾丝过膝袜+深色渔网袜错配、双脚可见、卧室自然光）3/3 真实人像、单人物、袜类错配、双脚可见、无复制。
  - `real-simulation` 最终无 LoRA 版：白床/打开书/站姿各 3 seed，共 9/9 单人物、全身、真实照片脸。`semi-real-simulation` 保留校准栈：同样 9/9 真实人像、单人物、无复制。
- **QA**：`qa-foot-regression` 11/11、`qa-realism-fidelity` 21/21、`qa-realism-polish` 8/8、`qa-realism-anatomy` 16/16、`qa-style-batch` 8/8、`qa-style-lora` 3/3。全量 QA、构建、发布与本机安装见任务报告 `REPORT-v0.7.9.md`。
- **显式脚部专项与未解决边界**：普通拿鞋/袜包脚样本通过不等于裸足足趾正确。另做显式双脚脚底/脚趾朝镜头专项（成年、完整棉裤、非性化，1024×768、30 步）：无 LoRA 的 seed 20270931–933 放大核对每脚 6 趾；临时挂载 `foot_anima_v4.safetensors` 0.55 + `foot_study_style` 的 3 张（已确认实际加载）仍 6 趾；同一 LoRA + CFG9 + 更强 `six toes / sixth toe / polydactyly` 负向的 3 张仍多趾。新增 `promptRequestsFootFocus()` 恢复显式脚部特写的专项正/负向（不再被 `realisticMinimal` 误抑制），但**裸足足趾结构未达标、未解决**；临时 foot LoRA 已回滚，UltraReal 默认仍无 LoRA。
- **边界**：20 张打开书/站姿安全图在“真实脸、单人物、全身/四肢完整、未见复制、鞋子落地”这些已解决维度达到 20/20（超过 70% 目标）；它们的脚被鞋/袜覆盖，不能用来判定裸足足趾。该结果不等于任意 seed/高难姿势保证；部分半现实白床图的袜面纹理、裙长与手部细节仍会波动；`real-simulation` 下半身袜类细节也可能随 seed 变化。旧质感 LoRA 不再与当前底模自动组合，用户自行外挂 LoRA 需自行确认兼容性。


## 16. v0.7.10（历史；UltraReal 与半现实部分已由 v0.7.11 回滚）：UltraReal 留名降权，现实/半现实按 coser 去姓名补细节

> **历史说明**：本节的 UltraReal 留名降权与半现实模拟 coser 去名已在 v0.7.11 回滚；现实模拟保留 coser 路线。当前四档合同见第 17 节与 `RELEASE_NOTES_0.7.11.md`。

- **复现**：`guardRealSimulationPrompt()` 曾用全局正则删除 `umamusume`，把 canonical `sakura chiyono o (umamusume)` 破坏成 `sakura chiyono o`；角色库精确匹配受影响，残留主角名又是强 2D/3D 先验。安全 A/B（成年、完整服装、非性化）：带原角色名的 2 个 seed 是动漫/人偶脸；去名保留相同发色/瞳色/兽耳/服装的 2 个 seed 是真实照片脸。
- **渲染端**：只移除独立 `umamusume` 标签，保留 `角色名 (umamusume)` canonical；`horse girl` 仍转成 `a real young woman with real horse ears`；`matikane fukukitaru (umamusume)` 特例避免残留作品括号。
- **UltraReal 直接转换**：保留 canonical 姓名，但自动给未加权 canonical 加 0.30 权重：`(sakura chiyono o (umamusume):0.30)`。实测未加权/0.85/0.70/0.55 是动漫脸，0.30/0.15 回到真实照片；用户显式权重不覆盖。最终 UltraReal Sakura 5/5、Makima 2/2 为真实人脸，姓名仍在提示词中。
- **现实/半现实 coser 路线**：`prepareRealismCharacterPrompt()` 只在这两个单主体画风删除 canonical、中文名、`work`、`work_zh` 与 `1girl / 1boy / solo / umamusume / horse girl` 等身份标签；动漫类画风与多人场景不改。
- **辨识特征补齐**：所有真实系在角色库外观注入后补非服装标志特征：Sakura 的 `horse tail / hair flaps / hair flower`、Makima 的 `ringed eyes / braided ponytail / sidelocks` 等；只补外观，不把原设服装强加给用户换装。只给名字的 UltraReal 4 张、现实 1 张、半现实 1 张均保留标志外观且服装为用户指定。
- **QA**：`qa-realism-fidelity.cjs` 23/23，新增 UltraReal 留名降权、coser 去名补细节、显式权重不覆盖、换装优先、动漫/多人不误改测试；全量 QA 与安装核验见 `REPORT-v0.7.10.md`。
- **边界**：只对角色库能识别的 canonical 生效；UltraReal 留名降权是真实感与角色名先验的折中，提高权重可能重新动漫化；v0.7.9 的显式裸足足趾 6 趾限制仍在，未改变。

## 17. v0.7.11：四档画风分路与 UltraReal 回滚

- **回滚原因**：用户实测 v0.7.10 的 UltraReal 虽然更像真人，但角色辨识度明显下降；用户确认插件真实模拟要保留角色名直接转换，coser 去名逻辑只适合现实模拟，并要求插件真实模拟、现实模拟、半现实模拟、精细质感四档区分，不能一刀切。
- **UltraReal / 插件真实模拟**：回滚到 v0.7.9 直转，保留角色名。`guardUltrarealPrompt()` 只清独立 `umamusume` 等二次元词，例如保留 `sakura chiyono o`；删除 v0.7.10 的 `ULTRAREAL_NAME_WEIGHT = 0.30` 与自动加权，不进入 coser 去名函数，不补 coser 标志特征。继续使用 v0.7.9 的自然语言主句、单主体精简管线、默认鞋、自然发丝/光影。底模 `Anima_UltraReal_finetune_v3`、无 LoRA。
- **现实模拟**：保留 UltraReal 底模、无 LoRA 的 coser 照片路线。`prepareCoserCharacterPrompt()` 只对 `real-simulation` 生效，去角色名并由角色库补发色、瞳色、兽耳、尾巴、发饰等已知标志特征，用户指定服装优先；保留 v0.7.9 现代写实管线。
- **半现实模拟**：恢复原半写实直转。STYLE_MODELS 底模改回 `Anima-2.9B-preview-v1`，保留 `_40` 三层 LoRA（0.75 / 0.70 / 0.75）；保留角色名与角色外观，不套 coser 去名；`guardLegacySemiPrompt()` / `simplifyLegacySemiPrompt()` 恢复 v0.7.8 行为，主进程不再把 `semi-real-simulation` 纳入现代真实系精简条件。
- **精细质感**：`anima-base-v1.0` + 原三层精细质感 LoRA，旧流程不动。
- **接线审计**：主进程 `prepareCoserCharacterPrompt` 仅 `real-simulation` 调用；`realisticMinimal` 仅 `ultrareal`/`real-simulation`；`addGroundedShoeDefault`、现代脚部抑制与自然写实收尾块也仅对这两档。半现实模拟恢复旧正向姿态句、旧脚部处理；动漫类与多人场景不变。
- **端到端 smoke**：成年、完整日常服装、非性化提示词，低像素、30 步、CFG6、同 seed 20271111，四档各 1 张均成功。manifest 实际模型/LoRA：UltraReal `Anima_UltraReal_finetune_v3` 无 LoRA；现实模拟同底模无 LoRA；半现实 `Anima-2.9B-preview-v1` 加 `_40` 三层；精细质感 `anima-base-v1.0` 加原三层。最终提示词：UltraReal 含 `sakura chiyono o`、无 `umamusume`、无 `:0.3)`；现实模拟无 Sakura 名、含 `RAW photograph of a real human woman`；半现实保留 Sakura 名与 `detailed eyes`；精细质感保留姓名与 `umamusume`。四张画面分别呈现较风格化直转、coser 照片、半写实直转、原精细质感路线。
- **QA**：`qa-realism-fidelity.cjs` 24/24，新增 UltraReal 不进入 coser 去名/加权函数、UltraReal 回滚清洗与 compose、半现实旧 guard、四档模型/LoRA 与精简管线接线测试；`qa-style-batch.cjs` 8/8。证据：`results/realism-v0711/20270101/exp1-ultra-rollback-v079`（2 张）与 `exp2-four-style-contracts`（4 张，含 manifest）。
- **边界**：UltraReal 回到 v0.7.9 的“略动漫但角色正确”路线，不承诺真实照片脸；现实模拟 coser 只对角色库可识别的 canonical 补细节；v0.7.9 的显式裸足足趾 6 趾问题仍未解决，本版只处理画风分路与角色名。

## 18. v0.7.12：摄影路线提示词清洗补全（UltraReal / 现实模拟）

- **用户问题**：UltraReal 提示词带大量二次元、2.5D、厚涂与电影风格词时仍会动漫化，而干净提示词参考图较好；用户要求流程内部自动清除干扰词，但作品详情保留自己填写的原始提示词。
- **定位**：v0.7.11 的姓名直转逻辑无误，漏的是风格词清洗。用用户原提示词审计时，最终正向仍残留 `long sleeves dramatic chiaroscuro`、`cinematic composition`、`rich atmospheric depth`、`fine art portrait`、`film still`、`detailed background`、`anamorphic`、`dynamic composition`、`depth of field`、`shallow depth of field`，以及孤立 `clean`、`soft`、`delicate`；现实模拟旧 guard 还漏 `thick brushstrokes`、`impasto painting`、`layered paint texture`、`painterly realism`、`3D figure render`、`pseudo-3D shading`、`soft global illumination`、`ambient occlusion`、`subsurface scattering`、`cinematic bokeh` 等。`@2025 score_8` 经清理留下孤儿 `@2025`，`detailed hair strands` 留下 `strands`。
- **实现**：`app/renderer/ultrareal-tuning.js` 的 `cleanPrompt()` 新增 `stripPhotoStyleInterference`。它先移除完整 `@2025 score_N`、孤儿 `@2025` 与质量词，再用按长度排序的美术/2D/2.5D/3D/动画/电影风格词组表清理正负向标签，最后过滤 `soft`、`delicate`、`crisp`、`clean`、`strands` 等精确孤词。夹在内容中的风格短语按短语删除，如 `long sleeves dramatic chiaroscuro` → `long sleeves`；角色名、发色/瞳色、兽耳/尾、耳罩、服装、动作、构图与 `realistic skin texture` 保留。
- **四档边界**：UltraReal 的 `cleanUltrarealPrompt()` 调用该清洗，保留角色名、不加 0.30 权重、不套 coser 去名；现实模拟的 `guardRealSimulationPrompt()` 调用同一摄影清洗，但仍按 coser 去名并补标志特征；半现实的 `guardLegacySemiPrompt()` / `simplifyLegacySemiPrompt()` 不改，继续旧半写实流程且不套摄影清洗；精细质感不调用该模块。因此四档不是重新合并，而是摄影路线清除风格垃圾、半写实保留 legacy、精细质感保持二次元。
- **原始提示词展示**：生成清洗只作用于最终 `prompt`；UI 仍将输入框原文存入 `originalPrompt`，作品详情显示它。安全成人完整服装变体实测：输出 JSON `originalPrompt` 仍含 `thick brushstrokes`、`painterly realism`、`2.5D` 与 Sakura 名，UltraReal 最终 `prompt` 含 Sakura 名且无这些风格词；现实模拟最终 `prompt` 无角色名、无风格词，保留兽耳/尾巴等特征。
- **用户原提示词审计**：原始 1809 字符 → UltraReal 清洗后 965 字符 → 最终 compose 1283 字符；最终无原风格干扰词，角色名与内容保留，`@2025` 只以 `@2025 score_8` 出现一次。`qa-realism-fidelity.cjs` 26/26，新增完整干扰词块、原始提示保留、触发器唯一、现实模拟 coser 同清、半现实/精细质感不误伤测试。
- **对照与边界**：高像素 1152×1536、关闭 Hires、seed 20271202 做干净提示词 / 加风格词 / 安全用户风格块三组对照；额外加入 RAW/摄影句的 boost 测试效果不稳定，未写入产品。提示词清洗消除了代码层风格干扰，但 UltraReal 保留角色名后仍有模型级动漫脸倾向；高像素和 seed 也影响真实感，不承诺真人照片脸。需要照片级 coser 可选现实模拟。v0.7.9 裸足足趾 6 趾问题仍未解决。证据：`results/realism-v0712/20270102/`、`REPORT-v0.7.12.md`。
