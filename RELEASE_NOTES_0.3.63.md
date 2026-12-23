# Lumen Studio Flow 0.3.63

## 一、真实模拟系列：脚趾结构专项 + 多人/额外肢体回归

### 复现与基线（0.3.62 installed，同seed）

仍用用户指定的高难场景：粉发紫瞳成年女性仰躺床、双腿叉开、两脚底向镜头，一腿白蕾丝过膝袜，一腿黑渔网袜。`fine-texture`上的0.3.62改善不作为真实系结论，因此逐个实跑：

| 画风 | 0.3.62基线（seed2026122304） | 发现 |
|---|---|---|
| `ultrareal`（插件现实模拟） | 1840×1032 success | 白袜脚像光滑无分趾的手套团块，画面还疑似多出裸脚趾/肢体；真实系没有吃到有效脚趾强化 |
| `real-simulation`（真实模拟） | 同上 | 单人可维持，但脚趾偏少/融合，白袜脚和黑渔网脚的趾形都不够清楚 |
| `semi-real-simulation`（半真实模拟） | 同上 | **最严重：直接生成两个女人，每人一条腿/一只脚**，违背 `1girl, solo`；脚趾形状也部分融合 |

关键发现：真实系渲染层把 `1girl, solo` 改写成 `one woman, alone`。`real/semi`的短句简化器又把两词的`one woman`丢掉，主进程反群像只匹配旧的 `solo/1girl/1boy`，最终权重的多人负向根本没注入。半现实2.9B模型因此裂成了两位女性。这是与脚趾计数分开的**多角色/肢体归属回归bug**，本次一并修。

### 搜索与受控实验（只改最终提示词/CFG，其他模型、LoRA、seed、尺寸、采样器不变）

基线历史在隔离Comfy8190中克隆，`run-realism-variants.cjs` 写入 `realism-digit-2026-12-23/evidence/*.json`。主要候选：

- 仅 `ultrareal` CFG4.5→6：仍白袜脚无分趾，只提升一些跟随，**不够**。
- `semi` 加单人正句“one adult woman, only one woman in frame, single person, solo female”+前置 weighted二人负向：4.5已从两人变一人，证明主体重复是主因。
- 仅给 `real/semi` 加长自然语言脚部结构句：`real`脚趾更可辨但CFG4.5仍有融合；`semi`在4.5或6都反而更容易裂成两个女人，**长句不适合半现实**。
- `semi`: 改用短加权 `(five distinct toes on each foot:1.45), (five visible toes on both feet:1.4), (individually separated toes:1.4), (realistic toes:1.3), (visible toe gaps:1.35), (correct number of toes:1.35), (natural toe proportions:1.3), (each toe clearly defined:1.3)` + 更强prefixed脚趾neg + 单人句 + CFG6：一人、两腿归属同一身体，趾垫成排更可辨。
- `ultrareal`/`real-simulation`: 尾部加自然语言真实解剖句（两脚均穿各自袜、每足一拇+四小趾、可见趾缝/趾垫/脚跟足弓、恰好两脚两腿属于同一女性）+ 最前加权融合趾/mitten feet/featureless sole/extra toes/third foot等；再加单人句和CFG6：最终成图与成功候选像素哈希一致（ultrareal）。

**位置很关键**：第一轮把自然句/单人句放在 DEFAULT_STYLE与去重之前，实测同seed又裂成两人/构图退化。已把真实系最终guard移到 style suffix、dedupe、footGuard **之后**、输出workflow之前；最终有效正向以单人句→脚部句结尾，负向以脚部neg→单人neg→原负向开头。这与受控成功候选顺序一致，重建后实际通过。CFG只改真实系画风默认值，不改采样器/模型/LoRA/步数/seed；用户之后仍可手调。

### 最终0.3.63构建实测

隔离目录、独立profile、独立Comfy端口，真实界面按键+有效提示导出：

| 画风 | CFG / success | 耗时 | 实际图 |
|---|---|---|---|
| ultrareal | 6 / success，seed2026122304 | 60.9s | 单女；白丝脚与黑渔网脚分别有较明显趾垫/趾缝，不再是无分趾手套团块 |
| real-simulation | 6 / success，seed2026122304 | 62.0s | 单女；白袜脚出现分明的趾行/趾间隙，黑袜脚趾垫可辨；构图更聚焦脚底 |
| semi-real-simulation | 6 / success，seed2026122304 | 86.3s | 从基线两个女性恢复为**同一女性两条腿、一白蕾丝一黑渔网**，两脚均有成排趾垫 |

结果文件：`realism-digit-2026-12-23/results/fixed-0363-*.png`；三行基线/修复对照：`realism-0362-baseline-vs-0363-fixed.jpg`。有效提示确认真实系保留了 `one woman`、尾部单句/脚部句，负向无之前的空转。 

**额外压力 seed2026122305**：`semi-real-simulation`仍为单女且趾形较清楚；`ultrareal`也仍为单女，但白袜脚趾变细长、比例异常，且似乎有不自然的多趾观感。没把这一张藏掉：单人防裂在两张seed上成立，**脚趾数量/关节质量依然不是100%可靠**，透视脚底/薄袜变形是T2I numerosity难点。对`real-simulation`未额外抽第二seed。未新增模型/controlnet/detailer权重，未宣称完全解剖级修复。

### 回归/工程

- `app/main.cjs`新增 `promptRequestsSingleHuman`、`applyRealismFootGuidance`尾部整合（单人句/负向 + 足部分支：ultra/real自然句，semi短权重）。
- `app/renderer/app.js`: `REAL_SIM_STRUCTURE_RE`保留 `one woman/single adult person/alone`；三真实系 `STYLE_AUTO_PARAMS.cfg=6`；恢复自动反群像trigger。
- `qa-realism-anatomy.cjs`由11→**14/14**：新增真实系默认CFG、one-woman识别、简写保留、尾部顺序、单人/足部组合幂等、非真实系不误注入。
- `qa-legwear.cjs` **12/12**、`qa-character-matching.cjs` **51/51**、`qa-character-overlay.cjs` **7/7**、`qa-sanitize.cjs` **8/8**、`qa-prompts.cjs` **10/10**、`qa-vision-fidelity.cjs` **28/28**、`qa-vision-people.cjs` **18/18**、`qa-traits.cjs` **6/6**；旧的 `qa-appearance.cjs` 4/5、`qa-flow.cjs` 20/24 与基线相同，不是本轮新增回归。

## 二、角色库首批40条精选：中文名/别名/拼音 + 仅长相外貌 overlay

### 用户确认的规则执行

1. 不仅中文名，还加**外貌描写**；只写长相/发色/瞳色/头脸和稳定生理特征，**不写衣服穿着**。
2. 来源逐条可追溯，不用批量机翻；`source_checked=2026-12-23`。
3. 按库内`pop`优先，用户自己的角色已满足不触碰；本机`user-characters-source.json`的edits122/custom12及`character_aliases_extra.json`182条未改。
4. 首批独立overlay小批30–50，经测试后接入；不改两个庞大原始JSON/生成源。
5. 同名谨慎：重复/已有同名/译名不确定者不进首批，宁可顺延。

### 数据与合并

- 新文件 `app/renderer/characters-curated-zh.json`：schema `lumen-character-overlay@1`，batch `2026-12-23-zh-appearance-01`，**40条**，合计**58个中文名/别名项、116个拼音串、179个外貌tag（去重60种）**。17条有主名之外的额外中文简称/异名。
- 覆盖：`zh` **1,441→1,481 / 16,043（9.0%→9.23%）**；40条全部新增拼音与外貌tags。按热度前列、跳过重复/同名的结果名单包括 `小遥、爆豪胜己、温迪、平泽唯、最原终一、东条希、高町奈叶、寅丸星、缠流子、薮猫、姬海棠果、西木野真姬、天津风、结月缘、丛云、大淀、田井中律、霍青娥、香风智乃、园田海未、涩谷凛、村纱水蜜、木之本樱、矢泽妮可、北方栖姬、绚濑绘里、秦心、永江衣玖、茨木华扇、酒吞童子、华生·阿米莉亚、星井美希、柊镜、鬼人正邪、莫德雷德、渡边曜、西住真穗、琴吹紬、泉此方、南小鸟`。
- 中文来源：39条萌娘百科对应/重定向/命名空间页面（逐URL校验HTTP页标题），华生·阿米莉亚为中文维基条目；每条overlay含`sources` URL。数据附录 `character-library-project-2026-12-23/name-source-check.json`记录检查状态。
- 外貌：先取该条目**原有**`tags`中的物理词，再由人工逐条剔除全部衣服/制服/帽子/手套/丝袜/鞋、首饰/发饰、手持物、角色职业/魔法少女身份、暴露姿态/冲突胸围等。示例变更为：爆豪胜己保留`spiked hair, short hair, blonde hair, freckles, red eyes`，剔除`shirt`；原版小遥剔除`red shirt`；温迪剔除`hat/shirt/long sleeves`，只保留发型发色；薮猫剔除全部衣服袜子只保留兽耳/尾巴/发色瞳色；酒吞童子保留`oni/fangs/skin-covered horns/发瞳`剔除kimono及体态词。验收不局限于关键词黑名单（含179项全量白名单可审计），并且每条外貌必须为原row tags子集，不凭空生成新的服装/属性。
- 运行时 `loadCharacterCatalog`：主库+扩展库→加curated overlay→应用用户外观override，因此**用户设置仍然最后胜出**；未知canonical忽略，已有中文不覆盖，重复merge幂等，原row对象不改。同步`CHARACTERS`旧视图，使候选/灵感列表和动态facts一致；静态`characters.js`源文件仍未直接重写。
- 匹配增强：`characterFactsFor`仅对带`curatedBatch`的已审计短中文别名允许二字的强边界匹配（如“画智乃/绘里/真姬/海未/奈叶”），仍要求前后明确语境；普通英文短词/两字母不放开，原有白露误读负例/原创硬门/同名规则/多角色QA通过。

### 测试

- 新增 `scripts/qa-character-overlay.cjs` **7/7**：
  1. 40条schema、全存在原库、原本缺zh、主名/别名/拼音/URL齐全；
  2. 40条外貌全为物理既有tags子集，179项无服装/配饰/身份；至少2项；
  3. 别名/拼音与其它既有条目精确碰撞=0；已排除同名高风险项未偷渡；
  4. 真正执行app的loader+merge：16043行保持、zh/alias/pinyin/tags到位、tags_source=curated-appearance-overlay、旧CHARACTERS视图同步、未选角色完全未改；
  5. 幂等/未知tag不创建/已有中文不覆盖/用户appearance override最终胜出；
  6. 真实matcher：40条中文全名40/40+40条compact拼音40/40全部命中正确CANONICAL，facts含zh和physical tags且无shirt/uniform/dress/kimono等服装；
  7. 中文异名（巴巴托斯→温迪、非洲山猫→薮猫、姬海棠→姬海棠果等）、短别名语境、泛词不误命中、旧博丽灵梦正常命中、加贺只命中既有碧蓝版而不会被本批误抢、原创门不回退。
- 后续批次建议：继续按热度，对确有同名角色先做候选消歧再入库（舰C加贺/赤城/长门/爱宕/翔鹤、重复Fate贞德系、其他同名等本批已明确暂缓）；不拿机翻补空。

## 发布检查

- 最终 asar SHA256 `83f9d61c76c43d35802e8723bd7dc1f7c28540044b926437846a0d66290950fe`，50,916,793B；已验证 main.cjs/app.js/characters*.json/overlay 与源码逐字节一致，包含新函数/overlay/CFG6。
- **本机安装状态**：发布/测试时用户的正式 Lumen Studio Flow 实例（PID18200，20:26启动）仍在运行0.3.62，独占锁定已安装`app.asar`，因此没有强关或热替换正在使用的程序；本机`Program Files`下正式安装版仍是0.3.62。0.3.63成品已在独立目录、独立profile验证，并已上传GitHub Release（Setup约162MB、Portable约138MB），可运行Setup或关闭旧实例后再更新。所有我们自己的测试进程已结束；实际0.3.63隔离实例只在自己的工作目录生成，没有写正式outputs/config。
