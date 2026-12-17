param([string]$MySqlHome = 'C:/laragon/bin/mysql/mysql-8.4.3-winx64', [int]$Port = 3307)
. (Join-Path $PSScriptRoot 'Common.ps1')
$mysqlServer = Join-Path $MySqlHome 'bin/mysqld.exe'
$mysqlClient = Join-Path $MySqlHome 'bin/mysql.exe'
if (!(Test-Path -LiteralPath $mysqlServer)) { throw 'Không tìm thấy MySQL. Chỉ định -MySqlHome tới thư mục MySQL 8.4.' }
$statePath = Join-Path $ProjectRoot '.local'
$dataPath = [IO.Path]::GetFullPath((Join-Path $statePath 'mysql/data'))
if (!$dataPath.StartsWith($ProjectRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Thư mục dữ liệu phải nằm trong dự án.' }
New-Item -ItemType Directory -Force -Path $dataPath | Out-Null
$credentialsPath = Join-Path $statePath 'app.env'
if (!(Test-Path -LiteralPath $credentialsPath)) {
    if (Test-Path -LiteralPath (Join-Path $dataPath 'mysql')) { throw 'Có dữ liệu cũ nhưng thiếu cấu hình mật khẩu. Không tự khởi tạo đè.' }
    function New-LocalSecret { $bytes = New-Object byte[] 32; $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes); $rng.Dispose(); return -join ($bytes | ForEach-Object { $_.ToString('x2') }) }
    $rootSecret = New-LocalSecret
    $appSecret = New-LocalSecret
    $aiSecret = New-LocalSecret
    $demoSecret = 'TroVui!2026Local'
    $envContent = @(
        "DB_URL=jdbc:mysql://127.0.0.1:$Port/trovui?useUnicode=true&characterEncoding=UTF-8&serverTimezone=Asia/Ho_Chi_Minh&allowPublicKeyRetrieval=true&sslMode=DISABLED",
        'DB_USERNAME=trovui_app', "DB_PASSWORD=$appSecret", "DB_ROOT_PASSWORD=$rootSecret", "DB_PORT=$Port",
        'SEED_DEMO=true', "DEMO_PASSWORD=$demoSecret", "AI_SERVICE_TOKEN=$aiSecret", 'AI_SERVICE_URL=http://127.0.0.1:8001', 'GEMINI_API_KEY=', 'GEMINI_MODEL=gemini-3.5-flash-lite', "MYSQL_HOME=$MySqlHome"
    ) -join "`n"
    [IO.File]::WriteAllText($credentialsPath, $envContent, (New-Object Text.UTF8Encoding($false)))
}
Import-ProjectEnvironment
if ($env:DB_PORT -and [int]$env:DB_PORT -ne $Port) { throw 'Port không khớp cấu hình đã lưu. Giữ nguyên port để tránh khởi tạo nhầm.' }
if (!(Test-Path -LiteralPath (Join-Path $dataPath 'mysql'))) {
    & $mysqlServer --no-defaults --initialize-insecure "--basedir=$MySqlHome" "--datadir=$dataPath" --console
    if ($LASTEXITCODE -ne 0) { throw 'Khởi tạo MySQL thất bại. Xem log phía trên, không xóa dữ liệu.' }
}
$env:MYSQL_PWD = $env:DB_PASSWORD
$ErrorActionPreference = 'Continue'
& $mysqlClient --no-defaults --default-character-set=utf8mb4 --host=127.0.0.1 "--port=$Port" --user=trovui_app --connect-timeout=2 --execute='SELECT 1' 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) { Remove-Item Env:MYSQL_PWD; Write-Output "Database trovui đã sẵn sàng tại 127.0.0.1:$Port"; exit 0 }
Remove-Item Env:MYSQL_PWD
$ErrorActionPreference = 'Stop'
$initPath = Join-Path $statePath 'mysql/bootstrap.sql'
$bootstrapSql = "ALTER USER 'root'@'localhost' IDENTIFIED BY '$($env:DB_ROOT_PASSWORD)';`nCREATE DATABASE IF NOT EXISTS trovui CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`nCREATE USER IF NOT EXISTS 'trovui_app'@'localhost' IDENTIFIED BY '$($env:DB_PASSWORD)';`nGRANT ALL PRIVILEGES ON trovui.* TO 'trovui_app'@'localhost';`n"
[IO.File]::WriteAllText($initPath, $bootstrapSql, (New-Object Text.UTF8Encoding($false)))
$errorLog = Join-Path $statePath 'mysql/mysql-error.log'
$mysqlArgs = @('--no-defaults', "--basedir=$MySqlHome", "--datadir=$dataPath", '--bind-address=127.0.0.1', "--port=$Port", '--mysqlx=0', "--init-file=$initPath", "--log-error=$errorLog", '--character-set-server=utf8mb4', '--collation-server=utf8mb4_unicode_ci')
$serverProcess = Start-Process -FilePath $mysqlServer -ArgumentList $mysqlArgs -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru
[IO.File]::WriteAllText((Join-Path $statePath 'mysql/process.pid'), [string]$serverProcess.Id)
$ready = $false
try {
    $env:MYSQL_PWD = $env:DB_PASSWORD
    $ErrorActionPreference = 'Continue'
    for ($attempt=0; $attempt -lt 40; $attempt++) {
        & $mysqlClient --no-defaults --default-character-set=utf8mb4 --host=127.0.0.1 "--port=$Port" --user=trovui_app --connect-timeout=1 --database=trovui --execute='SELECT 1' 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        if ($serverProcess.HasExited) { break }
        Start-Sleep -Milliseconds 500
    }
} finally { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue; $ErrorActionPreference = 'Stop' }
if (!$ready) { throw "MySQL chưa sẵn sàng. Xem $errorLog" }
Remove-Item -LiteralPath $initPath
Write-Output "Đã khởi tạo database trovui, tài khoản trovui_app tại 127.0.0.1:$Port. Dữ liệu riêng ở .local/mysql/data."
Write-Output 'Flyway sẽ tạo bảng khi khởi động backend. Không thay đổi dữ liệu MySQL của Laragon.'
