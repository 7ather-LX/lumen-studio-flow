# Lumen Studio Flow 0.7.13 · 作品详情由“模型”改为“画风”

用户要求把作品详情页中显示的“模型”改为显示画风。v0.7.13 已完成这一界面调整，不改变任何生成算法。

## 改动

- 作品详情元数据区的“模型”字段改为“画风”，显示中文画风名，例如：
  - `ultrareal` → 插件现实模拟
  - `real-simulation` → 现实模拟
  - `semi-real-simulation` → 半现实模拟
  - `fine-texture` → 精细质感
  - `anime-cel` → 平面赛璐珞
- HTML 字段由 `imageDetailModel` 改为 `imageDetailStyle`；`openImageDetail()` 通过 `styleDisplayName(image.style)` 显示名称，不再显示底模文件名。
- 显示读取生成时保存的 `style` 字段。本地生成的元数据原本已保存；v0.7.13 给外部 API 生成元数据也补写 `style`，避免 API 图片没有画风记录。
- 高清化产物继续使用来源画风或既有的推断画风。
- 旧作品、导入图或没有 `style` 记录的图片显示“—”，不根据模型文件或提示词猜测画风。
- 底模与 LoRA 文件名仍保留在作品 JSON 元数据中，便于排查；已有 PNG、JSON、画风算法、提示词清洗、模型和 LoRA 均不改动。

## 验证

- `qa-gallery-timeline.cjs` 扩到 4/4，新增：作品详情字段与 JS 接线、五种画风 ID 到中文名的映射、缺失 `style` 回退“—”、未知 ID 原样显示、本地与 API 元数据都保存 `style`。
- 更新应用内帮助与完整教程中的详情字段说明，并替换图文教程的作品详情截图为 v0.7.13 界面（显示“画风 插件现实模拟”）。
- 全量 32 套 QA 中 30 套通过，仅 `qa-appearance`（4/5）与 `qa-flow`（21/24）两个历史旧失败，无新增失败；`qa-gallery-timeline` 4/4、`qa-help-handbook` 15/15。
- 安装版实际打开隔离样本验证：有 `style` 的作品详情字段名为“画风”、值为“插件现实模拟”；没有 `style` 的旧格式作品显示“画风 —”；旧 `imageDetailModel` 字段不存在。构建、安装与 Release 核验见 `REPORT-v0.7.13.md`。
