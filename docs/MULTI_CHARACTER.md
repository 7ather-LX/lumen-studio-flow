# 多角色同框优化（v0.7.6）

本文件记录 v0.7.6 对 2–6 个角色同框的修复、公开依据、实测结果与边界。v0.7.5 的 21 人合影测试暴露了严重的失真与角色错配；v0.7.6 不再宣称“21 人精准同框”，而是把 **2–6 个库内角色** 做确定性的逐人绑定；超过 6 人仍可生成，但不做逐人准确保证。

## 1. 根因：不是单纯“模型不爱画多人”

对照 v0.7.5 的代码与 21 人测试，至少有四个可复现问题：

1. **全局逗号去重会吃掉后置角色**。`composeAnimaPrompt` 把整条提示词按逗号切分，同名 tag 只保留第一次出现。`long hair`、`blue eyes`、`dragon wings` 等后面角色、尤其是四个 Q 版的特征被删掉。这是数据流问题，不是模型随机性。
2. **主进程选了第一个命中的角色做外观覆盖**。`buildWorkflow` 的旧逻辑对 `analyzeCharacterTraits` 的命中只取 `matched[0].tags` 注入整张图；多人时会把第一个角色的发色/瞳色/服装套到其他人。
3. **旧式人群提示是“tag 堆叠 + 代词句”**。v0.7.5 的合影提示用“She has… She wears…”，没有把姓名的每个特征分别绑定；社区资料明确指出多人时 `she/he/her` 会产生指代歧义，让属性串到别的角色。
4. **人数不精确、通用词太多**。`multiple girls` 只是“多于一个”，不携带精确人数；同时写多个互相竞争的人数/属性关系，模型容易多画或少画。

## 2. 公开指南与资料

以下资料在 2026-12-31 检索/阅读（外链不属于本软件，页面可能继续更新）：

- [Anima / ComfyUI-AnimaTool 生图规范（ShiroEirin/comfyui-good-anima）](https://github.com/ShiroEirin/comfyui-good-anima/blob/c24fcac99eec871bf7896b4b9ddfc96bc1b2665f/legacy/v1/comfyui-animatool/SKILL.md)：多人图必须明确属性归属；每个角色用“位置 + 角色 + 外观/服装 + 主动作”的短英语句；不要只写一组发色/瞳色/服装后接多个名字；角色越多越只保留身份、位置和最关键外观；多人时不用 she/he/her/they。
- [Anima prompt skill（MistVVK/XeStrata）](https://github.com/MistVVK/XeStrata/blob/1b96e5716fe782959de55f24a621a29aae638dc3/serve/skills/anima/SKILL.md)：多个角色一人一句（`left girl is ...`, `right girl is ...`），特征用 `and` 连接，**不要 another/it/he/she**。
- [Anima Hybrid Prompt Format Specification（astrabrew-labs/tags-select）](https://github.com/astrabrew-labs/tags-select/blob/53a605b3f63b4ce00a945b64b5ee08cad4b2d070/data/ai-formats/anima.md)：先声明准确人数与性别构成（如 `2girls`），不要用 `multiple girls` 代替已知精确人数；每角色使用独立自然语言锚定句；位置以画面/观众视角为准；每个可见类别至少一个代表特征，人越多越只留高区分度特征；权重不能代替属性归属。
- [Anima 3.8B 模型卡](https://huggingface.co/lylogummy/Anima-3.8B)：复杂场景让每个主体自成一句；多人时避免 `she/he`，用显式名字；Anima 3.8B 是 2.9B 面向多人绑定、互动、空间指令和多语言/标签混合的理解扩展，使用 52 层 DiT 与 Qwen3.5 4B 文本编码器（须装对应 ComfyUI 扩展，当前 Lumen 未内置）。
- [circlestone-labs/Anima 讨论：多角色一致的提示方式](https://huggingface.co/circlestone-labs/Anima/discussions/93)：如果模型认识角色名，某些 3 人组合仅写角色名+作品名也能保持主要特征；这适用于热门既有角色，不等于本软件新建的 AI 拟人角色。
- [circlestone-labs/Anima 讨论：ComfyUI 原生区域条件（Set Area / Combine）](https://huggingface.co/circlestone-labs/Anima/discussions/76)：社区报告 Anima 上简单区域条件的失败/限制，推荐仍以自然语言位置锚定为主。
- [RS MultiCharacter Sampler](https://github.com/raspie10032/ComfyUI_RS_MultiCharacter_Sampler)：第三方 Anima 多人采样扩展（按角色 prompt / 位置 / mask），对本机是额外依赖。其 README 也明确写明“精确人数、身份、姿势和文字拼写仍取决于模型”；密集布局可能重复、漏人或串属性。
- [ComfyUI-AutoCast](https://github.com/asugonomi/ComfyUI-AutoCast)：另一套按人提示、位置的实验性节点，面向 28 层 Anima Base，并非本机 2.9B/40 层路径的即插即用替代；同样说明位置是软约束、服装/身份/配饰仍可能混。
- [NGA 实测讨论：Anima 的多人极限](https://ngabbs.com/read.php?tid=47310171)：用户报告 7 人提示出现 8 人、10 人提示只剩 9 人、5 人提示漏人；多人超过 3 人时更容易混特征，建议出草稿后单独蒙版图生图修。这是社区经验，不是正式规格，但与本次 v0.7.5 的 21 人测试结果一致。

结论：对 Anima 2.9B，**自然语言位置锚定 + 精确人数 + 一角色一句** 是当前最可行、无需额外模型/节点的提示词层修复；“区域条件直接切角色”不是 Anima 原生可靠能力，不应作为正式主路径。

## 3. v0.7.6 的实现

### 3.1 直接输入自由提示词

入口：创作区自由提示词（例如 `画DeepSeek、ChatGPT、Qwen、Grok四个人站成一排`）。

- 用现有强名称匹配器识别库内角色；匹配上限 7（用于检测 >6，超过即拒绝硬优化）。同一角色重复实例的旧逻辑不混入不同角色计划。
- 只在“至少 2 个、最多 6 个库内角色，并且显式人数（如有）与识别名单一致”时启用确定性计划；人数与名单不一致、当前库内匹配不足、超过 6 人或原创角色请求都不乱绑定。
- 生成精确人数 tag（本次 21 条 AI 拟人为 `female`，故为 `2girls`…`6girls`），**不再写 `multiple girls`**；用户原提示里的旧人数 tag 会被规范化，避免冲突。
- 每个角色一句 `位置 + 显式角色名 + 关键外观 + 服装`，特征用 `and` 串联；不使用 she/he/her/his/they/their。位置从左到右为 `On the left side of the image is ...` / `Second from the left is ...` / `In the center of the image is ...` / `On the far right side of the image is ...`。
- 保留整段用户提示作为场景/构图补充；默认服饰（C 方案）只在无换装请求时写入锚定句；用户说“换成黑色礼服/穿西装”等时，默认品牌服饰不入句，仅保留稳定外观。
- 当角色包含 `wheelchair` 等设定时，整排句使用“lined up”而不是强制所有角色“standing”；文心仍是唯一可按设定坐轮椅的角色。
- 生成器与 `composeAnimaPrompt` 对多人提示**不再全局按逗号去重**：同一外观/服装 tag 最多保留 6 次，只在明确的多角色优化下放开；单人和普通提示继续保留旧去重，避免单人标签膨胀。
- 主进程检测到多角色人数后跳过“取第一个库内角色外观覆盖整张图”和“只按第一个角色追加 forbidden”的旧单角色快捷逻辑。

### 3.2 AI 写词助手

- `characterFactsFor` 的多角色上限从 3 提到 6；`enforceCharacterFacts` 的多角色上限从 3 提到 6。
- `AI_SYSTEM_PROMPT` 新增【多角色同框（2–6 个不同角色）】：准确人数、无 `multiple girls`、一人一句、显式重复名字、不用代词、逐角色特征归属、超过 6 人不编造逐人绑定。
- AI 输出规范化/校验对多角色输出保留重复外观/服装标签（放宽到更大的标签预算），不再用单人规则把后续角色的重复特征删掉或误判“重复 tag 过多”。
- 多人 `enforceCharacterFacts` 不再全局硬塞“所有角色 facts 并集”的发色和默认服饰，避免把第一个角色的服装补到后面角色身上。

### 3.3 边界与降级

- **2–6 人**自动启用逐人计划；页面自由提示词下方显示“多角色同框优化”提示条：启用时列出识别到的角色，超过 6 人或人数/名单不一致时明确提示未启用逐人精准绑定。
- **超过 6 人**不阻断生成，按原提示词尽力生成，不承诺人物数量与逐人特征准确；不会悄悄只绑定前 6 人然后假装全员。
- **库外角色 / 原创角色**不在“库内角色精确绑定”范围，仍按原提示词生成。
- **参考图和 LoRA** 仍是影响身份一致性的独立变量；本版只改提示词/角色事实层，没有集成第三方多人采样器、没有改底模、没有自动下载新模型。

## 4. 真实生成与对照

环境同前：Lumen Studio Flow 开发版、ComfyUI 8190、Anima-2.9B-preview-v1、平面赛璐珞（anime-cel）、高像素、质量档（32+10 Hires 步）、CFG 4.5、无 LoRA；所有图均非性化、完整着装。

| 测试 | 用户实际输入的简化版 | 画幅 / seed | 最终文件 | 结果 |
| --- | --- | --- | --- | --- |
| 2 人 | 画DeepSeek和Grok两个人站成一排 + 浅灰背景 | 21:9 / 20270401 | 2064×880 | **恰好 2 人**；DeepSeek 的蓝发、鳍耳、鲸尾、鲸纹围裙较准；Grok 的金双马尾、蝠翼、蝙蝠发饰、皇冠、黑红裙可选，但不能稳定画出 X 巨斧 |
| 4 人 | 画DeepSeek、ChatGPT、Qwen、Grok四个人站成一排 + 浅灰背景 | 21:9 / 20270402 | 2064×880 | **恰好 4 人**、干净无粘连；DeepSeek、Grok 较准；ChatGPT 与 Qwen 之间发生明显串位：第二人出现白蓝圆帽/珠链/蓝白长袍，第三人混有角与紫瞳等特征，无法把两人一一定位到名单 |
| 6 人 | 画DeepSeek、ChatGPT、Gemini、Qwen、GLM、Grok六个人站成一排 + 浅灰背景 | 16:9 / 20270403 | 1840×1032 | **恰好 6 人**，没有额外人物、粘连或面板；主要特征可辨识（DeepSeek 鲸纹女仆、Gemini 猫耳/渐变发、Qwen 圆帽/折扇/长裙、GLM 黑狐耳、Grok 金发/蝠翼/黑红裙/巨斧），但仍有细节偏差：Qwen 头发偏银白、ChatGPT 的龙翼/服装不够准确、Grok 的武器变成镰形长斧而非清楚的 X 斧 |

这 3 张由新入口实际生成（不是手工拼提示词测试）；证据位于任务目录 `results/multi-character-v076/20261231/direct-2-4-6/`，manifest 可看到 `2girls` / `4girls` / `6girls`、逐人锚定句和无 `multiple girls` 的最终提示词。

对照 v0.7.5 的 21 人图：那一轮最佳只有 14 个可清点人物，且大量角色没有唯一对应；这一轮 2/4/6 人测试分别得到恰好 2/4/6 人、画质和整体辨识度明显提升，4 人的相似蓝白角色仍会串服装。持续改进不能只靠继续堆提示词或赌 seed；资料与实测都指向上限来自模型本身，也不能保证每个 seed 都人数准确。

### 4.1 未采用的路径（已实际验证）

- **ComfyUI 原生区域条件**：对 Anima 直接串 `ConditioningSetArea` + `ConditioningCombine` 时，Anima 的潜空间维度和区域实现导致错误/面板硬边。改为“区域草稿 → 全图精修”后，在某些 seed 能得到恰好 6 人且背景融合干净的结果，但高度依赖 seed/精修 denoise，仍出现跨角色道具串位，且区域条件并非 Anima 可靠支持的能力。因此不并入 v0.7.6 生产路径，只保留实验记录，避免把不稳定方案包装成正式修复。
- **第三方 RS MultiCharacter Sampler / AutoCast**：可作为后续“多人专用模式”的候选，但需要额外自定义节点/模型依赖和一轮独立验收；当前版本不自动安装。
- **Anima 3.8B**：其模型卡明确面向多人绑定、空间指令与混合提示，是后续升级方向；需要 52 层 DiT 权重、Qwen3.5 4B 文本编码器和对应自定义节点，本机目前未内置。

## 5. 建议用法

- 想要最稳的多人同框：优先 **2–4 人**；人物较多时用 **16:9 或更接近方形的画幅**，不要为了塞人强行用 21:9。
- 同一画面里避免选发色/服装主色过于相近的角色（例如两个蓝白长裙角色）；这是当前 v0.7.6 仍会串衣的主要场景。
- 用准确句式点名，如 `画DeepSeek、ChatGPT、Qwen、Grok四个人站成一排`；不要写 `multiple girls` 或同时写多个互相矛盾的人数。
- 5–6 人多抽 2–3 个 seed，选角色对应最准的一张；若需要商业级稳定逐人还原，下一步应评估 RS MultiCharacter Sampler 或 Anima 3.8B，而不是继续在 2.9B 上堆更多标签。

## 6. 文件与测试

- 新模块：`app/renderer/multi-character.js`（计数解析、精确人数 tag、去重契约、位置锚定句）。
- 直填计划：`app/renderer/app.js` 的 `buildDirectMultiCharacterPlan`、`resolveDirectMultiCharacterPlan`、`renderMultiCharacterHint`；`generate()` 在合成前等待计划并把 `multiCharacterCount` 传给主进程。
- 主进程：`app/main.cjs` 的 `multiRequested` 提前判定；多角色跳过单角色外观/禁用特征注入。
- 新 QA：`scripts/qa-multi-character.cjs`（18 项：人数解析、>6 拒绝、人数/名单不一致、换装覆盖、AI 多角色后处理、去重与主进程接线）。
- 相关旧 QA：`qa-ai-mascots.cjs` 6/6、`qa-character-matching.cjs` 51/51、`qa-character-overlay.cjs` 9/9、`qa-duplicate-character.cjs` 6/6。
