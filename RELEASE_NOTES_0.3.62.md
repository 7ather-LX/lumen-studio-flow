# Lumen Studio Flow 0.3.62

## 脚趾/手指数量与结构强化（高难异材质双足丝袜实测）

### 基线实际复现

提示：长粉发紫瞳女孩仰躺床上，膝盖弯起、双腿分开，双脚脚底朝镜头；左腿白蕾丝过膝袜、右腿黑渔网连裤袜，配 `mismatched legwear, asymmetrical legwear, no shoes`。0.3.61 installed、`fine-texture`、16:9、seed2026122304、batch1、约57.8s success。图：`tools\llm-bench\ai-lab\feet-fix-2026-12-23\results\baseline-0361-fine-texture-seed2026122304.png`，foot crop在evidence。

观察：

1. 姿势/景别大体正确，但两只脚底都是光滑、无清楚趾缝的“手套状/肉垫”，左脚几乎完全没有分趾，右脚只有模糊褶皱；脚趾数量无法清点，不能称为正常五趾。
2. 两条大腿都出现白蕾丝边+渔网花纹叠加，两只脚底也看不出“一白过膝袜、一黑渔网袜”的分工。异色异材质袜子语义被混合。
3. 0.3.61虽然修好了“袜腿裸足”，但为袜类分支把 `detailed toes` 去掉只留covered anchors；强负向也无加权、追加在后方。模型仍会靠柔软混合的脚底先验画成团。

### 网上资料结论

- [Demystifying Numerosity in Diffusion Models—Limitations and Remedies (arXiv:2510.11117)](https://arxiv.org/html/2510.11117)：当前T2I在数量遵循上普遍弱，模型更依赖噪声先验，单纯放大模型/数据与提示数字不能保证逐实例计数；需要计数感知布局/结构引导。
- [RHanDS: Refining Malformed Hands for Generated Images with Decoupled Structure and Style Guidance (arXiv:2404.13984)](https://arxiv.org/abs/2404.13984)：对畸形手要用重建mesh的结构引导+保留风格的细化，不只是堆形容词。
- 开源工具方向：ADetailer/ADetailer-Neo以YOLO检测手/脸后自动mask重绘；Anima官方有LLLite ControlNet/inpaint路线；但这些需要额外检测器/权重/新节点与完整重绘管线。本轮先验证“前置加权结构锚点”这层成本低且可回归的改进，未假称已完成INPAINT。

### 同seed受控A/B（只改最终正负文本，其它模型/采样/尺寸相同）

脚本 `run-variants.cjs` 克隆0.3.61实际基线Comfy history，同一seed2026122304依次测试：

| 候选 | 正向新增 | 负向新增 | 肉眼结果 |
|---|---|---|---|
| v1 toe-anatomy | 十趾/每足五趾/大趾+四小趾/趾缝趾垫足弓；加权 detailed toes | 前置 weighted extra/missing/fused toes、mitten/featureless soles等 | 脚趾垫比基线更可辨，仍融合/难精确计数；袜子仍混穿 |
| v2 asym-hosiery | mismatched stocks，一条腿白蕾丝、一条腿黑渔网；只一只… | weighted matching/identical/layered/double legwear | 一白一黑分工明显改善，脚仍团块 |
| v3 toe+asym | v1+v2 | v1+v2 | 两只异袜分离，脚趾略更可辨，仍有融合 |
| v4 detailed-toes-weighted | v3 + `(detailed toes:1.3),(five toes on each foot:1.3)`, detailed feet/separated toes/slightly spread toes、袜料包每趾等 | v3 + `(extra toes:1.35)…`, `(toes fused together:1.4)`, `(smooth mitten feet:1.3)`, extra/missing digit等 | 本组最均衡：左白右黑渔网清楚分开，脚趾由光滑团块变多个趾垫/趾形；仍未达到每例精确5趾自然解剖 |
| v5 natural sentence | 在v4前加完整英文句：“both stocking-covered soles...Each foot anatomically correct and exactly five clearly separated toes...” | v4同系 | 双足底更夸张放大到前景、趾垫更显眼，但仍无法可靠数清五趾且构图被脚占满，不作为默认锚点 |

图：`results/v1…png`至`v5…png`、总览 `variants-baseline-v1-v5.jpg`，局部放大见 `evidence/v4-detailed-toes-weighted-*-detail.png`、`v5-clear-anatomical-sentence-*-detail.png`；基线/最终0.3.62对比见 `comparison-0.3.61-vs-0.3.62.jpg`。A/B 全部 success，每张约49–52s。

### 0.3.62 实现

- main新增 `applyDigitAnatomyGuidance(prompt, negative)`（最终提交前、现有脚部/袜类guard之后调用）：
  - **脚部**：检测 feet/foot/toes/soles/footwear/foot focus/脚趾脚底等。追加 `two feet, ten toes, five distinct toes on each foot, one big toe and four smaller toes on each foot, individually separated toes, natural toe gaps, clearly defined toe pads, defined heels and arches, anatomically correct feet, (detailed toes:1.3), (five toes on each foot:1.3), detailed feet, separated toes, slightly spread toes, individual toe shapes`；仅包脚袜类时再加 `hosiery tightly wrapped around each toe`，普通裸足不写袜包趾。
  - **脚部负向**：前置加权 `(extra toes:1.35),(missing toes:1.35),(fused toes:1.35),(fewer toes:1.3),(more than five toes:1.3),(webbed toes:1.25),(mitten feet:1.25),(featureless soles:1.25),(toe buds:1.2),(merged toes:1.3),(blob toes:1.2),(deformed foot arches:1.2),(twisted feet:1.2),(toes fused together:1.4),(toes without gaps:1.25),(smooth mitten feet:1.3),(amputated toes:1.25),(extra digit:1.25),(missing digit:1.25),(geminated toes:1.2),(toe webs:1.25)`。
  - **手部**：仅在证据是手/手指/手掌/手势焦点（detailed hands、手指张开、托腮、双手可见、持物等）时追加五指/每手一拇+四指/自然分离/关节比例与 `(detailed hands:1.25),(five fingers on each hand:1.25)`；前置加权extra/missing/fused fingers、extra/missing digits、polydactyly、webbed/extra thumbs、extra/deformed hands等。无手部提示不塞；`hand on cheek`、双手举起/手指张开、holding with both hands可触发。
  - **鸳鸯袜**：明确 "mismatched/asymmetrical/different legwear/stockings/hosiery" 或一边一种袜时，追加“一条腿一种袜、另一条腿不同袜、每腿仅一种袜”的关系锚点，负向前置 weighted matching/symmetrical/identical/same stockings on both legs、layered/double legwear。只有同时确有白过膝袜+黑渔网证据才使用这对组合的具体描述；其它红/灰等走通用模板，不写死白黑。
  - 幂等：重复调用不重复追加；旧脚/袜与POV/角色规则保持。
- 未改模型、LoRA、采样器/CFG/steps/seed、metadata；没有下载或安装ADetailer/controlnet/新权重。

### 验证与边界

- `scripts/qa-legwear.cjs`扩至 **12/12**：新增高难足底加权锚点/负向前置、白黑异袜专用仅在证据符合时启用、红灰异袜用通用不误写白黑、裸足不写袜包趾、普通无手足提示不加锚点、托腮/双手张开/双手持物触发手部、重复幂等。
- 全套旧QA：realism11/11、sanitize8/8、vision fidelity28/28、vision people18/18、prompts10/10、character51/51、traits6/6保持；旧appearance4/5、flow20/24既有失败不变。
- 额外手部压力A/B：同seed fine-texture，双手举胸前掌心朝前五指张开。0.3.61基线两侧大致都有五指但细长偏人工；加手部加权锚点后的候选仍能数出五指，掌/指比例偏自然但构图更近；**该基线没有明显多指/少指，因此此单例只作为“不回归、输出仍在正常范围”的证据，不夸成治好了所有手势**。证据 `results/hand-baseline-0361.png`、`hand-candidate-0362.png`。
- **最终0.3.62构建实测**：同提示/风格/16:9/seed2026122304、batch1，73.9s success，`results/fixed-0362-fine-texture-seed2026122304.png`。有效正向含 `(five toes on each foot:1.3), five distinct toes..., hosiery tightly wrapped around each toe` 与“一白蕾丝过膝袜/一黑渔网袜”的具体关系描述；负向开头是加权 matching/identical/layered legwear 与 extra/missing/fused toes/mitten等。相对基线：一白一黑渔网分工明确，两只脚底从几乎无分趾的“团块”变成可见多个趾垫/趾形，整体构图保持；**但脚趾垫仍偏融合，不能严谨确认每只恰好五趾，也未达到自然解剖级**。这是“一定程度优化”，不是根治。
- **诚实边界**：提示锚点改善趾垫可见性和异袜分工，但计数指令本身弱，不能保证任意seed都刚好五趾、尤其透视袜底/交叠手指。下一步真正结构性修复应评估本地脚/手检测器+局部inpaint或Anima LLLite，需要额外权重/耗时/许可处理，本轮未集成。
