param([switch]$SkipBuild, [switch]$Clean, [switch]$SkipTests)
. (Join-Path $PSScriptRoot 'Common.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'Initialize-Database.ps1')
if ($LASTEXITCODE -ne 0) { throw 'Không khởi động được MySQL.' }
Import-ProjectEnvironment
$env:SERVER_ADDRESS = '0.0.0.0'
$env:DEBUG = 'false'
Use-ProjectJava
$logPath = Join-Path $ProjectRoot '.local/logs'
New-Item -ItemType Directory -Force -Path $logPath | Out-Null
$jarPath = Join-Path $ProjectRoot 'backend/target/trovui-api-0.1.0.jar'
# Tiếp nhận AI worker của đúng dự án nếu đã chạy ở terminal trước đó.
$aiPidPath = Join-Path $ProjectRoot '.local/ai.pid'
if (!(Test-Path -LiteralPath $aiPidPath)) {
    $normalizedRoot = $ProjectRoot.Replace('/','\')
    $existingWorker = Get-CimInstance Win32_Process -Filter "Name='python.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('uvicorn trovui_ai.app:app') -and $_.CommandLine.Replace('/','\').Contains($normalizedRoot) } | Select-Object -First 1
    if ($existingWorker) { [IO.File]::WriteAllText($aiPidPath, [string]$existingWorker.ProcessId) }
}
if (!$SkipBuild) {
    foreach ($entry in @(@{Name='backend';Marker='trovui-api-0.1.0.jar'},@{Name='ai';Marker='uvicorn trovui_ai.app:app'})) {
        $pidPath = Join-Path $ProjectRoot ('.local/' + $entry.Name + '.pid')
        if (!(Test-Path -LiteralPath $pidPath)) { continue }
        $ownedId = [int][IO.File]::ReadAllText($pidPath)
        $ownedProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$ownedId" -ErrorAction SilentlyContinue
        if ($ownedProcess -and $ownedProcess.CommandLine.Contains($entry.Marker) -and $ownedProcess.CommandLine.Replace('/','\').Contains($ProjectRoot.Replace('/','\'))) { Stop-OwnedProcess -ProcessId $ownedId }
        elseif ($ownedProcess) { throw "PID $ownedId không thuộc dịch vụ của dự án. Không khởi động đè." }
        Remove-Item -LiteralPath $pidPath
    }
    # Venv launcher trên Windows có thể tạo thêm một python.exe con.
    Get-CimInstance Win32_Process -Filter "Name='python.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('uvicorn trovui_ai.app:app') -and $_.CommandLine.Replace('/','\').Contains($ProjectRoot.Replace('/','\')) } | ForEach-Object { Stop-OwnedProcess -ProcessId $_.ProcessId }
}
# Windows khóa JAR đang chạy: dừng đúng dịch vụ trước khi đóng gói bản mới.
if (!$SkipBuild -or !(Test-Path -LiteralPath $jarPath)) {
    $maven = Find-Maven
    # Normal development keeps target: an IDE may hold the directory open on Windows.
    $buildGoals = @('package')
    if ($Clean) { $buildGoals = @('clean','package') }
    if ($SkipTests) { $buildGoals += '-DskipTests' }
    & $maven -B -ntp -f (Join-Path $ProjectRoot 'backend/pom.xml') "-Dmaven.repo.local=$(Join-Path $ProjectRoot '.local/m2')" @buildGoals
    if ($LASTEXITCODE -ne 0) { throw 'Build hoặc kiểm thử backend thất bại.' }
}
function Test-HttpReady([string]$Url) {
    try { $response = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 2; return $response.StatusCode -eq 200 } catch { return $false }
}
if (!(Test-HttpReady 'http://127.0.0.1:8080/api/health')) {
    $javaExe = Join-Path $env:JAVA_HOME 'bin/java.exe'
    $apiProcess = Start-Process -FilePath $javaExe -ArgumentList @('-jar', ('"' + $jarPath + '"')) -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logPath 'backend.log') -RedirectStandardError (Join-Path $logPath 'backend-error.log') -PassThru
    [IO.File]::WriteAllText((Join-Path $ProjectRoot '.local/backend.pid'), [string]$apiProcess.Id)
}
if (!(Test-HttpReady 'http://127.0.0.1:8001/health')) {
    $pythonExe = Join-Path $ProjectRoot 'ai-service/.venv/Scripts/python.exe'
    if (!(Test-Path -LiteralPath $pythonExe)) {
        Write-Output 'Cài các thư viện AI lần đầu...'
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'AI.ps1') -Task install
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $pythonExe)) { throw 'Không cài được môi trường AI. Kiểm tra Python 3.11+ và kết nối mạng.' }
    }
    $aiProcess = Start-Process -FilePath $pythonExe -ArgumentList @('-m','uvicorn','trovui_ai.app:app','--app-dir',('"' + (Join-Path $ProjectRoot 'ai-service/src') + '"'),'--host','127.0.0.1','--port','8001') -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logPath 'ai.log') -RedirectStandardError (Join-Path $logPath 'ai-error.log') -PassThru
    [IO.File]::WriteAllText((Join-Path $ProjectRoot '.local/ai.pid'), [string]$aiProcess.Id)
}
$ready = $false
for ($attempt = 0; $attempt -lt 45; $attempt++) {
    if ((Test-HttpReady 'http://127.0.0.1:8080/api/health') -and (Test-HttpReady 'http://127.0.0.1:8001/health')) { $ready = $true; break }
    Start-Sleep -Milliseconds 500
}
if (!$ready) { throw "Dịch vụ chưa sẵn sàng. Xem log tại $logPath" }
Write-Output 'Backend: http://127.0.0.1:8080/api/health'
Write-Output 'AI: http://127.0.0.1:8001/health'
Write-Output 'Frontend: chạy npm.cmd run dev rồi mở http://127.0.0.1:5173'
