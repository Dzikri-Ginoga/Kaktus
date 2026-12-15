param(
  [string]$TargetDatabase = "kaktus_coffee_db_copy"
)

$envPath = Join-Path $PSScriptRoot "..\..\apps\web\.env"
if (-not (Test-Path $envPath)) {
  Write-Error "File apps/web/.env tidak ditemukan."
  exit 1
}

$envContent = Get-Content $envPath
$dbUrlLine = $envContent | Where-Object { $_ -match "^DATABASE_URL=" }
if (-not $dbUrlLine) {
  Write-Error "DATABASE_URL tidak ditemukan di apps/web/.env."
  exit 1
}

if ($dbUrlLine -match 'DATABASE_URL="([^"]+)"') {
  $rawUrl = $Matches[1]
} else {
  $rawUrl = $dbUrlLine.Split("=", 2)[1].Trim().Trim('"').Trim("'")
}

try {
  $uri = [System.Uri]$rawUrl
} catch {
  Write-Error "DATABASE_URL di .env tidak valid."
  exit 1
}

$scheme = $uri.Scheme
$userInfo = $uri.UserInfo
$hostName = $uri.Host
$port = $uri.Port
$query = $uri.Query

$localUrl = "${scheme}://${userInfo}@${hostName}:${port}/${TargetDatabase}${query}"

$assertScript = Join-Path $PSScriptRoot 'assert_local_db.ps1'
& $assertScript -ConnectionString $localUrl
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

$env:DATABASE_URL = $localUrl
$env:DIRECT_URL = $localUrl

& $assertScript -ConnectionString $env:DATABASE_URL
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

& $assertScript -ConnectionString $env:DIRECT_URL
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

Write-Output "DATABASE_URL and DIRECT_URL set to target: $TargetDatabase (credentials derived from .env, password masked)"

