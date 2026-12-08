param(
  [string]$Root = "F:\LumenFlow",
  [string]$Plugins = ""
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

Write-Output "== Lumen runtime bootstrap =="
Write-Output "Target: $Root"

New-Item -ItemType Directory -Force $Root | Out-Null

function Download($Urls, $Dest) {
  if (Test-Path $Dest) {
    $size = (Get-Item $Dest).Length
    if ($size -gt 0) { Write-Output "Already exists: $Dest ($([math]::Round($size/1MB,1)) MB)"; return }
  }
  New-Item -ItemType Directory -Force (Split-Path $Dest) | Out-Null
  foreach ($url in $Urls) {
    try {
      Write-Output "Downloading $url"
      Invoke-WebRequest -Uri $url -OutFile $Dest -UseBasicParsing
      if ((Test-Path $Dest) -and (Get-Item $Dest).Length -gt 0) {
        Write-Output "Done: $([math]::Round((Get-Item $Dest).Length/1MB,1)) MB"
        return
      }
    } catch {
      Write-Output "Failed: $($_.Exception.Message)"
      Remove-Item $Dest -Force -ErrorAction SilentlyContinue
    }
  }
  throw "Download failed: $Dest"
}

$sevenZip = Join-Path $Root "7zr.exe"
Download @(
  "https://www.7-zip.org/a/7zr.exe",
  "https://ghproxy.net/https://raw.githubusercontent.com/ip7z/7zip/main/7zr.exe"
) $sevenZip

$portable = Join-Path $Root "ComfyUI_windows_portable"
$comfy = Join-Path $portable "ComfyUI"
$python = Join-Path $portable "python_embeded\python.exe"
if (-not (Test-Path (Join-Path $comfy "main.py"))) {
  $archive = Join-Path $Root "ComfyUI_windows_portable_nvidia.7z"
  Download @(
    "https://github.com/comfyanonymous/ComfyUI/releases/download/v0.46.0/ComfyUI_windows_portable_nvidia.7z",
    "https://ghproxy.net/https://github.com/comfyanonymous/ComfyUI/releases/download/v0.46.0/ComfyUI_windows_portable_nvidia.7z",
    "https://gh-proxy.com/https://github.com/comfyanonymous/ComfyUI/releases/download/v0.46.0/ComfyUI_windows_portable_nvidia.7z"
  ) $archive
  Write-Output "Extracting ComfyUI portable (this takes a few minutes)..."
  & $sevenZip x $archive "-o$Root" -y | Out-Null
  if (-not (Test-Path (Join-Path $comfy "main.py"))) {
    throw "ComfyUI portable extraction failed"
  }
  Remove-Item $archive -Force -ErrorAction SilentlyContinue
}

$modelRoot = Join-Path $comfy "models"
Download @("https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/diffusion_models/anima-base-v1.0.safetensors") (Join-Path $modelRoot "diffusion_models\anima-base-v1.0.safetensors")
Download @("https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/text_encoders/qwen_3_06b_base.safetensors") (Join-Path $modelRoot "text_encoders\qwen_3_06b_base.safetensors")
Download @("https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/vae/qwen_image_vae.safetensors") (Join-Path $modelRoot "vae\qwen_image_vae.safetensors")

# 显卡检测：没有 NVIDIA 时换成 CPU 版 torch
$nvidia = $false
try {
  $nvidia = @(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object { $_.Name -match "NVIDIA" }).Count -gt 0
} catch { $nvidia = $false }
$device = if ($nvidia) { "cuda" } else { "cpu" }
if (-not $nvidia) {
  Write-Output "No NVIDIA GPU detected - installing CPU build of PyTorch (slow but works)"
  try {
    & $python -m pip install --force-reinstall --no-cache-dir --disable-pip-version-check `
      torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cpu 2>&1 | Select-Object -Last 5 | ForEach-Object { Write-Output $_ }
  } catch {
    Write-Output "CPU torch install failed: $($_.Exception.Message)"
  }
}

Write-Output "Installing onnxruntime (auto part detection)..."
try {
  & $python -m pip install --disable-pip-version-check --quiet onnxruntime 2>$null
} catch {
  Write-Output "onnxruntime install skipped (auto part detection will fall back to presets)"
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
