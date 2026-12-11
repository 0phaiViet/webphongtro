. (Join-Path $PSScriptRoot 'Common.ps1')
foreach ($url in @('http://127.0.0.1:8080/api/health','http://127.0.0.1:8001/health')) {
    $result = Invoke-RestMethod -Uri $url -TimeoutSec 5
    Write-Output "$url => $($result.status)"
}
$client = Join-Path $env:MYSQL_HOME 'bin/mysql.exe'
$env:MYSQL_PWD = $env:DB_PASSWORD
try {
    & $client --no-defaults --default-character-set=utf8mb4 --host=127.0.0.1 "--port=$($env:DB_PORT)" --user=trovui_app --database=trovui --execute="SELECT VERSION() AS mysql_version; SELECT 'users' AS entity,COUNT(*) AS records FROM users UNION ALL SELECT 'rooms',COUNT(*) FROM rooms UNION ALL SELECT 'rentals',COUNT(*) FROM rentals UNION ALL SELECT 'invoices',COUNT(*) FROM invoices; SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema=DATABASE();"
    if ($LASTEXITCODE -ne 0) { throw 'Không kiểm tra được database.' }
} finally { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue }
