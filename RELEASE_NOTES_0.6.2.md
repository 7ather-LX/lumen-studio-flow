# Lumen Studio Flow 0.6.2 · 插件现实模拟（UltraReal）定向优化

## 这次改了什么

- **坚持独立流程，不做共享管线统一**：UltraReal 仍是 `Anima_UltraReal_finetune_v3.safetensors` 专用微调底模、无 LoRA、30 步 / CFG 6.0、`er_sde + simple` 的 legacy 独立生成路径。没有迁入 `style-tuning.js` 的共享非 legacy 管线；精细质感、现实模拟、半现实模拟、其他 24 个画风的模型/LoRA/参数/拼装流程均未改变。新增规则集中在独立文件 `app/renderer/ultrareal-tuning.js`，并由主进程再做一次兜底。
- **清掉跨画风污染**：UltraReal 最终提示词不再保留精细质感的 `@anifr`、`@Semi2realisti`、`@skintextureV1`、`@skintextureV1_40`、`fine-texture` 触发词；UltraReal 自己的摄影触发词与 `@2025 score_8` 保持。
- **清掉反照片负向残留**：第三组复现中，UltraReal 负向带着 `real person / western face / realistic lips / realistic nose / nostrils / sharp nose / mature face / heavy makeup / sharp jaw / normal human skin / full clothing` 等精细质感旧约束，和 UltraReal 的真实脸部/皮肤目标以及用户服装直接相反。现在只对 UltraReal 按完整标签剔除这些继承词、跨画风触发词，并去掉完全重复的负向标签；保留 `worst quality / wrong hair color / bad anatomy / extra fingers / plastic` 等有效用户约束。
- **新增 UltraReal 专用材质与脸部引导**：正向加入自然对称五官、清晰眼神、健康真实肤质/细纹/毛孔、单根柔软发丝/细碎飞发/自然发丝光泽、服装原色/织纹/褶皱、自然成人身材与修长腿部；对显式 `jelly-like / metal / latex` 皮肤不覆盖成自然肤质。负向新增塑料皮肤、蜡瓷/玩偶皮、过度光滑合成皮、塑料发/假发感/头盔发/硬亮胶质发、变形脸、不对称眼、不自然身材比例、过大头、缩短腿、不协调肢体与分屏/双联/多格/重复人物约束。
- **修正全身比例/脚部抢镜**：旧 UltraReal 对含 `feet` 的全身提示词追加数百 token 的巨型脚趾权重锚点（`(detailed toes:1.3) / defined heels and arches / two feet, ten toes ...`）与权重负向。现在全身、非脚部特写时只保留一条短 `natural bare feet, five toes per foot, clean foot anatomy`（袜类仍按袜类处理），跳过第二层巨型脚趾正负块；手部保护保留。明确的脚部特写、脸部+脚部特写、脚底/脚趾入口等原保护不变。另加单人连续全身画面锚点，避免分屏。
- **A/B 中确认的反例**：全身若使用 `head-to-body ratio / torso-to-leg proportions / balanced head-to-body ratio` 等“比例表”术语，UltraReal 会把它读成多视图比例图，同 seed 生成左右两个人物。因此全身只追加紧凑材质标签 + 连续全身锚点；中近景才使用自然语言核心描述。该约束已写进 `docs/STYLE_TUNING.md` 第 7 节，不要回退。
- **服装与裸露冲突优先服装**：正向同时出现明确服装（长袖/衬衫/裙子/泳衣等）和 `naked body / nude / topless / clothingless` 等裸露标签时，UltraReal 删除裸露冲突词并保留服装。第三组含裸露要求的原始提示词没有用于复测；使用白衬衫/正常肤色安全变体，未生成裸露图片。
- **不调 CFG/步数**：对比 UltraReal CFG 4.5/5.0/6.0，4.5–5.0 更柔但更偏动漫/玩偶；6.0 更接近旧版写实 3D/摄影质感，因此默认 30 步 / CFG 6.0 保持。质量档仍可自动 Hires 1.15。

## 实测

- 三组用户提示词、同 seed：Mari `1906613988`、Alsace `908897760`、Satono `1687735314`。低像素档与质量档（1152×1536 + Hires 1.15 等，Hires 后约 1328×1768 / 1768×1176 / 1768×1328）均实际出图。
- **Mari**：旧 v0.6.1 同 seed 低像素是巨大脚底/比例失常；v0.6.2 是完整单人全身、脸和身体比例正常、无分屏。质量档同样为单人全身。
- **Alsace**：白泳衣、蓝开衫、蓝长发、黑光环/头饰、沙滩与赤脚稳定；发丝由塑料高光变为较柔软自然的分缕与光泽，服装结构完整。质量档仍为 UltraReal 写实质感。
- **Satono 安全变体**：旧 v0.6.1 是蓝皮、怪异脸；v0.6.2 为自然肤色、正常五官、白色长袖衬衫，保留马耳/马尾、棕长发、卧室夜景、蓝眼与诡异气氛。质量档同样是自然皮肤与布料，未出现裸露图。
- QA：24 套中 22 套全过，`qa-realism-fidelity` 15/15（新增 4 项 UltraReal 净化/材质/全身锚点回归）。仅既有 `qa-appearance` 4/5 与 `qa-flow` 21/24 未过，和 v0.6.1 基线相同，与本轮无关。共 303/307 通过。
- 发布前使用真实 Electron UI 生成以上低像素与质量档证据，作品 JSON 记录：style=`ultrareal`、model=`Anima_UltraReal_finetune_v3.safetensors`、lora 空、loraStrength 0；最终 prompt 无精细质感触发词（第三组），`@2025 score_8` 只在正向最末且一次。

## 边界

UltraReal 是社区微调，仍有随机性；脸、手指、腿长、饰物细节不可能保证每个 seed 完美。本轮修复的是可复现的触发词/负向污染、反照片残留、缺少材质引导、过度脚趾权重和服装/裸露冲突，不是更换底模或承诺 100% 治愈。建议需要特定服装/比例时正向写清具体标签，并固定 seed 多抽筛选。

完整证据：`docs/STYLE_TUNING.md` 第 7 节、教程 `20.14 v0.6.2`、任务报告 `REPORT-v0.6.2.md`；对照图见任务目录 `results/ultra-opt/AB-ultra-v061-vs-v062-low.jpg` 与 `results/ultra-opt/final-high/ultra-v062-high-trio.jpg`。
