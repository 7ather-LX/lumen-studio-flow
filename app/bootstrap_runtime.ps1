param(
  [string]$Root = "F:\LumenFlow",
  [string]$Plugins = ""
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

Write-Output "== Lumen runtime bootstrap =="
try {
  $drive = (Split-Path -Qualifier $Root) -replace ":",""
  $freeGB = [math]::Round((Get-PSDrive $drive).Free / 1GB, 1)
  Write-Output "Free space on $($drive): $freeGB GB"
  if ($freeGB -lt 12) { throw "磁盘空间不足：$Root 所在盘仅剩 $freeGB GB，部署约需 12 GB（ComfyUI 2.5G + 模型 7G + 余量）" }
} catch [System.Management.Automation.RuntimeException] {
  throw
} catch {
  Write-Output "Free space check skipped: $($_.Exception.Message)"
}
Write-Output "Target: $Root"

New-Item -ItemType Directory -Force $Root | Out-Null

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Format-Size($bytes) { return "{0:N1} MB" -f ($bytes / 1MB) }

function Download($Urls, $Dest) {
  if (Test-Path $Dest) {
    $size = (Get-Item $Dest).Length
    if ($size -gt 1000) { Write-Output "Already exists: $Dest ($(Format-Size $size))"; return }
  }
  New-Item -ItemType Directory -Force (Split-Path $Dest) | Out-Null
  $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
  foreach ($url in $Urls) {
    try {
      if (Test-Path $Dest) { Remove-Item $Dest -Force -ErrorAction SilentlyContinue }
      Write-Output "Downloading $url (可能需要几分钟，请耐心等待)"
      if ($curl) {
        & curl.exe -L -sS --fail --retry 3 --retry-delay 5 --connect-timeout 30 -o $Dest $url 2>&1 |
          ForEach-Object { if ($_ -and $_.ToString().Trim()) { Write-Output $_.ToString().Trim() } }
      } else {
        Invoke-WebRequest -Uri $url -OutFile $Dest -UseBasicParsing
      }
      if ((Test-Path $Dest) -and (Get-Item $Dest).Length -gt 1000) {
        Write-Output "Done: $(Format-Size (Get-Item $Dest).Length)"
        return
      }
      Write-Output "Empty file, trying next mirror..."
    } catch {
      Write-Output "Failed: $($_.Exception.Message)"
      Remove-Item $Dest -Force -ErrorAction SilentlyContinue
    }
  }
  throw "Download failed after all mirrors: $Dest"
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
Download @(
  "https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/diffusion_models/anima-base-v1.0.safetensors",
  "https://huggingface.co/circlestone-labs/Anima/resolve/main/split_files/diffusion_models/anima-base-v1.0.safetensors"
) (Join-Path $modelRoot "diffusion_models\anima-base-v1.0.safetensors")
Download @(
  "https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/text_encoders/qwen_3_06b_base.safetensors",
  "https://huggingface.co/circlestone-labs/Anima/resolve/main/split_files/text_encoders/qwen_3_06b_base.safetensors"
) (Join-Path $modelRoot "text_encoders\qwen_3_06b_base.safetensors")
Download @(
  "https://hf-mirror.com/circlestone-labs/Anima/resolve/main/split_files/vae/qwen_image_vae.safetensors",
  "https://huggingface.co/circlestone-labs/Anima/resolve/main/split_files/vae/qwen_image_vae.safetensors"
) (Join-Path $modelRoot "vae\qwen_image_vae.safetensors")

# 显卡检测：没有 NVIDIA 时换成 CPU 版 torch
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
  if (-not $torchOk) {
    Write-Output "CPU torch install failed - ComfyUI will still start with --cpu and bundled torch"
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
