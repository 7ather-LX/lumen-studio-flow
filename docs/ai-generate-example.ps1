# Lumen Studio Flow - AI 调用示例（最小可用）
# 用法：powershell -ExecutionPolicy Bypass -File ai-generate-example.ps1 -Prompt "1girl, ..." -OutDir "F:\temp\ai-run"
# 说明：只走 ComfyUI HTTP，不碰主程序界面、不改配置、不写主人作品目录；结束后自动清理。

param(
  [string]$Prompt = "1girl, solo, silver hair, blue eyes, white hoodie, snow, looking at viewer, masterpiece, best quality",
  [string]$Negative = "worst quality, low quality, blurry, bad anatomy, extra fingers",
  [int]$Width = 896,
  [int]$Height = 1152,
  [int]$Steps = 12,
  [double]$Cfg = 4.0,
  [int64]$Seed = 123456789,
  [string]$OutDir = "$env:TEMP\lumen-ai-run",
  [string]$ComfyUrl = "http://127.0.0.1:8188",
  [switch]$KeepTemp
)

$ErrorActionPreference = "Stop"
$tag = "AITemp_" + (Get-Random -Maximum 999999)

# 0. 预检
$stats = Invoke-RestMethod "$ComfyUrl/system_stats" -TimeoutSec 5
Write-Host "[0] ComfyUI 在线，设备: $($stats.devices[0].name)"

$outputsDir = "F:\DSH WORKSPACE\lumen-flow\outputs"
$before = @(Get-ChildItem $outputsDir -Filter *.png -ErrorAction SilentlyContinue).Count
New-Item -ItemType Directory -Force $OutDir | Out-Null

# 1. 工作流（JSON 模板，避免 PowerShell 嵌套哈希的坑）
$template = @'
{
  "1": { "class_type": "UNETLoader", "inputs": { "unet_name": "Anima-2.9B-preview-v1.safetensors", "weight_dtype": "default" } },
  "2": { "class_type": "CLIPLoader", "inputs": { "clip_name": "qwen_3_06b_base.safetensors", "type": "stable_diffusion", "device": "default" } },
  "3": { "class_type": "VAELoader", "inputs": { "vae_name": "qwen_image_vae.safetensors" } },
  "4": { "class_type": "CLIPTextEncode", "inputs": { "text": "__PROMPT__", "clip": ["2", 0] } },
  "5": { "class_type": "CLIPTextEncode", "inputs": { "text": "__NEGATIVE__", "clip": ["2", 0] } },
  "6": { "class_type": "EmptyLatentImage", "inputs": { "width": __WIDTH__, "height": __HEIGHT__, "batch_size": 1 } },
  "7": { "class_type": "KSampler", "inputs": {
      "model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0],
      "seed": __SEED__, "steps": __STEPS__, "cfg": __CFG__, "sampler_name": "er_sde", "scheduler": "simple", "denoise": 1 } },
  "8": { "class_type": "VAEDecode", "inputs": { "samples": ["7", 0], "vae": ["3", 0] } },
  "9": { "class_type": "SaveImage", "inputs": { "images": ["8", 0], "filename_prefix": "__TAG__" } }
}
'@

$promptJson = $Prompt.Replace('\', '\\').Replace('"', '\"')
$negativeJson = $Negative.Replace('\', '\\').Replace('"', '\"')
$json = $template.Replace("__PROMPT__", $promptJson)
$json = $json.Replace("__NEGATIVE__", $negativeJson)
$json = $json.Replace("__WIDTH__", "$Width")
$json = $json.Replace("__HEIGHT__", "$Height")
$json = $json.Replace("__SEED__", "$Seed")
$json = $json.Replace("__STEPS__", "$Steps")
$json = $json.Replace("__CFG__", "$Cfg")
$json = $json.Replace("__TAG__", $tag)
$workflow = $json | ConvertFrom-Json

# 2. 提交
$body = @{ prompt = $workflow; client_id = "ai-temp-" + (Get-Date -Format yyyyMMddHHmmss) } | ConvertTo-Json -Depth 20
$queued = Invoke-RestMethod -Method Post -Uri "$ComfyUrl/prompt" -ContentType "application/json" -Body $body
$promptId = $queued.prompt_id
Write-Host "[1] 已提交: $promptId"

# 3. 轮询
$hist = $null
for ($i = 0; $i -lt 300; $i++) {
  Start-Sleep -Seconds 2
  $hist = Invoke-RestMethod "$ComfyUrl/history/$promptId"
  if ($hist.$promptId) { break }
}
if (-not $hist.$promptId) { throw "生成超时" }
if ($hist.$promptId.status.status_str -eq "error") { throw "ComfyUI 报错: $($hist.$promptId.status.messages)" }

# 4. 下载
$img = $hist.$promptId.outputs."9".images[0]
$query = "filename=$([uri]::EscapeDataString($img.filename))&subfolder=$([uri]::EscapeDataString($img.subfolder))&type=$($img.type)"
$dest = Join-Path $OutDir "result.png"
Invoke-WebRequest "$ComfyUrl/view?$query" -OutFile $dest
Write-Host "[2] 已保存: $dest ($([math]::Round((Get-Item $dest).Length/1KB)) KB)"

# 5. 清理
if (-not $KeepTemp) {
  Get-ChildItem "F:\DSH WORKSPACE\lumen-flow\comfy\output" -Filter "$tag*" -Recurse -ErrorAction SilentlyContinue |
    Remove-Item -Force -ErrorAction SilentlyContinue
  Write-Host "[3] 已删除 ComfyUI 临时文件 ($tag*)"
}
Invoke-RestMethod -Method Post -Uri "$ComfyUrl/free" -ContentType "application/json" `
  -Body '{"unload_models":true,"free_memory":true}' | Out-Null
Write-Host "[4] 已释放显存"

# 6. 校验没污染主人的作品目录
$after = @(Get-ChildItem $outputsDir -Filter *.png -ErrorAction SilentlyContinue).Count
if ($after -ne $before) { throw "警告：作品目录数量变化 $before -> $after，请检查！" }
Write-Host "[5] 作品目录未变（$after 张）"

if (-not $KeepTemp) { Write-Host "[6] 结果在 $OutDir，交付后请手动删除该目录" }
