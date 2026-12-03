<#
读图插件安装脚本（Florence-2 图像描述 + WD14 动漫标签）
用法：powershell -ExecutionPolicy Bypass -File install-vision.ps1
可选：-ComfyDir "F:\...\lumen-flow\comfy"  -Python "F:\...\.venv\Scripts\python.exe"
#>
param(
  [string]$ComfyDir = "",
  [string]$Python = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $ComfyDir) {
  foreach ($candidate in @(
    (Join-Path $Root "comfy"),
    (Join-Path $Root "..\comfy"),
    (Join-Path $env:APPDATA "Lumen Studio Flow\comfy")
  )) {
    if (Test-Path (Join-Path $candidate "main.py")) { $ComfyDir = (Resolve-Path $candidate).Path; break }
  }
}
if (-not $ComfyDir -or -not (Test-Path (Join-Path $ComfyDir "main.py"))) {
  Write-Host "找不到 ComfyUI 目录，请用 -ComfyDir 指定" -ForegroundColor Red
  exit 1
}

if (-not $Python) {
  foreach ($candidate in @(
    (Join-Path $Root "..\.venv\Scripts\python.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"),
    "python"
  )) {
    if ($candidate -eq "python" -or (Test-Path $candidate)) { $Python = $candidate; break }
  }
}
if (-not (Test-Path $Python) -and $Python -ne "python") {
  Write-Host "找不到 Python，请用 -Python 指定" -ForegroundColor Red
  exit 1
}

$env:HF_ENDPOINT = if ($env:HF_ENDPOINT) { $env:HF_ENDPOINT } else { "https://hf-mirror.com" }
$env:HF_HOME = if ($env:HF_HOME) { $env:HF_HOME } else { Join-Path $env:APPDATA "Lumen Studio Flow\hf" }
Write-Host "ComfyUI: $ComfyDir"
Write-Host "Python : $Python"
Write-Host "HF     : $env:HF_ENDPOINT  ($env:HF_HOME)"

$cn = Join-Path $ComfyDir "custom_nodes"
New-Item -ItemType Directory -Force $cn | Out-Null

$repos = @(
  @{ Name = "ComfyUI-Florence2"; Url = "https://github.com/kijai/ComfyUI-Florence2.git" },
  @{ Name = "ComfyUI-WD14-Tagger"; Url = "https://github.com/pythongosssss/ComfyUI-WD14-Tagger.git" },
  @{ Name = "ComfyUI-Custom-Scripts"; Url = "https://github.com/pythongosssss/ComfyUI-Custom-Scripts.git" }
)

foreach ($repo in $repos) {
  $dest = Join-Path $cn $repo.Name
  if (Test-Path $dest) { Write-Host "已存在：$($repo.Name)" -ForegroundColor DarkGray; continue }
  Write-Host "克隆 $($repo.Name) ..."
  git clone --depth 1 $repo.Url $dest
  if ($LASTEXITCODE -ne 0) { Write-Host "克隆失败：$($repo.Name)" -ForegroundColor Yellow }
}

Write-Host "安装 Python 依赖（timm / matplotlib）..."
& $Python -m pip install --quiet --disable-pip-version-check timm matplotlib -i https://pypi.tuna.tsinghua.edu.cn/simple
if ($LASTEXITCODE -ne 0) { Write-Host "pip 安装失败，可手动执行：$Python -m pip install timm matplotlib" -ForegroundColor Yellow }

Write-Host "预下载识图模型（约 2.8GB，只需一次）..."
$dl = @"
import os
os.environ.setdefault('HF_ENDPOINT', r'$env:HF_ENDPOINT')
from huggingface_hub import snapshot_download
for repo in ['microsoft/Florence-2-large-ft', 'SmilingWolf/wd-eva02-large-tagger-v3']:
    print('downloading', repo)
    snapshot_download(repo_id=repo, local_dir=os.path.join(r'$ComfyDir', 'models', 'LLM', repo.split('/')[-1]))
print('done')
"@
$dl | & $Python -

Write-Host ""
Write-Host "完成。重启 Lumen Studio Flow 后，AI 写词窗口里的 📷 就能用了。" -ForegroundColor Green
Write-Host "如果 ComfyUI 正在运行，请先在软件里断开引擎再重开。"
