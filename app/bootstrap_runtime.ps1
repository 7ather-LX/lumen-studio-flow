param(
  [string]$Root = "F:\LumenFlow",
  [string]$Plugins = "",
  [string]$ArchivePath = ""
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Write-Output "== Lumen runtime bootstrap =="
Write-Output "Target: $Root"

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

function Format-Size($bytes) { return "{0:N0} MB" -f ($bytes / 1MB) }

function Get-RemoteSize($Url) {
  try {
    $lines = & curl.exe -sIL --max-time 30 $Url 2>$null
    $lengths = @($lines | Select-String -Pattern '^content-length:\s*(\d+)' | ForEach-Object { [int64]$_.Matches[0].Groups[1].Value })
    if ($lengths.Count) { return $lengths[-1] }
  } catch {}
  return 0
}

function Test-Archive($Path, $Seven) {
  if (-not (Test-Path $Seven)) { return $true }
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  try {
    & $Seven l $Path *> $null
    return ($LASTEXITCODE -eq 0)
  } finally {
    $ErrorActionPreference = $previous
  }
}

function Download($Urls, $Dest, [switch]$Archive, $Seven) {
  if (Test-Path $Dest) {
    $size = (Get-Item $Dest).Length
    if ($size -gt 1024) {
      if ($Archive) {
        if (Test-Archive $Dest $Seven) { Write-Output "Already exists: $Dest ($(Format-Size $size))"; return }
        Write-Output "Existing file is not a valid archive, removing: $Dest"
        Remove-Item $Dest -Force -ErrorAction SilentlyContinue
      } else {
        $expected = Get-RemoteSize $Urls[0]
        if (-not $expected -or $size -ge ($expected - 1024)) {
          Write-Output "Already exists: $Dest ($(Format-Size $size))"
          return
        }
        Write-Output "Partial file found ($(Format-Size $size) / $(Format-Size $expected)), resuming..."
      }
    }
  }
  New-Item -ItemType Directory -Force (Split-Path $Dest) | Out-Null
  $total = Get-RemoteSize $Urls[0]
  if ($total -gt 0) { Write-Output ("Total size: {0}" -f (Format-Size $total)) }

  $transient = @(7, 18, 28, 35, 52, 53, 55, 56, 92)
  foreach ($url in $Urls) {
    Write-Output "Source: $url"
    $noProgress = 0
    $lastSize = if (Test-Path $Dest) { (Get-Item $Dest).Length } else { 0 }
    for ($attempt = 1; $attempt -le 30; $attempt++) {
      $args = @("-L", "-sS", "--fail", "--retry", "5", "--retry-delay", "5",
        "--connect-timeout", "60", "--max-time", "0", "-o", $Dest)
      if ((Test-Path $Dest) -and ((Get-Item $Dest).Length -gt 0)) { $args += @("-C", "-") }
      $args += $url
      $quoted = $args | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }
      $psi = New-Object System.Diagnostics.ProcessStartInfo
      $psi.FileName = "curl.exe"
      $psi.Arguments = ($quoted -join ' ')
      $psi.UseShellExecute = $false
      $psi.CreateNoWindow = $true
      $proc = [System.Diagnostics.Process]::Start($psi)
      $tick = 0
      while (-not $proc.HasExited) {
        Start-Sleep -Seconds 5
        $tick += 1
        if (Test-Path $Dest) {
          $now = (Get-Item $Dest).Length
          $rate = [math]::Round(($now - $lastSize) / 5 / 1KB, 0)
          $pct = if ($total -gt 0) { [math]::Round($now * 100 / $total, 1) } else { 0 }
          Write-Output ("  {0} / {1}  ({2}%)  {3} KB/s" -f (Format-Size $now), (Format-Size $total), $pct, $rate)
          if ($tick % 3 -eq 0) {
            if ($now -le $lastSize) { $noProgress += 1 } else { $noProgress = 0 }
            $lastSize = $now
          }
        }
      }
      $proc.WaitForExit()
      $code = $proc.ExitCode
      if ($code -eq 0 -and (Test-Path $Dest) -and ((Get-Item $Dest).Length -gt 1024)) {
        if ($Archive -and -not (Test-Archive $Dest $Seven)) {
          Write-Output "Downloaded file is not a valid archive, retrying..."
          Remove-Item $Dest -Force -ErrorAction SilentlyContinue
          break
        }
        Write-Output "Done: $(Format-Size (Get-Item $Dest).Length)"
        return
      }
      Write-Output "curl exit $code (attempt $attempt)"
      if ($code -eq 22 -or $code -eq 23 -or $code -eq 33 -or $code -eq 36) {
        # 服务器端错误或续传不兼容：删掉重来
        if (Test-Path $Dest) { Remove-Item $Dest -Force -ErrorAction SilentlyContinue }
      }
      if ($noProgress -ge 2) {
        Write-Output "No progress on this source, switching mirror..."
        break
      }
      Start-Sleep -Seconds 5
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
  Download @(
    "https://ghproxy.net/https://github.com/comfyanonymous/ComfyUI/releases/download/v0.46.0/ComfyUI_windows_portable_nvidia.7z",
    "https://gh-proxy.com/https://github.com/comfyanonymous/ComfyUI/releases/download/v0.46.0/ComfyUI_windows_portable_nvidia.7z",
    "https://github.com/comfyanonymous/ComfyUI/releases/download/v0.46.0/ComfyUI_windows_portable_nvidia.7z"
  ) $archive -Archive -Seven $sevenZip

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
