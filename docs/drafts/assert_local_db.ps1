param(
  [Parameter(Mandatory = $true)]
  [string]$ConnectionString
)

try {
  $uri = [System.Uri]$ConnectionString
} catch {
  Write-Error "Connection string tidak valid."
  exit 1
}

$hostName = $uri.Host
$databaseName = $uri.AbsolutePath.TrimStart('/')

if ($hostName -notin @('localhost', '127.0.0.1')) {
  Write-Error "Host database harus localhost atau 127.0.0.1. Host: $hostName"
  exit 1
}

if ($databaseName -notmatch '(_copy|_test)$') {
  Write-Error "Nama database harus berakhiran _copy atau _test. Database: $databaseName"
  exit 1
}

Write-Output "Host: $hostName"
Write-Output "Database: $databaseName"
exit 0
