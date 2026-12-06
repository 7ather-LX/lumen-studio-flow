# 给其他 AI 的操作手册：调用 Lumen Studio Flow

> 面向对象：需要调用本软件出图的 AI / 脚本 / 自动化流程。
> 首要原则：**不能影响主人的正常使用，事后必须清理自己产生的垃圾。**

---

## 0. 一句话版本

```text
优先走后台 HTTP（ComfyUI 8188）出图，不碰界面、不改配置、不写主人的作品目录；
自己的中间文件全部放在自己的临时目录，用完删掉，并让 ComfyUI 释放显存。
```

---

## 1. 软件结构（先看懂再动手）

| 组件 | 地址 / 路径 | 说明 |
|---|---|---|
| 主程序 | `C:\Users\25576\AppData\Local\Programs\Lumen Studio Flow\Lumen Studio Flow.exe` | Electron 界面，主人日常使用 |
| ComfyUI | `http://127.0.0.1:8188` | 真正干活的推理服务 |
| 本地 LLM | `http://127.0.0.1:8091` | llama.cpp，负责写提示词 / 翻译 |
| 配置 | `%APPDATA%\Lumen Studio Flow\config.json` | **只读**，除非主人同意 |
| 作品目录 | `%APPDATA%\Lumen Studio Flow\config.json` 里的 `outputDir` | 默认 `F:\DSH WORKSPACE\lumen-flow\outputs`，**主人的东西，禁止写入** |
| ComfyUI 目录 | `F:\DSH WORKSPACE\lumen-flow\comfy` | 模型、插件、输出 |

判断服务是否活着：

```powershell
Invoke-RestMethod http://127.0.0.1:8188/system_stats
Invoke-RestMethod http://127.0.0.1:8091/health
```

两个都返回正常 → 直接复用，**不要重复启动**。

---

## 2. 绝对不能做的事

```text
✗ 不要删除或覆盖 outputs 里的任何文件（主人 167 张作品）
✗ 不要删除 references\library、hidden-works.json、config.json
✗ 不要修改主人的 config.json（outputDir / 模型 / 步数都不行）
✗ 不要在主程序正在生成时抢 ComfyUI 队列（会打断主人）
✗ 不要在 8188 / 8091 已被占用时再起一份服务
✗ 不要用主程序默认的输出目录当自己的草稿区
✗ 不要把测试图、日志、临时 json 留在工作区或桌面
```

需要改配置时：先复制一份 `config.json.bak`，改完立刻恢复，并确认恢复后字节一致。

---

## 3. 推荐路径 A：直接调 ComfyUI（不碰界面）

### 3.1 生成参数（与主程序默认一致）

```yaml
unet:      Anima-2.9B-preview-v1.safetensors
clip:      qwen_3_06b_base.safetensors
vae:       qwen_image_vae.safetensors
lora:      25d_anima_v1.safetensors  (strength 1.0，可选)
sampler:   er_sde
scheduler: simple
steps:     30        cfg: 4
size:      896x1152 / 1152x1536 / 1024x1024（64 的倍数）
```

这些名字可以直接查 ComfyUI 的 `/object_info` 校验是否存在。

### 3.2 工作流（POST /prompt 的 `prompt` 字段）

```json
{
  "1": { "class_type": "UNETLoader", "inputs": { "unet_name": "Anima-2.9B-preview-v1.safetensors", "weight_dtype": "default" } },
  "2": { "class_type": "CLIPLoader", "inputs": { "clip_name": "qwen_3_06b_base.safetensors", "type": "stable_diffusion", "device": "default" } },
  "3": { "class_type": "VAELoader", "inputs": { "vae_name": "qwen_image_vae.safetensors" } },
  "4": { "class_type": "CLIPTextEncode", "inputs": { "text": "1girl, solo, silver hair, blue eyes, white hoodie, snow, looking at viewer, masterpiece, best quality", "clip": ["2", 0] } },
  "5": { "class_type": "CLIPTextEncode", "inputs": { "text": "worst quality, low quality, blurry, bad anatomy, extra fingers", "clip": ["2", 0] } },
  "6": { "class_type": "EmptyLatentImage", "inputs": { "width": 1152, "height": 1536, "batch_size": 1 } },
  "7": { "class_type": "KSampler", "inputs": {
      "model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0],
      "seed": 123456789, "steps": 30, "cfg": 4, "sampler_name": "er_sde", "scheduler": "simple", "denoise": 1 } },
  "8": { "class_type": "VAEDecode", "inputs": { "samples": ["7", 0], "vae": ["3", 0] } },
  "9": { "class_type": "SaveImage", "inputs": { "images": ["8", 0], "filename_prefix": "AITemp_yourname" } }
}
```

`filename_prefix` 必须带自己的前缀（例如 `AITemp_botname`），方便事后清理，也避免和主人的 `LumenFlow` 混淆。

### 3.3 完整调用流程

```powershell
$body = @{ prompt = $workflow; client_id = "ai-temp-$(Get-Date -Format yyyyMMddHHmmss)" } | ConvertTo-Json -Depth 20
$queued = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8188/prompt" -ContentType "application/json" -Body $body
$pid = $queued.prompt_id

# 轮询历史，直到出现
do {
  Start-Sleep -Seconds 2
  $hist = Invoke-RestMethod "http://127.0.0.1:8188/history/$pid"
} while (-not $hist.$pid)

# 取结果（outputs -> images -> filename / subfolder / type）
$img = $hist.$pid.outputs."9".images[0]
$url = "http://127.0.0.1:8188/view?filename=$($img.filename)&subfolder=$($img.subfolder)&type=$($img.type)"
Invoke-WebRequest $url -OutFile "F:\你的临时目录\result.png"
```

### 3.4 有参考图时

1. 先上传：`POST /upload/image`（multipart，字段 `image`、`overwrite=true`）。
2. 工作流里加 `LoadImage`，把节点 4 换成参考图分支（主程序用 `referenceMode = img2img` 或 `ref-adapter`，后者需要 `AnimaRefAdapter` 节点）。
3. 上传文件名同样带 `AITemp_` 前缀。

---

## 4. 需要"写得像人写的提示词"时：调本地 LLM

```powershell
$body = @{
  model = "lumen-local"
  messages = @(
    @{ role = "system"; content = "你是提示词编译器，只输出 JSON：{character,work,style,artist,prompt,negative_prompt,notes}。" },
    @{ role = "user"; content = "画一个雪地里的银发少女" }
  )
  temperature = 0.4
  max_tokens = 800
  stream = $false
  chat_template_kwargs = @{ enable_thinking = $false }
} | ConvertTo-Json -Depth 8
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8091/v1/chat/completions" -ContentType "application/json" -Body $body
```

注意：

```text
9B 模型占 5.5 GB 内存/显存，主程序生成图片前会主动停掉它
你调完 LLM 不要自己再起一份，避免抢显存
```

---

## 5. 路径 B：需要主程序的提示词管线时（可选，风险更高）

只有在需要「角色库补全 + 规则纠错 + NSFW 标签」时才走这条路。

前提：主程序已带调试端口启动（主人手动开的）：

```text
Lumen Studio Flow.exe --remote-debugging-port=9222
```

用 CDP 操作页面（推荐 Playwright / websocket）：

```text
#prompt                自由提示词输入框
#animaMode             结构化模式开关（勾选时用下面三个字段）
#animaSubject          人数与角色
#animaTags             普通标签
#generateButton        生成按钮
#progressBar           进度条（style.width 到 100% 表示完成）
#resultThumbs .result-thumb   结果缩略图
.nav-item[data-view="gallery"]  切到作品页
```

必须遵守：

```text
1. 只在主程序空闲时操作（#generateButton 没有 disabled、进度条不存在）
2. 生成完不要点「保存到作品库」之类的按钮，不要改设置
3. 生成的图会进主人的作品目录 —— 如果不希望污染，先让主人把 outputDir 指到临时目录
4. 操作结束把输入框清空、关闭你打开的弹窗
```

如果主人正在用，**不要走这条路**，改用路径 A。

---

## 6. 读图（可选）

读图依赖三个插件（Florence-2 / WD14 / Custom-Scripts），没装时 `object_info` 里没有 `Florence2Run`。
调用方式见主程序 `flow:vision:describe`，或直接复用 `install-vision.ps1` 装好后的工作流。
读图会临时占 1.7 GB 显存，**用完必须卸载**：

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8188/free" -ContentType "application/json" `
  -Body '{"unload_models":true,"free_memory":true}'
```

---

## 7. 收尾：清理清单（必须执行）

```text
1. 删除自己的临时目录（草稿图、上传的参考图、日志、json）
2. 删除 ComfyUI output 里以 AITemp_ 开头的文件
3. 调用 /free 释放显存（unload_models=true, free_memory=true）
4. 确认没有留下自己启动的进程（python / llama-server / node）
5. 确认 config.json 与开始时一致（md5 对比）
6. 确认 outputs 目录文件数没有变化（除非主人要求写入）
```

清理脚本模板：

```powershell
$tmp = "F:\你的临时目录"
Remove-Item "$tmp\*" -Recurse -Force -ErrorAction SilentlyContinue
Get-ChildItem "F:\DSH WORKSPACE\lumen-flow\comfy\output" -Filter "AITemp_*" -Recurse |
  Remove-Item -Force -ErrorAction SilentlyContinue
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8188/free" -ContentType "application/json" `
  -Body '{"unload_models":true,"free_memory":true}'
```

---

## 8. 交付结果给主人

```text
✓ 只把最终图放到主人指定的位置（或发给他选）
✓ 报告用了哪条路径、耗时、模型、种子、尺寸
✓ 说明清理了哪些文件
✗ 不要把中间产物留在工作区让主人自己收拾
```

---

## 9. 常见失败与处理

| 现象 | 原因 | 处理 |
|---|---|---|
| 连接 8188 失败 | ComfyUI 没起 | 请主人启动，或运行 `bootstrap_runtime.ps1` |
| `prompt_no_outputs` | 工作流没有输出节点 | 加 `SaveImage` / `PreviewImage` |
| 生成极慢（>10 秒/步） | 显存被 LLM/识图占用 | 先 `/free`，再重试 |
| `tensor ... not within file bounds` | 模型文件损坏 | 让主人重新下载，不要自行替换 |
| 401/403 访问外网 | 环境无外网 | 本地功能不依赖外网，跳过 |

---

## 10. 最小可用示例（PowerShell 全流程）

见同目录 `ai-generate-example.ps1`：生成一张图 → 复制到临时目录 → 清理 → 释放显存 → 校验作品目录未变。

---

## 11. 开工前先确认主人在不在用

调用前查一次队列，非空就等，别插队：

```powershell
$q = Invoke-RestMethod "http://127.0.0.1:8188/queue"
if ($q.queue_running.Count -gt 0 -or $q.queue_pending.Count -gt 0) {
  Write-Host "主人正在生成，稍后再试（running=$($q.queue_running.Count)）"
  return
}
```

也可以看主程序进程是否在前台、窗口标题是否为「Lumen Studio Flow」，但**队列是最可靠的信号**。

## 12. 脚本编码（Windows PowerShell 5.1 的坑）

示例脚本必须存成 **UTF-8 with BOM**。没有 BOM 时，`powershell.exe` 会按 GBK 解析中文注释，
导致 here-string 被截断、报 `Unexpected token ':'` 这类莫名其妙的解析错误。

```powershell
$text = Get-Content $path -Raw -Encoding UTF8
[System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($true)))
```

如果环境里有 PowerShell 7（`pwsh`），可以直接跑，不受这个限制。

## 13. 已验证

`docs/ai-generate-example.ps1` 在 2026-12-06 实测通过：

```text
ComfyUI 8188 正常
提交 → 生成 768x768 / 10 步 → 543 KB PNG
自动删除 AITemp_* 临时文件
/free 释放显存后占用回落到 400 MB 级
作品目录 167 张未变
```

生成结果（银发蓝瞳、白卫衣、雪景特写）符合提示词，模型与采样器配置可用。
