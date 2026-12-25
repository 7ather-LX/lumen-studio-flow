# Lumen Studio Flow runtime downloader (Windows PowerShell 5.1 compatible).
# Mirrors are only transports: every completed file is checked by exact size and SHA-256.

function Format-Size($bytes) { return "{0:N0} MB" -f ($bytes / 1MB) }

function Get-RemoteSize {
  param([Parameter(Mandatory = $true)][string]$Url)
  try {
    $lines = & curl.exe -sIL --connect-timeout 15 --max-time 25 $Url 2>$null
    if ($LASTEXITCODE -ne 0) { return 0 }
    $lengths = @()
    foreach ($line in @($lines)) {
      if ([string]$line -match '^content-length:\s*(\d+)\s*$') { $lengths += [int64]$Matches[1] }
    }
    if ($lengths.Count -gt 0) { return [int64]$lengths[-1] }
  } catch {}
  return [int64]0
}

function Get-GitHubDownloadUrls {
  param([Parameter(Mandatory = $true)][string]$Url)
  if ($Url -notmatch '^https://(github\.com|raw\.githubusercontent\.com)/') { return @($Url) }
  $prefixes = New-Object System.Collections.Generic.List[string]
  if ($env:LUMEN_GH_PROXY) {
    foreach ($part in ([string]$env:LUMEN_GH_PROXY -split '[;,\r\n]+')) {
      $p = $part.Trim()
      if ($p) { $prefixes.Add($p) }
    }
  }
  # Public accelerators are fallback transports; official direct URL is always kept last.
  # Users can prepend private/self-hosted mirrors with LUMEN_GH_PROXY=prefix1;prefix2.
  foreach ($p in @(
    "https://ghproxy.net/",
    "https://gh-proxy.org/",
    "https://gh-proxy.com/",
    "https://gh.gh-proxy.cn/github/"
  )) { if (-not $prefixes.Contains($p)) { $prefixes.Add($p) } }
  $out = New-Object System.Collections.Generic.List[string]
  foreach ($rawPrefix in $prefixes) {
    $prefix = $rawPrefix.Trim()
    if (-not $prefix) { continue }
    if (-not $prefix.EndsWith("/")) { $prefix += "/" }
    $candidate = $prefix + $Url
    if (-not $out.Contains($candidate)) { $out.Add($candidate) }
  }
  if (-not $out.Contains($Url)) { $out.Add($Url) }
  return @($out)
}

function Test-FileIntegrity {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [int64]$ExpectedSize = 0,
    [string]$ExpectedSha256 = ""
  )
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
  $item = Get-Item -LiteralPath $Path
  if ($ExpectedSize -gt 0 -and $item.Length -ne $ExpectedSize) { return $false }
  if ($ExpectedSha256) {
    try {
      $actual = (Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()
      return ($actual -eq $ExpectedSha256.ToLowerInvariant())
    } catch { return $false }
  }
  return ($item.Length -gt 0)
}

function Test-ArchiveFile {
  param([string]$Path, [string]$Seven)
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
  if (-not $Seven -or -not (Test-Path -LiteralPath $Seven -PathType Leaf)) { return $true }
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  try {
    & $Seven l $Path *> $null
    return ($LASTEXITCODE -eq 0)
  } finally { $ErrorActionPreference = $previous }
}

function Download-File {
  param(
    [Parameter(Mandatory = $true)][AllowEmptyCollection()][string[]]$Urls,
    [Parameter(Mandatory = $true)][string]$Dest,
    [int64]$ExpectedSize = 0,
    [string]$ExpectedSha256 = "",
    [switch]$Archive,
    [string]$Seven = "",
    [int]$MaxAttemptsPerSource = 8
  )
  New-Item -ItemType Directory -Force (Split-Path -Parent $Dest) | Out-Null
  if (Test-Path -LiteralPath $Dest) {
    $item = Get-Item -LiteralPath $Dest
    if (Test-FileIntegrity -Path $Dest -ExpectedSize $ExpectedSize -ExpectedSha256 $ExpectedSha256) {
      Write-Output "Already exists and verified: $Dest ($(Format-Size $item.Length))"
      return
    }
    if ($ExpectedSize -gt 0 -and $item.Length -gt $ExpectedSize) {
      Write-Output "Existing file is larger than expected, removing: $Dest"
      Remove-Item -LiteralPath $Dest -Force -ErrorAction SilentlyContinue
    } elseif ($ExpectedSize -gt 0 -and $item.Length -eq $ExpectedSize -and $ExpectedSha256) {
      Write-Output "Existing file size matches but SHA-256 is wrong, removing: $Dest"
      Remove-Item -LiteralPath $Dest -Force -ErrorAction SilentlyContinue
    } elseif ($Archive -and -not $ExpectedSize -and -not (Test-ArchiveFile -Path $Dest -Seven $Seven)) {
      Write-Output "Existing file is not a valid archive, removing: $Dest"
      Remove-Item -LiteralPath $Dest -Force -ErrorAction SilentlyContinue
    } elseif ($item.Length -gt 1024) {
      Write-Output "Partial file found ($(Format-Size $item.Length)), resuming when the source supports it..."
    }
  }

  $sources = @($Urls | Where-Object { $_ -and ([string]$_).Trim() } | Select-Object -Unique)
  if ($sources.Count -eq 0) { throw "No download source provided for $Dest" }
  foreach ($url in $sources) {
    Write-Output "Source: $url"
    $lastSize = if (Test-Path -LiteralPath $Dest) { (Get-Item -LiteralPath $Dest).Length } else { [int64]0 }
    $noProgress = 0
    for ($attempt = 1; $attempt -le $MaxAttemptsPerSource; $attempt++) {
      $before = if (Test-Path -LiteralPath $Dest) { (Get-Item -LiteralPath $Dest).Length } else { [int64]0 }
      $curlArgs = @("-L", "-sS", "--fail", "--retry", "4", "--retry-delay", "3",
        "--connect-timeout", "20", "--speed-time", "90", "--speed-limit", "1024",
        "--max-time", "0", "-o", $Dest)
      if ($before -gt 0) { $curlArgs += @("-C", "-") }
      $curlArgs += $url
      $quoted = $curlArgs | ForEach-Object { if ([string]$_ -match '\s') { '"' + ([string]$_ -replace '"', '\"') + '"' } else { [string]$_ } }
      $psi = New-Object System.Diagnostics.ProcessStartInfo
      $psi.FileName = "curl.exe"
      $psi.Arguments = ($quoted -join ' ')
      $psi.UseShellExecute = $false
      $psi.CreateNoWindow = $true
      try { $proc = [System.Diagnostics.Process]::Start($psi) } catch {
        Write-Output "Cannot start curl.exe: $($_.Exception.Message)"
        break
      }
      $tick = 0
      while (-not $proc.HasExited) {
        Start-Sleep -Seconds 5
        $tick += 1
        if (Test-Path -LiteralPath $Dest) {
          $now = (Get-Item -LiteralPath $Dest).Length
          $rate = [math]::Round(($now - $lastSize) / 5 / 1KB, 0)
          $pct = if ($ExpectedSize -gt 0) { [math]::Round($now * 100 / $ExpectedSize, 1) } else { 0 }
          Write-Output ("  {0} / {1}  ({2}%)  {3} KB/s" -f (Format-Size $now), (Format-Size $ExpectedSize), $pct, $rate)
          if ($tick % 3 -eq 0) {
            if ($now -le $lastSize) { $noProgress += 1 } else { $noProgress = 0 }
            $lastSize = $now
          }
        }
      }
      $proc.WaitForExit()
      $code = $proc.ExitCode
      if ($code -eq 0 -and (Test-FileIntegrity -Path $Dest -ExpectedSize $ExpectedSize -ExpectedSha256 $ExpectedSha256)) {
        if ($Archive -and -not (Test-ArchiveFile -Path $Dest -Seven $Seven)) {
          Write-Output "Archive validation failed, trying next source..."
          Remove-Item -LiteralPath $Dest -Force -ErrorAction SilentlyContinue
        } else {
          Write-Output "Done and verified: $(Format-Size (Get-Item -LiteralPath $Dest).Length)"
          return
        }
        break
      }
      if ($code -eq 0) {
        Write-Output "Downloaded file failed size/SHA-256 validation, trying next source..."
        Remove-Item -LiteralPath $Dest -Force -ErrorAction SilentlyContinue
        break
      }
      Write-Output "curl exit $code (attempt $attempt)"
      if ($code -eq 22 -or $code -eq 23 -or $code -eq 33 -or $code -eq 36) {
        if (Test-Path -LiteralPath $Dest) { Remove-Item -LiteralPath $Dest -Force -ErrorAction SilentlyContinue }
        break
      }
      if ($noProgress -ge 2) {
        Write-Output "No progress on this source, switching to next mirror..."
        break
      }
      if ($attempt -lt $MaxAttemptsPerSource) { Start-Sleep -Seconds 3 }
    }
  }
  throw "Download failed after all mirrors; partial files were kept for resume: $Dest"
}
