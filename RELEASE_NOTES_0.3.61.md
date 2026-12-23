# Lumen Studio Flow 0.3.61

## 修复丝袜语义：beautiful white stockings must cover the feet, not naked toes

### 用户复现与根因

用户报告“插件现实模拟”生成白丝时腿穿丝袜、脚掌脚趾却完全裸露。用用户整段原始输入在0.3.60隔离环境真实复现（ultrareal/16:9/seed2026122301，53.8s success；结果见 `tools\llm-bench\ai-lab\socks-fix-2026-12-23\repro\evidence\baseline-ultrareal`，画面与用户截图同症状）。

1. Danbooru语义：`barefoot` = 脚完全裸露、包括没有袜子；`no shoes` = 穿袜子/过膝袜/连裤袜但不穿鞋（官方wiki barefoot/no_shoes）。用户原串同时有 `barefoot` 和 `white lace thighhighs`，模型在两个互斥概念间折中成“袜腿+裸脚”。
2. 0.3.60 main仍把 `barefoot` 和 `white lace thighhighs` 同时送入模型，并在脚部处理中追加 `detailed toes, five toes per foot, accurate toe count, clean foot anatomy`；ultrareal等现实系又追加 `REAL_ANATOMY_POS`（five toes per foot）。正常裸足这是对的结构提示，搭配白丝反而更鼓励裸露脚趾。
3. 影响面：对所有28个画风做预览亲测，修复前28/28预览都同时保留 barefoot+white lace thighhighs。其中`real-simulation`/`semi-real-simulation`还会因“保留≥4词或结构短词”的简写过滤把三词的`white lace thighhighs`整个删掉，只剩barefoot，连袜类都被删。`garter straps`等同时会丢。
4. 顺带发现：用户原始字符串是 `PROMPT: ... NEGATIVE: ...` 的单个粘贴块。0.3.60只在主进程把NEGATIVE之后截掉，负向栏仍是默认值，用户提供的整段负向实际上没有生效；PROMPT:标记还会残留在正向。这是独立于袜类的输入解析缺陷，本版一起修复。

### 0.3.61 改动

1. **包脚袜类语义统一**（主进程权威 + 渲染器预览一致）
   - 识别 `thighhighs/pantyhose/stockings/tights/fishnets/kneehighs/over-knee socks/socks`（支持空格/下划线/连字符，全大小写）。
   - 当正向同时出现 `barefoot/barefooted/bare feet/bare toes/裸足…`：改为 `no shoes`（或“不穿鞋”），不再保留裸足音；追加 `hosiery covering both feet and toes, legs and feet fully enclosed in legwear fabric, stocking-covered feet`。
   - 同轮将裸足词放入负向、保留袜类正向；若负向中有 `no shoes`（与正向目的相反），成对移除。若渲染器预览已转为no shoes，主进程仍会识别并清理负向冲突。
   - 明确例外：单独裸足、单独袜类、toeless腿袜（明确露趾）、footless紧身袜、黑色露趾袜、unworn/已脱袜与barefoot共存不改；不误伤旧foot-closeup guard（其没有袜类证据的测试保持）。
2. **现实系画风**
   - `REAL_SIM_STRUCTURE_RE`加入袜类与garter straps等短词，真实/半现实不再简写丢袜类。
   - `applyRealSimulationSafetyGuard`对“包脚袜类+特殊镜头”的脚部锚点由 `exactly two bare feet resting flat...`改为 `exactly two hosiery-covered feet... toes enclosed by the stockings`并抑制barefoot；普通全裸足分支保持原输出。
   - 所有含袜类的正常足部强化也改走“袜包脚趾”正向/负向，不再对丝袜提示追加detailed toes裸脚强调。
3. **异色/异类袜**
   - 中文映射覆盖灰丝/灰色过膝袜、肉色丝袜、渔网袜/过膝、蕾丝、透肉、条纹、彩色/双色及红蓝紫粉绿黄橙棕丝袜；英文颜色变体与tights/stockings/fishnets/socks/kneehighs由统一regex识别。
   - 肉色用真实可查的Danbooru标签 `brown pantyhose, see-through pantyhose`（另有sheer透明锚点），不是把实体棕色袜直接当肤色。
   - NSFW标签设置→服装：新增23项可点击chips（现共53项，含原选项）；UI搜索能匹配中文名/英文tag。原有黑丝→black pantyhose、白丝→white thighhighs、过膝袜、吊带袜、丝袜保留。
4. **粘贴包装 PROMPT/NEGATIVE**
   - UI paste识别普通包装块：正向去PROMPT:写#prompt，NEGATIVE尾写#negative，更新预览；不影响已有AI JSON粘贴。
   - 主进程sanitizePromptText也作兜底：提取负向并入negative、去PROMPT标记，避免仅通过脚本/输入法填入时丢失。

### 验证

- 新增 `scripts/qa-legwear.cjs` **10/10**：用户原冲突、25种袜类/色彩/材质词、裸足单用不改、toeless/footless/unworn例外、bare feet/bare toes/中文、渲染器预览归一、现实系特殊镜头改hosiery-covered、真实/半现实简写保留、NSFW服装选项完整性/无重复、中文映射；`qa-realism-anatomy.cjs` **11/11**，`qa-sanitize.cjs` **8/8**（新增PROMPT/NEGATIVE拆分），旧 vision/character/prompts/traits等保持通过，旧flow/appearance失败数不变。
- 修复后源代码：ultrareal/16:9/同一seed2026122301，按UI正常粘贴拆分后的真实生成53.8s success。正向无barefoot，含 `white lace thighhighs, no shoes, hosiery covering both feet and toes, stocking-covered feet, ...`；负向含barefoot/bare feet/exposed toes。实际成图与用户截图/0.3.60基线同构图同seed对照：**双腿白丝从大腿连续包到脚趾，脚掌/脚趾不再裸露**。仍保留黑灰短发青挑染、猫耳女仆头饰、白蕾丝连裤/大腿袜、趴姿托腮。证据在 `lab/evidence/patched-ultrareal-split`+`lab/outputs`；三方对照 `comparison-0.3.60-vs-0.3.61.jpg`。
- **最终0.3.61安装包**（逐字节同源）再次实际运行：用户原串正确拆到正/负两栏，ultrareal、16:9、seed2026122301、55.9s success；最终Comfy正向`barefoot=False / no shoes=True / white lace thighhighs=True / hosiery covering...=True / detailed toes=False`，负向`barefoot=True / no shoes=False / exposed toes=True`。实际图双腿白丝连续包到脚趾，脚趾/脚掌不再裸露，同时保留黑灰短发青挑染、猫耳女仆头饰、趴姿托腮。对照图 `tools\llm-bench\ai-lab\socks-fix-2026-12-23\comparison-0.3.60-vs-0.3.61.jpg`。
- 另两实际验证：`real-simulation`（白蕾丝过膝袜+barefoot，seed2026122302，53.9s success）脚掌被半透明白丝包覆而非裸脚，证实真实/半现实简写不再丢袜子；`anime-cel`（fishnet thighhighs+barefoot，seed2026122303，77s success）鱼网纹理延伸到腿脚、脚部为深色网袜覆盖而非裸足。两图分别见 `results\fixed-0361-realsim-white.png`、`results\fixed-0361-animecel-fishnet.png`。
- 对28画风重新预览：**28/28**均不再含barefoot正向，且保留white lace thighhighs并生成包脚锚点；real/semi/ultrareal/fine-texture/anime-cel重点检查通过。实际出图仅验证重点画风与用户原始样例，未把全部28画风都各渲染一张。

### 边界

- 不更换模型/LoRA、不改采样参数或metadata；T2I仍非100%确定，极少数提示/seed可能残余脚趾拼接或袜口细节误差。本次目标是纠正被软件提示词明确推反的语义，不宣称解决所有丝袜绘制。
- 用户原始NEGATIVE含 maid/blue hair/2.5D 等同时与正向 maid bikini/dark grey hair等有交叉的词；程序尊重用户提供负向（除与已归一no shoes直接冲突的词），不擅自删除其它用户负向。
