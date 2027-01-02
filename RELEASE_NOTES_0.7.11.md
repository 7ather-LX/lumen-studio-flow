# Lumen Studio Flow 0.7.11 · 四档画风分路：UltraReal 回滚直转，半现实恢复原半写实，现实保留 coser

> **后续修复说明（v0.7.12）**：本版的四档分路与 UltraReal 保留角色名路线保留；但摄影路线仍会残留部分绘画/2.5D/电影风格词，且 `@2025`、`strands` 有孤儿残片，已在 v0.7.12 补全清理。当前行为与提示词审计见 `RELEASE_NOTES_0.7.12.md`。

用户实测 v0.7.10 后确认：UltraReal 虽然更接近真人，但角色辨识度明显下降，插件真实模拟应当保留角色名直接转换，而不是套用“生成相似 coser”的去名逻辑。另一个明确要求是：插件真实模拟、现实模拟、半现实模拟、精细质感四档的出图逻辑与流程必须区分，不能一刀切。v0.7.11 按这两个要求重新分路。

## 四档画风合同

| 画风 | 底模 | LoRA | 命名/角色处理 | 提示与流程 |
| --- | --- | --- | --- | --- |
| 插件现实模拟 `ultrareal` | `Anima_UltraReal_finetune_v3` | 无 | **保留角色名**直接转换；不自动加权重、不走 coser 去名或标志特征补齐 | 回滚到 v0.7.9：`guardUltrarealPrompt()` 只清独立 `umamusume` 等二次元词，保留 `sakura chiyono o`；保留自然语言主句、精简管线、默认鞋 |
| 现实模拟 `real-simulation` | `Anima_UltraReal_finetune_v3` | 无 | **coser 照片路线**：不保留角色姓名，由角色库补发色/瞳色/兽耳/尾巴/发饰等标志特征，用户服装优先 | 保留 v0.7.9 现代写实管线；`prepareCoserCharacterPrompt()` 仅此档生效 |
| 半现实模拟 `semi-real-simulation` | `Anima-2.9B-preview-v1` | `_40` 三层：context detailer、light concepts、skin texture | **保留角色名**与原角色外观；不套 coser 去名 | 恢复原半写实直转：v0.7.8 prompt guard 与旧流程，不共用 UltraReal/现实模拟的现代精简管线 |
| 精细质感 `fine-texture` | `anima-base-v1.0` | 原精细质感三层（无 `_40`） | 不套真实系去名/降权 | 原旧流程与参数不动 |

## 具体改动

- 删除 v0.7.10 的 `ULTRAREAL_NAME_WEIGHT = 0.30` 与 `prepareRealismCharacterPrompt()`，把 coser 去名函数改名为 `prepareCoserCharacterPrompt()`，并把调用收窄为只对 `real-simulation`。
- 渲染端恢复两套专用清洗：
  - `guardUltrarealPrompt()`：UltraReal 的 v0.7.9 行为，全局清理独立 `umamusume`，保留主体名，保留 detailed eyes/hair 的旧版清理逻辑。
  - `guardLegacySemiPrompt()` / `simplifyLegacySemiPrompt()`：半现实模拟的 v0.7.8 行为，全局清理独立 `umamusume`，不清 detailed eyes/hair，不删角色名。
- 三个 compose 入口按画风分流：UltraReal → `prepareUltrarealPrompt`；现实模拟 → `prepareRealSimulationPrompt`；半现实 → `guardLegacySemiPrompt`，不再让半现实共用现实模拟或 UltraReal 的入口。
- 主进程把现代真实系条件收窄为 `ultrareal` / `real-simulation`：默认平底鞋、单主体精简管线、现代脚部抑制、自然写实收尾块不再作用于半现实模拟；半现实模拟恢复旧的正向姿态句与旧脚部处理。
- UltraReal 不再进入 coser 去名函数，也不做姓名降权；`sakura chiyono o` 原样保留，`umamusume` 作为独立作品词按 v0.7.9 清掉。
- 动漫类画风与多人场景不参与本次真实系分流，多人逐人身份绑定保持不变。

## 验证

- 静态 QA：`qa-realism-fidelity.cjs` 24/24，新增并校验“UltraReal 不进入 coser 去名/加权函数”、三套 prompt guard 各自行为、四档底模/LoRA 合同与 compose 回滚结果；`qa-style-batch.cjs` 8/8。
- 端到端 smoke（成年、完整日常服装、非性化提示词；低像素、30 步、CFG6；同 seed 20271111；四档各 1 张）：
  - UltraReal：实际模型 `Anima_UltraReal_finetune_v3.safetensors`、无 LoRA；最终提示词含 `sakura chiyono o`、无 `umamusume`、无 `:0.3)`；画面回到较风格化但角色正确的直转路线。
  - 现实模拟：实际同底模、无 LoRA；最终提示词无 Sakura 名、有 `RAW photograph of a real human woman`，保留马耳/发饰/尾巴等标志，画面为真实 coser 照片路线。
  - 半现实模拟：实际模型 `Anima-2.9B-preview-v1.safetensors`，实际加载 `_40` 三层 LoRA；最终提示词保留 Sakura 名与 `detailed eyes`，画面为半写实动漫直转路线。
  - 精细质感：实际模型 `anima-base-v1.0.safetensors`，实际加载原三层 LoRA；保留姓名与 `umamusume`，画面为原精细质感路线。
- 全量 QA：32 套中 30 套通过，仅 `qa-appearance`（4/5）与 `qa-flow`（21/24）两个历史旧失败，无新增失败。`qa-foot-regression` 11/11、`qa-realism-polish` 8/8、`qa-help-handbook` 13/13 均通过。
- 构建与安装：构建产物通过 asar 合同检查（版本 0.7.11、四档模型/LoRA、UltraReal/半现实保留姓名、仅现实模拟 coser 去名）；安装版本 UI 显示 v0.7.11，帮助与教程含四档分路说明；安装版用同参数重跑四档，四张图与开发版哈希逐张一致（`results/realism-v0711/20270101/exp3-installed-four-style`）。
- 证据目录：`results/realism-v0711/20270101/exp1-ultra-rollback-v079`（UltraReal 回滚 2 张）、`exp2-four-style-contracts`（开发版四档契约 smoke，含 manifest 中的模型、LoRA、最终提示词）与 `exp3-installed-four-style`（安装版复核）。全量 QA、构建、Release、安装核验与产物哈希见任务目录 `REPORT-v0.7.11.md`。

## 回滚范围与边界

- v0.7.10 的 UltraReal 0.30 留名降权已回滚；UltraReal 重新采用 v0.7.9 的保留姓名直接转换，不承诺真实照片脸。
- v0.7.10 的半现实模拟 coser 去名补细节已回滚；半现实模拟恢复原 `Anima-2.9B-preview-v1` + `_40` 半写实直转。
- 现实模拟的 coser 路线保留；它只对角色库可识别的 canonical 补齐已知标志特征，库外角色名不保证处理。
- 精细质感未改。
- v0.7.9 的显式裸足足趾 6 趾问题仍未解决，本版只处理画风分路与角色名，不改足趾。
