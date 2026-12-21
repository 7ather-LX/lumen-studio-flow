# Lumen Studio Flow 0.3.58

## 参考图识图与提示词准确率的增量修正

针对 0.3.57 的多种子复测：6 画风 × seed `2026122101/2102/2103` 共 18 张。0.3.57 相比 0.3.56 明显改善了构图和参考元素保留，但这不是稳定复刻：例如 anime-cel seed2103 仍出现宽景/全身，fine-texture seed2102/2103 出现舔手指而非自己脚、脚趾融合，2.5D 厚涂/插件现实模拟的部分种子仍有脚趾异常。本版只做有证据、能确定验证的增值改进，不承诺解决所有 T2I 解剖与构图波动。

### 修改

1. **不让已被标签否定的错误 caption 继续进入 AI**
   - 上版只在提示里写 `CAPTION_CONFLICT`，但【画面描述】本身仍保留 “Anime girl holding a phone. The phone is black...”。
   - 现在 `stripConflictingCaptionSentences` 只在 caption 与 WD14 冲突确认时（caption 提到 phone、WD14 无任何 phone 标签且有 high heels/strappy heels/unworn shoes/black footwear 鞋证据）删除冲突句，保留紫甲、绿眼、棕长发、吐红橙领带等其它描述；原始 caption 存在 `state.visionContext.rawCaption` 供排查。
   - 若所有 caption 句都与标签冲突，降级为明确提示句，不回退到错误原文。

2. **清理提示词助手仍偷加的冲突景别/姿势**
   - 0.3.57 多种子复测发现：助手仍可能在通用参考图请求中写 `from side / upper body`，和足部特写的 `extreme close-up / face and foot close-up` 相冲突；模型有时因此画出更宽景别/全身或错误肢体关系。
   - 新 `stripUnsupportedVisionFraming` 只在“通用、不锁最终画风”的参考图模式启用，移除 `from side/from front/from above/…, upper body/full body/close-up, sitting/standing/leaning back/arched back/looking at viewer/implied motion` 等由助手自加但原始 caption、WD14 tags、用户 hint 均无依据的构图/姿势词。
   - 原文证据确实支持时保留；其它非参考图请求和普通脑洞写词不受影响。VISION_MODE 的禁用清单同步补了 `from side`、`looking at viewer`。

3. **调研候选识图模型，不盲换默认**
   - 查阅官方资料：Qwen2.5-VL 技术报告强调动态分辨率、精确定位与结构化抽取；JoyCaption Beta One 是面向扩散模型训练、无审查、覆盖动漫画风的专门 caption VLM；ComfyUI-QwenVL 支持 GGUF/PyTorch。
   - 实际下载并测试 Qwen2.5-VL-7B-Instruct Q4_K_M（4.68GB，mmproj 1.35GB）+ JoyCaption Beta One Q4_K_M（4.92GB）+ mmproj。
   - Qwen2.5-VL-7B Q4 即使提高到 `image-min-tokens 1024`、整图/裁切分别试，仍把脚看成手/手机、鞋认成吹风机/锤子，不能作为替换。
   - JoyCaption 对“close-up、紫色指甲、心形瞳、手拿黑色高跟鞋”的识别明显好于 Florence，但在整图上仍会把“舌头接触脚底”说成舔鞋，换追问/裁切才给出脚；同一提示的多次回答自相矛盾，不能作为可信默认依赖。
   - 结论：不把需要额外 5GB+ 显存/下载且结果不稳定的模型塞进默认安装；保留现有 Florence-2 + WD14，采用标签交叉纠错、证据约束和确定后处理。候选权重只在测试目录，不进产品/发布。

### 验证

- `scripts/qa-vision-fidelity.cjs` 20/20：新增 caption 清洗（保留其它描述/全冲突降级/无冲突不改）、参考图冲突机位后处理（自加清掉、证据支持保留、普通请求不动）、原脚部锚点/启动等待等全部保持。
- 旧 `qa-vision-people` 17/17、`qa-character-matching`51/51、`qa-prompts`10/10、`qa-sanitize`6/6、`qa-traits`6/6、`qa-realism-anatomy`9/9；`qa-flow`20/24、`qa-appearance`4/5 同基线失败集合。
- 0.3.57 多 seed 与去冲突 tag 的 A/B 图、Qwen/JoyCaption 原始回答都在 `tools\llm-bench\ai-lab\multiseed-0357-2026-12-21` 和 `vl-quality-2026-12-21`。去冲突 tag 的 A/B 表明文本更干净，但 T2I 仍有解剖/手-脚混淆波动，属于模型能力边界，不吹为“根治”。

### 边界

- 此版是准确率小幅精进，不是完美复刻保证。真正需要高还原时使用软件里的参考图功能；本轮目标只是内置识图/提示词助手的准确率。
- 没有改模型、LoRA、默认参数、metadata、成人边界；没有换默认识图依赖。
