# Lumen Studio Flow 0.7.12 · 摄影路线提示词清洗补全：清掉 UltraReal / 现实模拟残留风格词

用户实测 v0.7.11 的插件真实模拟后反馈：只要提示词带大量二次元、2.5D、厚涂和电影风格词，角色就会重新动漫化；干净提示词的参考图则较正常。用户要求软件在生成流程内自动清理这些干扰词，同时作品详情页继续显示自己填写的原始提示词。

## 查明的问题

用用户原提示词审计最终正向提示词，发现 v0.7.11 的摄影清洗只删了部分高权词，以下内容仍被送进 UltraReal：

- `long sleeves dramatic chiaroscuro`、`cinematic composition`、`rich atmospheric depth`、`fine art portrait`、`film still`、`detailed background`、`anamorphic`、`dynamic composition`、`depth of field`、`shallow depth of field`；
- 孤立标签 `clean`、`soft`、`delicate`、`crisp` 和由 `detailed hair strands` 删除后留下的 `strands`；
- `@2025 score_8` 被质量词正则删掉 `score_8` 后留下孤儿 `@2025`，随后又追加正确触发器，最终出现两个 `@2025` 相关标签。

现实模拟的旧 guard 漏项更多：它还会把 `thick brushstrokes`、`impasto painting`、`layered paint texture`、`painterly realism`、`3D figure render`、`pseudo-3D shading`、`soft global illumination`、`ambient occlusion`、`subsurface scattering`、`cinematic bokeh` 等传入绘制。

## 修复

- 在 `app/renderer/ultrareal-tuning.js` 的 `cleanPrompt()` 内新增 `stripPhotoStyleInterference()`，作为 UltraReal 与现实模拟 coser 的摄影提示词清洗：
  - 先移除完整 `@2025 score_N`、孤儿 `@2025` 与质量词，避免触发器残片；
  - 再按词组删除绘画、2D、2.5D、3D、动画、精细画风、电影风格、电影调色与景深包装；
  - 同时清理 `soft`、`delicate`、`crisp`、`clean`、`strands` 这类孤立词；
  - 对夹在内容标签中的短语只删短语本身。例如 `long sleeves dramatic chiaroscuro` 变成 `long sleeves`，不会丢掉长袖信息；
  - 清理空括号、空标签、重复括号与多余空白。
- 调用路径：
  - **UltraReal**：`guardUltrarealPrompt()` 之后由 `cleanPrompt()` 执行；保留 `sakura chiyono o` 等角色名，不加 0.30 权重，不套 coser 去名。保留 `@2025 score_8` 末尾且只出现一次。
  - **现实模拟**：`guardRealSimulationPrompt()` 同样调用摄影清洗；仍保持 coser 去名、角色库标志特征补齐、用户服装优先。它与 UltraReal 的区别仍是角色名与底模提示路线，不是把两档合并。
  - **半现实模拟**：继续使用 `guardLegacySemiPrompt()` / `simplifyLegacySemiPrompt()`，不套用摄影风格清洗，保留原半写实流程。
  - **精细质感**：不调用该模块，原动漫精细质感清洗与参数不变。
- **作品详情保留原文**：生成仅使用清洗后的最终 `prompt`；输入框原文继续存入 `originalPrompt`，作品详情仍显示用户原文。安全成人完整服装实测的输出 JSON 中，`originalPrompt` 仍含 `thick brushstrokes`、`painterly realism`、`2.5D` 与 Sakura 名；最终 `prompt` 已清理。

## 验证

- **用户完整风格块审计**：用户原提示词 1809 字符 → UltraReal 清洗后 965 字符 → 最终 compose 1283 字符；最终不含上述任何风格干扰词，保留 `sakura chiyono o`、红棕发、蓝眼、兽耳/尾、耳罩、服装、长袖、`realistic skin texture` 与腮红描述。`@2025` 只以 `@2025 score_8` 出现一次，无空标签。
- **现实模拟**：同一安全风格块走 coser route，最终提示词无 Sakura 名、无 2.5D/厚涂/电影风格词，保留兽耳/尾巴等特征；输入 JSON 的 `originalPrompt` 仍是原始提示词。
- **实测参数**：成年、完整日常服装、非性化安全变体；3:4、高像素基础 1152×1536（性能档 custom、关闭 Hires）、30 步、CFG6、seed 20271202。旧代码对照曾因质量档自动开启 1.15× Hires 生成 1325×1766，已另存目录并重新跑关闭 Hires 的 1152×1536 对照，避免把尺寸差异混入结论。
- **结果边界**：干净提示词、加风格词、安全用户风格块的高像素对照均显示 UltraReal 保留角色名时仍有一定模型级动漫脸倾向；额外加入 RAW/摄影句的 boost 试验结果不稳定，未写入产品。本版修复的是已确认的代码层提示词污染，不把 UltraReal 宣传为可保证真人照片脸；需要照片级 coser 可用现实模拟。
- **QA**：`qa-realism-fidelity.cjs` 26/26，新增完整风格块清理、UltraReal 原始输入不改写、`@2025` 唯一、现实模拟 coser 同清、半现实/精细质感不误伤；`qa-help-handbook.cjs` 14/14、`qa-duplicate-character.cjs` 6/6。全量 32 套中 30 套通过，仅 `qa-appearance`（4/5）与 `qa-flow`（21/24）两个历史旧失败，无新增失败；详见 `REPORT-v0.7.12.md`。
- **安装版复核**：安装版 v0.7.12 的 UI 版本、帮助、教程、四档分路历史说明与 21 条 AI 拟人目录通过；用同参数重跑四组，四张图与开发版逐张哈希一致，manifest 的模型、LoRA、提示词等合同字段一致。
- **边界**：v0.7.9 的显式裸足足趾 6 趾问题仍未解决；半现实模拟与精细质感没有套用本次摄影清洗，这是分路差异，不是漏改。

证据目录：`results/realism-v0712/20270102/`。构建、Release 与本机安装详见任务目录 `REPORT-v0.7.12.md`。
