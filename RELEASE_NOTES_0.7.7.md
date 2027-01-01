# Lumen Studio Flow 0.7.7 · 写实脚趾/袜包脚复发修复与 AI 关键词要求覆盖

本版处理两类回归：真实模拟/精细质感等画风再次出现脚趾异常、袜腿与裸脚语义冲突；内置 AI 关键词助手在长输入下仍只输出约 76 个标签、notes 却膨胀到上千字。

## 1. 脚部问题为什么又出现

### 1.1 不是 v0.7.4 的改动被整体回退

- v0.3.61 建立了 `barefoot` + 袜类 → `no shoes` + “袜包脚趾”的归一化；v0.7.4 新增 `isRealisticGroundedPose`，在普通写实姿势里跳过展示型脚部锚点。
- v0.7.4 只处理 `real-simulation`、`semi-real-simulation`、`ultrareal`，**精细质感始终被排除**。因此精细质感普通请求仍会进入旧脚部大块，追加 `two feet, ten toes, five distinct toes on each foot, (detailed toes:1.3), (five toes on each foot:1.3), detailed feet...` 与 `applyDigitAnatomyGuidance` 的 `FOOT_TOE_ANATOMY_POS`、加权多趾负向。
- v0.7.4 的守卫还要求提示词同时出现明确的站/坐/走等动作词。真实模拟等画风只要写“全身、白丝、裸足”但没写 standing/sitting，也会绕过守卫，落回旧堆叠。v0.7.6 没有修改 foot 逻辑本体，所以这些遗漏仍在；不是被 v0.7.6 多角色改动“改坏”的。
- 另外，v0.7.3 为保护多人“一个裸足、一个穿袜”，故意让**多人**提示跳过单人裸足/袜类归一；若多人里所有角色都被要求穿袜包脚，旧逻辑不会自动改写。多人请明确写成“两个人都穿白色过膝袜、不穿鞋”或“左边裸足，右边穿白袜”，不要用全画面同时写 `barefoot + stockings` 的歧义写法。

### 1.2 修复

- 新增 `ORDINARY_FOOT_GUARD_STYLE_IDS = 真实三风格 + fine-texture`。脚部守卫不再依赖必须出现明确站/坐动词；只要有全身或脚/袜/鞋类词，并排除脚部特写、脚底朝镜头、抬腿/交叉腿、低机位、深蹲/跪姿/杂技等展示型请求，就进入普通守卫。
- 普通守卫不再追加任何 `detailed feet / detailed toes / two feet / ten toes / five toes on each foot` 正向堆叠，也不调用脚趾放大；只保留很短的 `natural bare feet, clean foot anatomy`（纯裸足）或袜包脚覆盖句，并保留轻量解剖约束。
- 袜类普通场景追加 `hosiery covering both feet and toes, stocking-covered feet, hosiery fabric fully enclosing the feet, covered toes`，并把 `barefoot / bare feet / bare toes / exposed toes / toeless legwear / open-toe hosiery` 放入负面。
- 不靠正向“数趾”硬逼，改为适度加权负向：`(extra toes:1.25)`、`(more than five toes:1.2)`、`(fused toes:1.25)`、`(polydactyly:1.2)`、`(deformed feet:1.15)` 等，避免模型为了满足锚点把镜头拉向脚趾。
- 明确脚部特写、脚底展示、脚+脸近景、多人请求仍走原有脚部保护；`applyRealismFootGuidance` 的摄影专属长句仍只限三种写实风格，精细质感不会因此变成写实脸或换底模。
- `normalizeFootwearLegwearConflict` 仍优先保证单人语义：`barefoot + white thighhighs` 会改成 `no shoes` + 袜包脚，不再让“裸足”正向把脚尖拉出袜面。

### 1.3 实际验证与边界

- **提示词层确定性证据**：v0.7.6 精细质感同一普通请求的最终 prompt 为 1038 字符，含 `two feet, ten toes...`、`(detailed toes:1.3)`、`(five toes on each foot:1.3)`；v0.7.7 为 841 字符，已无这些堆叠。真实模拟无站姿词的 v0.7.6 最终 prompt 为 1765 字符（旧脚趾大块），v0.7.7 为 1172 字符。
- **安全 A/B（768×1024、低像素档、成人、完整日常着装、非性化）**：
  - 白过膝袜 + “裸足”写法（seed 20270711～20270714）：v0.7.6 精细质感出现只拍下半身/脚部、脚底朝镜头的构图；v0.7.7 同 seed 输出完整人物，丝袜从腿到脚尖连续包覆，未见裸露脚趾。
  - 真实模拟无站姿词（seed 20270713）：v0.7.6 把双脚画成巨大的脚底特写；v0.7.7 仍可能选择坐姿并把脚底朝向镜头，但脚部已被丝袜完整包覆，未见裸趾或明显多趾。这是模型构图局限，不声称已彻底消除。
  - 纯裸足坐姿、精细质感（seed 20270811/20270812）：v0.7.6 与 v0.7.7 都可得到每足五趾；v0.7.7 不再给普通请求下发数趾堆叠。**多趾在本机这组单 seed 基线中未稳定复现**；确定存在的是高危提示词堆叠，已移除，实际多趾仍可能随 seed/分辨率出现，不能承诺模型级零多趾。
  - 证据目录：任务目录 `results/foot-v077/20270101/`（`baseline-en`、`baseline-bare`、`baseline-sit`、`after`、`after-bare`、`final` 等，均含 manifest 与最终提示词）。
- 公开依据：Danbooru 的 barefoot/no shoes 定义；Anima Prompt Guide 关于手脚崩坏与 negative 的建议；Anima 社区脚部 LoRA（足部修复、袜类/脚趾训练）说明脚趾与袜类确实是模型弱项；Anima 的 Qwen3 0.6B 文本编码结构。资料链接整理在 `docs/STYLE_TUNING.md` 与任务报告。

## 2. AI 关键词助手：不是让 AI 盲目吐更多标签

### 2.1 根因

1. 系统规则要求单人大约固定 **45–60 个标签**；重试/编辑轮也重复同样要求。
2. 校验器把单人有效标签上限设 84、raw 96；但真正更严的是 `enforceCharacterFacts` 和 `aiNormalizeDataObject` 里两处 **`.slice(0, 76)`**。长输入下模型生成的更多细节会被静默砍掉；由于先截断再校验，往往连重试都不会触发。
3. notes 允许 1200 字，系统规则还要求分点写「识别依据 / 防错点 / 未确认项 / 一致性检查」，等于鼓励模型把要求总结搬进 notes。
4. 本地 LLM 的 JSON schema 把 `negative_prompt` 锁定为 `enum: [""]`，用户说“不要文字/水印/橙色滤镜”时无法成为真正的负面词，只能塞进正向或 notes。

### 2.2 历史核对：不是故事画室导致的

- 固定 45–60 规则可追到 v0.3.53（commit `611be51`，2026-12-19）；notes 四段模板在 v0.2.63（commit `0b3c074`，2026-11-25）；76 标签硬截断在 v0.3.71（commit `5ed60e5`，2026-12-25）。
- 故事画室从 v0.4.0（commit `e1ba3e8`，2026-12-26）开始。v0.6.0（commit `58d7941`，2026-12-28）只是重排/改写同一 45–60 规则，没有引入它。
- AI 助手与故事画室的任务提示、输出 schema 本来就分开；助手长输入问题由上述通用 AI 后处理和规则造成。

### 2.3 修复

- 取消固定 45–60 目标，改为要求驱动：**每个用户明确要求都要有对应英文标签或简短关系短语写入 prompt；明确排除项写入 negative_prompt；不得只放在 notes**。输入越密，prompt 自然变长；仍禁止同义词填充、空泛质量词和无依据扩写。
- 预算改为单人 180、多人 240、同角色多实例 160 标签（校验与后处理同步）；正常长输入不再在 76 处截断。
- notes 降为“最多 2 条、总长不超过 120 个中文字符”，只写真正未确认项、库内未收录警告；不再要求识别依据/防错点/一致性检查，不再重复已写入 prompt 的默认补全；渲染端硬上限 120 字。
- `negative_prompt` schema 允许非空、最多 480 字符；渲染端只吸收最多 10 个未与正向冲突的用户明确排除项，质量/解剖/画风负面继续自动生成。
- 助手标签以 `no / without / not` 开头的，移到负面（保留 Danbooru 正向 `no shoes`）；`not smiling` 等改成 expressionless 等正向；明确排除词同时从较长的正向标签中去除，避免“正面又出现 watermarks/logos”。
- 模型偶尔把 `negative_prompt:` / `notes:` 误写进 prompt 字符串时，渲染端确定性拆回/截断；互相冲突的景别（full body + medium shot、upper-body full-body）会按全身优先收口，避免自然语言标签里暗藏第二机位。
- 用户未指定的背景/光线/镜头仍可合理默认：未指定背景默认 `simple background` / `plain neutral backdrop`，未指定光线默认 `soft natural lighting`，未指定镜头默认平视/适当景别；不得改变角色身份、服装、年龄或用户明确场景。

## 3. 真实 LLM 复测（本机 Qwen3.5-9B + 原应用界面）

| 输入 | v0.7.6 最终输出 | v0.7.7 最终输出 |
| --- | --- | --- |
| 69 字短请求 | 32 标签 / 488 字符 / notes 139 字 | 21 标签 / 359 字符 / notes 1 字 |
| 682 字详细请求 | 76 标签 / 2145 字符 / notes 1008 字 | 63 标签 / 1969 字符 / notes 6 字 |
| 1368 字超密请求（角色+全部服装道具+图书馆细节） | **76 标签（硬截断）/ 2090 字符 / notes 818 字**；末尾仅到 “height 172cm”，后面纽扣、木梯、七本书、秋雨、时钟、地毯、吊灯等细节被丢弃 | **83 标签 / 3513 字符 / notes 42 字**；172cm、左手划伤/右手墨迹、三颗纽扣、木梯、七本厚书、秋雨梧桐、4:10 时钟、地毯金边、黄铜拉链等均进入 prompt，明确排除项进入 negative |

样例与完整 JSON 在任务目录 `results/ai-keywords-v077/20270101/`（`baseline`、`before-verylong`、`after7-final` 等）。

**边界**：模型仍可能在超长左右手关系中写反（本次多轮抽测中既有正确两轮，也有一次把“右手放桌沿、左手抱书”写反）。v0.7.7 解决的是固定长度/静默截断/notes 承载内容/负面字段无法执行等产品层问题；不能把 9B 模型的语义理解变成数学保证。超复杂手部关系建议在结果里复核，或拆成较短提示分步生成。

## 4. 验证与版本

- 新增 `scripts/qa-foot-regression.cjs` 7 项、`scripts/qa-ai-requirements.cjs` 8 项；原有 `qa-legwear` 12/12、`qa-realism-anatomy` 16/16、`qa-realism-fidelity` 19/19、`qa-realism-polish` 7/7、`qa-multi-character` 18/18 继续通过。
- 版本按小版本策略从 v0.7.6 升至 v0.7.7，不升 0.8/1.0；继续支持 2–6 人多角色同框，不改变画风底模、LoRA 与采样参数。
