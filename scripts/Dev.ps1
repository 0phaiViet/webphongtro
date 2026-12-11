$ErrorActionPreference = 'Stop'
$ProjectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'Start-Dev.ps1') -SkipTests
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output 'Mở Trọ Vui tại http://127.0.0.1:5173'
Push-Location $ProjectRoot
try {
    & npm.cmd --prefix $ProjectRoot --workspace @trovui/frontend run dev
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
