# Lumen Studio Flow 0.7.10 · 现实系两套角色转换：UltraReal 保留姓名降权，现实/半现实按 coser 去姓名补细节

> **后续回滚说明（v0.7.11）**：本版中 UltraReal 保留姓名并降到 0.30、以及半现实模拟按 coser 去名补细节，已在 v0.7.11 回滚。当前行为是：UltraReal 恢复 v0.7.9 保留角色名直接转换；半现实模拟恢复 `Anima-2.9B-preview-v1` + `_40` 三层 LoRA 的半写实直转并保留角色名；只有现实模拟保留 coser 路线。请以 `RELEASE_NOTES_0.7.11.md` 与当前代码为准。

用户反馈：真人提示词出图正常，但输入动漫角色名后，即使开头有真人描述与 `@dslr_photo`，UltraReal 仍会出现动漫大眼、人偶皮肤和假发式发丝。v0.7.10 复现并定位为角色名/角色 canonical 的强二次元先验，同时按两套不同产品逻辑分别处理。

## 两套转换逻辑（不得混用）

- **UltraReal / 插件现实模拟：直接用写实模型转换角色，保留相关角色姓名标签。**
  - 渲染端修复 canonical 破坏：此前会全局删除 `umamusume`，把 `sakura chiyono o (umamusume)` 改成 `sakura chiyono o`；现在只删除独立的 `umamusume` 标签，保留 canonical 供角色库匹配。
  - 主进程在角色库外观注入后，为未加权的角色 canonical 自动加默认权重：`(sakura chiyono o (umamusume):0.30)`。姓名仍在模型提示词中，不是删除姓名；用户显式写的权重不被覆盖。
  - 原因：安全 A/B（成年、完整毛衣长裙、非性化，未复现原泳装组合）中，未加权和 0.85/0.70/0.55 权重仍是动漫/人偶脸；0.30 与 0.15 回到真实照片。默认采用 0.30，在保留姓名标签与真实感之间取平衡。
  - 用户可手动提高姓名权重，但更高权重可能重新触发动漫脸；这是当前模型的取舍。
- **现实模拟 / 半现实模拟：生成“与目标角色相同打扮的 coser”，不保留角色姓名标签。**
  - `prepareRealismCharacterPrompt()` 对 `real-simulation / semi-real-simulation` 单主体删除角色 canonical、中文名、作品名/作品中文名及 `1girl / 1boy / solo / umamusume / horse girl` 等身份标签。
  - 不删外观：发色、瞳色、发型、兽耳、尾巴、发饰、服装、场景与动作保留；用户指定服装优先。
- 动漫类画风不剥离角色名；多人场景保留逐人身份绑定，不受本次改名处理影响。

## 角色辨识特征

- 主进程在角色库外观注入后，额外补回非服装类标志特征，避免“为了真实删光角色特征”：
  - Sakura：`horse tail / hair flaps / hair flower`（另有既有 `horse ears / brown hair / blue eyes` 等）。
  - Makima：`ringed eyes / braided ponytail / sidelocks`（另有既有 `yellow eyes / red hair / long hair` 等）。
  - 只补外观标志，不把原设白衬衫、黑领带、袖套强加到用户换装；例如用户写灰外套黑裤时保持灰外套黑裤。
- 同步修正 `matikane fukukitaru (umamusume)` 特例，避免替换后残留 `(umamusume)`。

## 安全验证（成年、完整日常服装、非性化）

- UltraReal 带 `sakura chiyono o (umamusume)`：未加权/0.85/0.70/0.55 为动漫脸；默认 0.30 后 5/5（seed 20271011–20271015）为真实人脸与自然发丝，提示词仍保留带权重的角色名。
- UltraReal `makima (chainsaw man)` 2/2 真实人脸、白衬衫黑领带正常、外观保留。
- UltraReal 只给角色名、不给外貌词 4 张（Sakura 2、Makima 2）：姓名保留并降权，角色库补出标志特征，用户指定服装未被覆盖。
- 现实模拟只给 Sakura 名字 1/1、半现实模拟只给 Makima 名字 1/1：最终提示词无角色姓名，补出标志特征，画面真实、服装为用户指定。
- 不带角色名的去名基线图哈希不变；安全测试未复现原用户提示的泳装/性化组合。

## QA 与边界

- `qa-realism-fidelity.cjs` 23/23，新增：UltraReal 留名并降权、现实/半现实去名补细节、用户显式权重不覆盖、外观标志补齐、换装优先、动漫/多人不误改。
- 仅对角色库能识别的 canonical 生效（`characters.json / characters-extra.json`）；库外角色名不保证处理。UltraReal 保留姓名但默认降权；现实/半现实 coser 路线不保留姓名。
- v0.7.9 的显式裸足足趾 6 趾问题未受影响、仍未解决；本条只处理角色名与动漫脸/角色辨识度。
- 全量 QA、构建、Release 与本机安装核验见 `REPORT-v0.7.10.md`。保留 v0.7.9 的全部修复与限制说明。
