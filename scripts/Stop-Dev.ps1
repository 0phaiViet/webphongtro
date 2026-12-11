. (Join-Path $PSScriptRoot 'Common.ps1')
# Chỉ dừng đúng PID được Start-Dev tạo, sau khi kiểm tra lệnh của tiến trình.
foreach ($entry in @(@{Name='backend';Marker='trovui-api-0.1.0.jar'},@{Name='ai';Marker='uvicorn trovui_ai.app:app'})) {
    $pidPath = Join-Path $ProjectRoot ('.local/' + $entry.Name + '.pid')
    if (!(Test-Path -LiteralPath $pidPath)) { continue }
    $ownedId = [int][IO.File]::ReadAllText($pidPath)
    $ownedProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$ownedId" -ErrorAction SilentlyContinue
    if ($ownedProcess -and $ownedProcess.CommandLine.Contains($entry.Marker) -and $ownedProcess.CommandLine.Replace('/','\').Contains($ProjectRoot.Replace('/','\'))) { Stop-OwnedProcess -ProcessId $ownedId }
    elseif ($ownedProcess) { throw "PID $ownedId không khớp dịch vụ của dự án. Không dừng tiến trình." }
    Remove-Item -LiteralPath $pidPath
}
Get-CimInstance Win32_Process -Filter "Name='python.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('uvicorn trovui_ai.app:app') -and $_.CommandLine.Replace('/','\').Contains($ProjectRoot.Replace('/','\')) } | ForEach-Object { Stop-OwnedProcess -ProcessId $_.ProcessId }
# Gửi shutdown có xác thực tới đúng MySQL riêng của dự án, không dừng Laragon.
if ($env:MYSQL_HOME -and $env:DB_ROOT_PASSWORD) {
    $admin = Join-Path $env:MYSQL_HOME 'bin/mysqladmin.exe'
    $env:MYSQL_PWD = $env:DB_ROOT_PASSWORD
    try { & $admin --no-defaults --host=127.0.0.1 "--port=$($env:DB_PORT)" --user=root shutdown; if ($LASTEXITCODE -ne 0) { throw 'MySQL không nhận lệnh dừng.' } }
    finally { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue }
}
Write-Output 'Đã dừng các dịch vụ được quản lý bởi dự án.'
