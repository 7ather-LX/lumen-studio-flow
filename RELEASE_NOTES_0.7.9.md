# Lumen Studio Flow 0.7.9 · 真实系三画风自然语言核心与精简管线

v0.7.8 后真实模拟三画风仍出现手指/脚趾数量与结构错误、肢体或人物数量错误、二次元大眼与发丝像合成假发。v0.7.9 按 UltraReal v3 模型卡重做真实系单主体链路：不再继续堆负面词，而是删除旧标签堆叠，保留自然语言场景、动作与必要负向。全部安全测试使用成年角色、完整日常服装、非性化姿势与提示词。

## 修改

- **自然语言单主体主句**：渲染端在摄影前缀后生成 `A natural single-subject photograph of <主体+动作>, alone in one continuous scene, full body, entire figure fully visible.`。动作支持 `standing/sitting/seated/lying/walking/...`，包括 `one adult woman sitting upright...` 这种主语与动作在同一 tag 的写法；保留发型、服装、场景与用户原文。
- **主进程真实系单主体精简**：新增 `realisticMinimal`，跳过旧手部解剖大段正向、脚部数趾/展示正向、全身/单人多组加权块、`film still` 默认词与重复主体锚点；保留手/脚结构负向、材质/布料标签、自然发丝与物理光影。UltraReal 打开书/站姿最终提示词从 1844/1564 字符降到 1161/1146 字符。
- **默认平底鞋与构图负向**：只在单人真实系、`full body`、有坐/站/走等动作、无任何脚/鞋/袜词、且非床/浴/泳池/海滩/瑜伽等场景时，提前注入 `wearing simple closed-toe shoes with both feet flat on the floor`。负向补一只裸脚、鞋不一致、脚穿一脱一、裁头/脸部出框、脚被裁等；显式裸足/袜类/脚部特写/脚姿和床浴场景不套。
- **现实模拟与半现实模拟切到 UltraReal 写实微调**：`real-simulation` 与 `semi-real-simulation` 的底模改为 `Anima_UltraReal_finetune_v3.safetensors`。`real-simulation` 移除旧三层 Anima-base 质感 LoRA（新底模+旧栈在 seed 20270923 复制两个相同女人）；`semi-real-simulation` 保留原 `_40` 三层栈以维持柔和材质区别（已测 9 个 seed 未复制）。三个真实系预设均不继承设置里的全局/手动 LoRA，`real-simulation` 加入专用底模严格校验。
- **自然发丝**：默认改成自然真发标签；只有用户显式写 `wig / cosplay wig / synthetic wig / 假发` 才使用真实 cosplay 假发材质引导。修正用户报告的“发丝质感奇怪”。
- **显式脚部特写不被误抑制**：新增 `promptRequestsFootFocus()`，识别 `foot focus / feet focus / toe focus / soles facing the viewer / both feet raised toward the camera / foot anatomy study` 等明确请求；它不进入普通场景的“单主体精简抑制”分支，恢复 `two feet, ten toes / five toes per foot / extra toes` 等专项结构约束。普通站姿、床浴等未提脚场景仍按原规则不展示脚底。
- **保留旧能力**：显式脚部特写、多人与非现实画风的原脚部/解剖规则未删；显式袜类覆盖、不对称丝袜、真实兽耳/尾巴、年龄/体型语义均保留。

## 安全实测

全部为低像素 1024×768（4:3）或 768×1024（3:4）、30 步、CFG6、完整服装、非性化提示词。

| 画风 / 场景 | 结果 |
| --- | --- |
| UltraReal 打开书 10 seed | 10/10 单人物、脸与全身完整、双脚穿鞋落地、无复制 |
| UltraReal 站立 10 seed | 10/10 单人物、脸与全身完整、双脚穿鞋落地、无复制 |
| UltraReal 安全版白床用户场景 3 seed | 3/3 成年真实人像、藏蓝短发青绿发梢、呆毛、金边眼镜、黑高领长裙、白蕾丝过膝袜+深色渔网袜错配、白床卧室自然光、双脚可见、无复制 |
| real-simulation 白床/打开书/站立 3+3+3 | 最终无 LoRA：9/9 单人物、全身、真实照片脸 |
| semi-real-simulation 白床/打开书/站立 3+3+3 | UltraReal 底模+保留校准栈：9/9 真实人像、单人物，无复制 |

UltraReal 20 个打开书/站姿 seed 按人工目检的核心结构（真实人脸、单人物、四肢/全身完整、动作物理合理、未见人物复制）20/20 通过；其中 6 张开书/站姿的高风险手部做了 3 倍放大抽查，未见明显多指或融合指。**这 20 张图的脚被鞋或袜覆盖，不能用来判定裸足足趾。**这是本组安全样本人为目检结论，不是全量像素级解剖审计，也不保证任意 seed、任意高难姿势。

## 明确未解决：显式裸足足趾

另外按用户建议做了安全的显式脚部专项（成年、完整棉裤、非性化、双脚脚底/脚趾朝镜头，1024×768、30 步、CFG6）：

- 无 LoRA 的 3 个 seed（20270931–933）放大核对：每只脚均为 **6 趾**，不是缩略图误判。
- 给 `UltraReal` 临时挂载 `foot_anima_v4.safetensors` 0.55 + `foot_study_style` 的 3 张，LoRA 确实实际加载，脚底纹理有变化，但仍是 6 趾。
- 同一 LoRA 再提高到 CFG9，并加强 `six toes on each foot / sixth toe / polydactyly` 等多趾负向，3 张仍见多趾。
- 结论：**裸足足趾结构未达标、未解决**。本版恢复了显式脚部特写的专项正向/负向约束（避免被 `realisticMinimal` 误抑制），但模型仍会数错；不将穿鞋/袜包脚样本当作足趾验收，也不宣称任意 seed 的裸足脚趾正确。临时 foot LoRA 试验已回滚，UltraReal 默认仍无 LoRA。

## QA 与边界

- `qa-foot-regression` 11/11、`qa-realism-fidelity` 21/21、`qa-realism-polish` 8/8、`qa-realism-anatomy` 16/16、`qa-style-batch` 8/8、`qa-style-lora` 3/3。
- 全量 QA、构建、发布与本机安装核验见任务交付报告 `REPORT-v0.7.9.md`。
- 半现实/现实模拟的部分手部与袜类纹理细节仍随 seed 波动（例如个别半现实白床图袜面/裙长变化）；本版不把这些包装成“模型级零错误”。
- 旧 `real-simulation` 质感栈与当前写实微调不兼容，已移除；如果用户自己外挂 LoRA，请自行确认风格与模型匹配。

保留 v0.7.8 的全部修复与证据。
