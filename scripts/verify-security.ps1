# Run only against the local class production stack, not a public website.
$ErrorActionPreference = "Stop"
$base = "http://localhost:5000/api/properties"

Write-Host "=== 0. Confirm the local API works before the tests ==="
$baseline = curl.exe -sS --max-time 10 -o NUL -w "%{http_code}" $base
if ($LASTEXITCODE -ne 0 -or $baseline -ne "200") {
    throw "Expected HTTP 200; got $baseline. Check Docker Desktop, Redis, Supabase configuration, and any existing rate-limit window. Do not screenshot this as a pass."
}
Write-Host "Baseline: $baseline"

Write-Host "`n=== 1. Non-root container users ==="
$apiUser = docker exec real_estate_api_prod whoami
if ($LASTEXITCODE -ne 0 -or $apiUser.Trim() -ne "node") { throw "Unexpected API user: $apiUser" }
Write-Host "API: $apiUser"
$clientUser = docker exec real_estate_client_prod whoami
if ($LASTEXITCODE -ne 0 -or $clientUser.Trim() -ne "nginx") { throw "Unexpected client user: $clientUser" }
Write-Host "Client: $clientUser"

Write-Host "`n=== 2. Security headers and forbidden origin ==="
$headers = curl.exe -sS --max-time 10 -I -H "Origin: https://evil-hacker-site.com" $base
if ($LASTEXITCODE -ne 0) { throw "Header request failed." }
$headers | Write-Host
$joined = $headers -join "`n"
if ($joined -notmatch '(?m)^HTTP/1\.1 403' -or
    $joined -notmatch '(?im)^X-Content-Type-Options:\s*nosniff' -or
    $joined -notmatch '(?im)^X-Frame-Options:\s*SAMEORIGIN' -or
    $joined -match '(?im)^X-Powered-By:' -or
    $joined -match '(?im)^Access-Control-Allow-Origin:') {
    throw "Header/CORS test failed."
}

Write-Host "`n=== 3. Invalid price is rejected ==="
$invalid = curl.exe -sS --max-time 10 -i "$base`?minPrice=-500"
if ($LASTEXITCODE -ne 0) { throw "Invalid price request failed." }
$invalid | Write-Host
$joined = $invalid -join "`n"
if ($joined -notmatch '(?m)^HTTP/1\.1 400' -or
    $joined -notmatch 'Invalid minPrice parameter\.') { throw "Input test failed." }

Write-Host "`n=== 4. Public rate limit ==="
$statuses = 1..105 | ForEach-Object {
    $status = curl.exe -sS --max-time 10 -o NUL -w "%{http_code}" $base
    if ($LASTEXITCODE -ne 0) { throw "Request $_ failed." }
    $status
}
$lastFive = @($statuses | Select-Object -Last 5)
$lastFive | Write-Host
if (@($lastFive | Where-Object { $_ -ne "429" }).Count -ne 0) { throw "Expected final five requests to return 429." }

Write-Host "`nAll four local container verification checks passed."
