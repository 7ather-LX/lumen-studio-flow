param(
  [string]$Root = "",
  [string]$Plugins = "",
  [string]$ArchivePath = ""
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if ([string]::IsNullOrWhiteSpace($Root)) {
  $Root = if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "LumenFlow" } else { Join-Path (Get-Location) "LumenFlow" }
}
. (Join-Path $PSScriptRoot "runtime-download.ps1")

Write-Output "== Lumen runtime bootstrap =="
Write-Output "Target: $Root"
if ($env:LUMEN_GH_PROXY) { Write-Output "Custom GitHub proxy list detected: $env:LUMEN_GH_PROXY" }

# 磁盘空间检查（ComfyUI 2.5G + 模型 7G + 余量）
try {
  $drive = (Split-Path -Qualifier $Root) -replace ":", ""
  $freeGB = [math]::Round((Get-PSDrive $drive).Free / 1GB, 1)
  Write-Output "Free space on ${drive}: $freeGB GB"
  if ($freeGB -lt 12) { throw "磁盘空间不足：$Root 所在盘仅剩 $freeGB GB，部署约需 12 GB" }
} catch [System.Management.Automation.RuntimeException] {
  throw
} catch {
  Write-Output "Free space check skipped: $($_.Exception.Message)"
}

New-Item -ItemType Directory -Force $Root | Out-Null

$sevenZip = Join-Path $Root "7zr.exe"
Download-File -Urls @(
  "https://www.7-zip.org/a/7zr.exe",
  "https://ghproxy.net/https://raw.githubusercontent.com/ip7z/7zip/main/7zr.exe",
  "https://gh-proxy.org/https://raw.githubusercontent.com/ip7z/7zip/main/7zr.exe",
  "https://raw.githubusercontent.com/ip7z/7zip/main/7zr.exe"
) -Dest $sevenZip -ExpectedSize 602624 -ExpectedSha256 "256feca8e274e5da655e2a284fabafd9f554365eb164862089dacd4e8276d282"

$portable = Join-Path $Root "ComfyUI_windows_portable"
$comfy = Join-Path $portable "ComfyUI"
$python = Join-Path $portable "python_embeded\python.exe"
$installOk = (Test-Path (Join-Path $comfy "main.py")) -and (Test-Path $python)
if (-not $installOk -and (Test-Path $portable)) {
  Write-Output "Partial ComfyUI install found, cleaning: $portable"
  Remove-Item $portable -Recurse -Force -ErrorAction SilentlyContinue
}
if (-not $installOk) {
  $archive = Join-Path $Root "ComfyUI_windows_portable_nvidia.7z"
  if ($ArchivePath -and (Test-Path $ArchivePath)) {
    Write-Output "Using local archive: $ArchivePath"
    if ((Resolve-Path $ArchivePath).Path -ne (Join-Path (Resolve-Path $Root).Path "ComfyUI_windows_portable_nvidia.7z")) {
      Copy-Item $ArchivePath $archive -Force
    }
  }
  $comfyArchive = "https://github.com/Comfy-Org/ComfyUI/releases/download/v0.46.0/ComfyUI_windows_portable_nvidia.7z"
  Download-File -Urls (Get-GitHubDownloadUrls $comfyArchive) -Dest $archive -Archive -Seven $sevenZip -ExpectedSize 2085169944 -ExpectedSha256 "6a5255c7ec01fdc54bdbd8e4507073cf6acda2fbeea74ae1829a50681af5fac6"

  Write-Output "Extracting ComfyUI portable (this takes a few minutes)..."
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  & $sevenZip x $archive "-o$Root" -y 2>&1 | ForEach-Object { if ($_ -match '\d+%') { Write-Output $_ } }
  $ErrorActionPreference = $previous
  if (-not ((Test-Path (Join-Path $comfy "main.py")) -and (Test-Path $python))) {
    Remove-Item $archive -Force -ErrorAction SilentlyContinue
    throw "ComfyUI portable extraction failed"
  }
  Remove-Item $archive -Force -ErrorAction SilentlyContinue
}

$modelRoot = Join-Path $comfy "models"
Download-File -Urls @(
  "https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/diffusion_models/anima-base-v1.0.safetensors",
  "https://huggingface.co/circlestone-labs/Anima/resolve/main/split_files/diffusion_models/anima-base-v1.0.safetensors"
) -Dest (Join-Path $modelRoot "diffusion_models\anima-base-v1.0.safetensors") -ExpectedSize 4182218328 -ExpectedSha256 "bd43b7cffe1ed1153d9c41e7beb2f18cb1273eafbaa3af3edd6a173dc90a006e"
Download-File -Urls @(
  "https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/text_encoders/qwen_3_06b_base.safetensors",
  "https://huggingface.co/circlestone-labs/Anima/resolve/main/split_files/text_encoders/qwen_3_06b_base.safetensors"
) -Dest (Join-Path $modelRoot "text_encoders\qwen_3_06b_base.safetensors") -ExpectedSize 1192135096 -ExpectedSha256 "cd2a512003e2f9f3cd3c32a9c3573f820bb28c940f73c57b1ddaa983d9223eba"
Download-File -Urls @(
  "https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/vae/qwen_image_vae.safetensors",
  "https://huggingface.co/circlestone-labs/Anima/resolve/main/split_files/vae/qwen_image_vae.safetensors"
) -Dest (Join-Path $modelRoot "vae\qwen_image_vae.safetensors") -ExpectedSize 253806246 -ExpectedSha256 "a70580f0213e67967ee9c95f05bb400e8fb08307e017a924bf3441223e023d1f"

# 没有 NVIDIA 时换 CPU torch
$nvidia = $false
try {
  $nvidia = @(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object { $_.Name -match "NVIDIA" }).Count -gt 0
} catch { $nvidia = $false }
$device = if ($nvidia) { "cuda" } else { "cpu" }
if (-not $nvidia) {
  Write-Output "No NVIDIA GPU detected - installing CPU build of PyTorch (takes a few minutes)"
  $torchOk = $false
  foreach ($index in @("https://download.pytorch.org/whl/cpu", "https://pypi.tuna.tsinghua.edu.cn/simple")) {
    if ($torchOk) { break }
    try {
      Write-Output "pip install torch from $index"
      & $python -m pip install --force-reinstall --no-cache-dir --disable-pip-version-check `
        torch torchvision torchaudio --index-url $index 2>&1 | Select-Object -Last 6 | ForEach-Object { Write-Output $_ }
      & $python -c "import torch; print('torch', torch.__version__, 'cuda', torch.cuda.is_available())" 2>&1 | ForEach-Object { Write-Output $_ }
      if ($LASTEXITCODE -eq 0) { $torchOk = $true }
    } catch {
      Write-Output "CPU torch install failed from ${index}: $($_.Exception.Message)"
    }
  }
  if (-not $torchOk) { Write-Output "CPU torch install failed - ComfyUI will still start with --cpu" }
}

Write-Output "Installing onnxruntime (auto part detection)..."
try { & $python -m pip install --disable-pip-version-check --quiet onnxruntime 2>$null } catch {
  Write-Output "onnxruntime install skipped"
}

if ($Plugins -and (Test-Path $Plugins)) {
  Write-Output "Installing runtime plugins..."
  $nodes = Join-Path $comfy "custom_nodes"
  New-Item -ItemType Directory -Force $nodes | Out-Null
  Copy-Item (Join-Path $Plugins "*") $nodes -Recurse -Force
}

$meta = [ordered]@{
  comfyDir = $portable
  pythonExe = $python
  unet = "anima-base-v1.0.safetensors"
  clip = "qwen_3_06b_base.safetensors"
  vae = "qwen_image_vae.safetensors"
  device = $device
  installedAt = (Get-Date).ToString("o")
}
$meta | ConvertTo-Json | Set-Content (Join-Path $Root "runtime.json") -Encoding UTF8
Write-Output "Runtime ready: $portable"
