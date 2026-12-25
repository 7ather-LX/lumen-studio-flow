# Lumen Studio Flow 0.3.70 optional style-pack installer (Windows PowerShell 5.1).
# Streaming downloads reuse runtime-download.ps1: mirror fallback, resume, exact size + SHA-256.
param(
  [Parameter(Mandatory = $true)][string]$ManifestPath,
  [Parameter(Mandatory = $true)][string]$ModelRoot,
  [Parameter(Mandatory = $true)][string]$Packs
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "runtime-download.ps1")

try {
  $manifest = Get-Content -LiteralPath $ManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $wanted = @($Packs -split '[,\s]+' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
  if ($wanted.Count -eq 0) { throw "No style packs selected." }
  $selected = @($manifest.packs | Where-Object { $wanted -contains [string]$_.id })
  if ($selected.Count -eq 0) { throw "Unknown style pack id: $Packs" }
  $seen = @{}
  $total = 0
  $done = 0
  foreach ($pack in $selected) {
    Write-Output "==> [$($pack.id)] $($pack.name) · $($pack.sizeHint)"
    foreach ($file in $pack.files) { $total += 1 }
  }
  foreach ($pack in $selected) {
    foreach ($file in $pack.files) {
      $key = [string]$file.type + "/" + [string]$file.name
      if ($seen.ContainsKey($key)) { continue }
      $seen[$key] = $true
      $done += 1
      $dest = Join-Path $ModelRoot ((Join-Path ([string]$file.type) ([string]$file.name)))
      Write-Output "[$done/$total] $($file.name) · $([math]::Round([double]$file.size / 1MB, 1)) MB"
      $urls = @($file.urls | ForEach-Object { [string]$_ })
      Download-File -Urls $urls -Dest $dest -ExpectedSize ([int64]$file.size) -ExpectedSha256 ([string]$file.sha256)
    }
  }
  Write-Output "STYLE_PACKS_OK $($selected.Count) packs / $($seen.Count) files"
  exit 0
} catch {
  Write-Output "STYLE_PACKS_FAILED: $($_.Exception.Message)"
  exit 1
}
