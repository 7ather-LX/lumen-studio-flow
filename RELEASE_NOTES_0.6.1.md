# Lumen Studio Flow 0.6.1 · 真实模拟系列修复

## 修复内容

- **插件现实模拟（UltraReal）不再被旧 25D LoRA 污染**：它是独立微调底模，没有专属 LoRA。0.6.0 的 legacy 回退会让它仍加载设置里的 `25d_anima_v1.safetensors`（强度 1），与界面的“无独立风格 LoRA”提示矛盾。0.6.1 明确禁止 UltraReal 继承全局/手动 LoRA，强度滑杆禁用并显示 0，实际 LoRA 与作品元数据一致。
- **UltraReal 触发词回到正向最末**：粘贴 `PROMPT: ... NEGATIVE: ...` 到同一输入框时，`@2025 score_8` 曾在拆分负向后落入 negative。现在渲染器先拆正负段再组合画风，主进程再强制该触发词只出现在正向末尾、从负向清除；旧客户端或手写粘贴也会被纠正。
- **现实模拟/半现实模拟保留身份与服装**：不再按“至少 4 个英文词”删除短 tag。`foxian`、`heart-shaped pupils`、`purple fingernails`、`light blue collar`、`red ribbon`、`holding black hair styling tool`、`close-up / face focus / slightly from below / looking at viewer` 等内容全部保留，只移除质量词与 2.5D/赛璐珞/柔光/油光/暗角电影等冲突画风包装。1girl 转为 one woman，保留不冲突的机位与姿态。
- **脸部+脚部近景不再被改成全身**：真实系人体保护不再因 `slightly from below` 等词，把特写提示词替换成 `full-body shot`、追加“双脚平放于身下”并加入“脚在前景/脚趾朝镜头”负面；同一提示词不再同时包含 `extreme close-up` 与 `full-body`。
- **脚部保护不再凭空加道具/覆盖构图**：仅在缺少构图时追加参考脚部锚点；只有提示词出现鞋/高跟证据且手中没有明确持物时，才追加持鞋锚点。`from side` 不再覆盖用户已有的 `slightly from below / face focus / toes near mouth`。
- **单脚近景只约束一只脚**：真实系脸部+单脚近景使用 `one raised foot near her face / exactly one foot visible in frame / second foot out of frame` 与 `(second foot:1.4)` 等负面，不再强塞 `two feet, ten toes / five distinct toes on each foot`。普通双脚场景与全身 squat 的风险保护保留；非真实系插画/2.5D 的旧参考图锚点不变。
- **LoRA 元数据如实记录**：单 LoRA 记录名称与强度；多 LoRA 栈记录名称列表、逐项强度与整体风格倍率；未加载配置 LoRA 的 UltraReal 记录为空 LoRA。

## 验证

- 使用同一提示词、seed `1651099246`、同一本地工作流，分别运行 896×896 低像素与 1472×1472 质量档（1280 + Hires 1.15、30+10 步）真实三档对照。修复前，现实/半现实的输出丢失蓝领、红结、心形瞳、紫甲与服装，并出现通用毛衣/吊带或错误手持鞋；UltraReal 元数据加载 `25d_anima_v1`，提示词同时含 `full-body shot` 与 `extreme close-up`，触发词在负向。
- 修复后，现实模拟恢复蓝领/红结/心形瞳/紫甲与手持造型工具；三档真实系的 `full-body`/`full-body shot` 冲突、精确两臂两腿、`two feet, ten toes`、凭空持鞋锚点消失；UltraReal 元数据 `lora` 为空、`@2025 score_8` 只位于正向末尾且只出现一次。真实系模型仍有随机性：复杂脚趾/衣料细节可能随 seed 变化，残余比例问题需多抽/换 seed 或改用参考图，不能保证每张完美。
- 新增 `qa-realism-fidelity.cjs`；更新现实系人体、袜类、视觉脚部与帮助手册回归；打包版/安装版实际启动与出图复核见报告。

## 画风与依赖

本次不改变 28 个画风的数量、底模或正常渲染参数；精细质感/2.5D/插画继续原生成路径。UltraReal 仍使用 `Anima_UltraReal_finetune_v3.safetensors` 专用底模，不加载任何风格 LoRA。完整参数与根因说明见仓库 `docs/STYLE_TUNING.md` 第 6 节。
