# Lumen Studio Flow 0.3.70 · 可选画风扩展部署

核心环境保持轻量；安装/首次部署时按需勾选额外画风包，已安装用户可随后在 06设置 →「画风扩展管理…」补装，无需重装约7.8GB核心。

## 可选分档

| 包 | 额外下载约 | 解锁 |
|---|---:|---|
| 基础画风扩展 LoRA 包（默认推荐） | 1.20GB（11个LoRA） | 精细质感、现实模拟、2.5D半写实、清透赛璐珞、柔和萌系、B站3种、2.5D LoRA、目标2.5D → 累计25/28 |
| UltraReal 专用底模 | 4.18GB | 插件现实模拟 |
| 半现实模拟包 | 6.28GB | Anima2.9B 40层底模＋三层_40 LoRA，解锁半现实模拟 |
| Galgame3D 包 | 3.55GB | MeinaMix V10 Checkpoint＋共享make25d LoRA，解锁Galgame3D |

全部新增约15.2GB；加核心约23GB，建议30–35GB空闲。纯CPU/小显存机器明确提示大底模很慢且吃内存，只默认推荐轻量LoRA包；不会改变CPU为GPU加速。

## 行为

- 新部署窗口四项复选：基础LoRA默认勾选，其它大模型默认不勾；核心先部署，然后下载所选扩展；扩展失败不回滚核心，可稍后续装。
- 设置新增扩展管理：显示每档大小、解锁说明、已完整文件数/总数；可单独或多项补装。下载日志显示包名、文件序号/大小/进度；完整文件跳过。
- 流式下载复用 runtime-download：hf-mirror先行→官方HF兜底；Release资产GitHub多线路→直连；断点续传、速度过低换源、每文件精确size+SHA-256校验。失败保留部分供续传，不把部分/坏包标成已安装。
- 安装校验成功清模型能力缓存并重读清单，对应缺依赖金色标记自动消失，返回创作页可选新画风。0.3.69的缺依赖预检与数量不覆盖继续保留。

## 来源、许可与校验

完整清单 `app/style-packs.json` 记录每文件type/name/size/SHA-256/urls/attribution；教程5.6及内置帮助同步。

- 官方公开HF上游直接下载，不重打包：Anima-2.9B（Gazingstars123/Anima-2.9B）、UltraReal（Danrisi，Apache-2.0）、MeinaMix V10 baked VAE（Meina/MeinaMix，CreativeML OpenRAIL-M）、make25d_type2_v100（JujoHotaru/lora，MIT/OpenRAIL）。
- 项目自训7个Anima LoRA及由公开许可三层LoRA衍生的三个40层半现实适配由本项目Release资产托管；三个辅助LoRA原文件按Civitai作者公开的衍生/再分发权限标注归属（Anima Detail Tweaker/lse14、Light Concepts/motimalu、3d skin v2/liaola）。详见仓库 `THIRD_PARTY_NOTICES.md`；使用者应遵守各上游许可。

## 验证

- `scripts/qa-style-packs.cjs` 6/6：manifest四档/共享去重/精确字节总和/所有hash格式/HTTPS/上游归属；IPC、preload、extraResource、双入口及默认勾选、失败不冒充成功断言。
- 实装/下载器验证记录见随任务报告；QA日志与GB级权重不纳入git。
