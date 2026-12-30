# Lumen Studio Flow 0.6.3 · UltraReal 年龄/体型语义、去限制化与头发材质

## 本轮整合目标

UltraReal 继续独立流程；本轮同时处理四个验收点：①玛丽/星野等娇小角色不被拉成成女，也不把 loli 变婴儿或成女；②头发减少塑料/动漫整片感；③脸/皮肤/布料材质保持真实；④站姿、动作、四肢与脚部稳定。所有新增内容都以“用户要求什么就输出什么”为准，不加入额外内容限制。

## 重要事实：新报的三张 Hoshino 不是 v0.6.2 生成

源 JSON 显示，用户新报的三张 UltraReal（`flow-1798607710007-1.json`、`flow-1798607710016-2.json`、`flow-1798607710025-3.json`，seed `907105307`，批量 3，1325×1766）来自 **v0.6.1 安装版**：最终 prompt 仍含旧版 `detailed toes / five distinct toes on each foot / one adult woman` 重量锚点，完全没有 v0.6.2 标记；本机安装版 asar 仍是 v0.6.1，v0.6.2 只发布了 Release，未覆盖安装。因此新报图里的巨脚/肢体问题主要来自 v0.6.1 旧流程，而不是 v0.6.2 新规则。但用户指出的“角色被成人化”确实是 v0.6.2 真实存在的问题，本轮一并修复。

## 改成什么

- **删除越界限制**：移除 UltraReal “服装优先/删除 naked body/nude 冲突”规则、`full clothing` 负向特判，以及额外分屏/多联/多格/重复人物负向；不再替用户决定穿不穿。正向与负向按用户输入传递，仅清理跨画风触发词与直接反照片标签。
- **删除全局成人/长腿强制**：删除 v0.6.2 的 `naturally balanced adult figure / long graceful legs / one adult woman` 全身与单人词，删除 `shortened legs / oversized head / disproportionate limbs` 负向。普通请求使用 `one woman`；一旦显式写年龄/体型（loli、petite、small frame、short stature、baby、infant、toddler、adult woman、mature woman、tall、long legs 等），`1girl` 改中性 `one female character`，用户原标签保留。主进程单人锚点同步中性。
- **年龄分层不串台**：loli/娇小保留 loli 原词并加 petite/small frame/short stature/youthful facial features，不加 baby/infant/toddler；baby/infant/toddler 保留原词、不加 loli/petite/青春词，并做多婴儿/多幼儿的结构性反群像；adult/mature/tall 不加 petite/青春词。
- **玛丽/星野角色提示**：对用户报告的 `mari (blue archive)`、`takanashi hoshino/hoshino (blue archive)` 只追加 petite/small frame/short stature/youthful facial features，并用中性主体词；用户明确写 tall/mature/adult woman/large breasts 时不覆盖用户请求。其他角色不会被全局缩小。
- **负向不粗暴**：反照片清理只保留直接矛盾词 `real person / realistic human / realistic face / realistic lips / realistic nose / normal human skin / real skin texture / human skin`；`western face / mature face / sharp jaw / heavy makeup / lipstick / nostrils` 等用户年龄/五官偏好完整保留。重复标签仅精确去重。
- **头发材质（参考改为真人 cosplay 假发）**：用户补充的四张参考是戴在假人头上的 cosplay 假发——细合成纤维、哑光、柔和反光、飞丝、分层发尾。此前把 `wig-like hair / synthetic wig` 当负向，会直接压制参考里最有用的细纤维与假发质感，这是发丝屡次改不动的关键。现在最终正向末尾（触发词之前）追加：`(realistic cosplay wig worn on the head:1.25), (fine synthetic wig fibers:1.3), (visible individual matte fibers:1.25), (soft sheen on synthetic fibers:1.15), (wispy flyaway fibers:1.25), (loose stray fibers crossing the main locks:1.2), (slightly frizzy wig ends:1.15), (layered cut wig ends:1.15), (subtle variation in fiber thickness:1.1), (realistic wig hairline and part:1.1)`；删除压制自然分缕的 `clumped hair` 和反假发词 `wig-like hair / synthetic wig`，只保留 `(anime hair:1.4) / (cel-shaded hair:1.4) / (smooth ribbon-like hair:1.3) / (flat hair sheets:1.3) / (solid hair chunks:1.3) / (helmet hair:1.35) / (solid hair mass:1.4) / (hard plastic shine:1.25) / (overly glossy hair:1.3)` 等整片动漫发束/硬亮塑料负向。光头/无人/已含目标纤维词时不追加。
- **CFG/采样保持**：头发实验比较 CFG 5.0/5.5/6.0、beta 调度器、dpmpp_2m、euler_a 和本地 `Anima_Detail_Tweaker` 0.5。CFG 对发丝几乎不变；beta/euler_a 把头发变成更平的整片；dpmpp 无增益；Detail LoRA 仅少量细节且不属于当前无 LoRA 依赖，故全部不采用。最终仍 er_sde + simple、30 步、CFG 6、无 LoRA。
- **物理可信光影**：UltraReal 最终正向尾部按场景追加光照描述。日光/海滩用“一个一致太阳方向、接地接触影与投影方向对齐、天空与地面反弹补光、曝光高光不过溢且暗部可读、自然色”；夜景/卧室/月光/室内昏暗用“一个一致光源方向、接地接触影与投影方向对齐、环境反弹补光”低光版本，不会把日光强加给夜景。负向仅追加与曝光/投影直接相关的轻量权重 `(overexposed:1.35) / (blown-out highlights:1.35) / (clipped white highlights:1.3) / (washed-out skin:1.25) / (inconsistent shadows:1.3) / (floating shadow:1.25) / (flat lighting:1.25)`；保留用户场景/时间，不改变内容。
- **大众审美与防畸形（不按种族/肤色排序）**：正向加入 naturally pretty face、balanced harmonious facial features、clear expressive eyes、健康真实肤质；负向加入 `(ugly face:1.25) / (deformed face:1.3) / (grotesque facial distortion:1.25) / (cross-eyed:1.25) / (uncanny valley face:1.2) / (bad teeth:1.2)`，减少丑陋、畸变、歪眼、怪笑、烂牙等失败图。对所有肤色和族裔使用同一套美观/健康肤质规则；软件不按肤色或种族排序美丑，不写种族贬称，也不硬编码任何族群为“丑”。用户仍可用正常、尊重的描述指定肤色/族裔外观。

## 实测

- 用户三张旧 Hoshino（v0.6.1 安装版）：脚部特写/坐姿/成人化/肢体问题。v0.6.3 同 seed、批量 3 低像素：三张均为单人站立、完整全身、娇小纤细、四肢正常、无巨脚/无交缠/无分屏。
- Mari 同 seed：v0.6.2 的成女高个 → v0.6.3 娇小纤细、单人全身、动作正常。
- 头发（Hoshino 同 seed）：改为“戴在头上的 cosplay wig”目标后，低像素与质量档下，发侧和发尾出现更多细合成纤维、飞丝、散落细束与分层发尾，平滑整片“动漫丝带”感和硬亮假塑料高光明显减弱，质感向用户参考的假发靠近。它仍是戴在角色头上的长发假发，不是要求真人头皮长出的天然发；UltraReal 底模的长发轮廓仍比真人摄影更风格化，若继续深入需要单独 hair LoRA/模型，本轮未为此改变独立无 LoRA 流程。
- 光影（Hoshino 同 seed）：只加正向日光描述时，高光仍会过曝；追加光照负向权重后，低像素复核中泳衣/皮肤高光收敛、云层和人物脚下接触影/沙地投影更一致，低像素试验曾出现的天空色阶伪影消失；夜景/卧室提示自动使用低光版本而不是太阳光。模型仍非物理渲染器，其他 seed 仍可能局部生成噪点或风格化折线。
- 提示词语义回归：`loli` 保留 loli + 娇小/青春词、无 baby；`baby` 保留 baby、无 loli/petite/青春；`adult woman` 无 loli/petite/青春；普通 `1girl, solo` 仍 one woman。只做字符串/QA 测试，未生成婴儿/幼童/裸体测试图。

## 保留

独立 UltraReal 路径、无 LoRA、触发词正向最末、跨画风触发词清理、全身短脚部锚点+手部保护、单画面锚点、材质/五官/织物引导、明确脚部特写保护、v0.6.1 真实系修复以及 v0.6.0 画风保真均保留；精细质感/现实/半现实和其他 24 个画风不改模型、LoRA、参数或拼装路径。

完整证据：`docs/STYLE_TUNING.md` 第 8 节、教程 `20.15 v0.6.3`、任务报告 `REPORT-v0.6.3.md`。
