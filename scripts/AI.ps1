param([ValidateSet('install','run','test')][string]$Task = 'run')
. (Join-Path $PSScriptRoot 'Common.ps1')
$servicePath = Join-Path $ProjectRoot 'ai-service'
$venvPython = Join-Path $servicePath '.venv/Scripts/python.exe'
if ($Task -eq 'install') {
    if (!(Test-Path -LiteralPath $venvPython)) { python -m venv (Join-Path $servicePath '.venv') }
    $requirementsPath = Join-Path $servicePath 'requirements.lock.txt'
    if (!(Test-Path -LiteralPath $requirementsPath)) { $requirementsPath = Join-Path $servicePath 'requirements.txt' }
    & $venvPython -m pip install -r $requirementsPath
} elseif ($Task -eq 'test') { & $venvPython -m pytest -c (Join-Path $servicePath 'pyproject.toml') (Join-Path $servicePath 'tests') -q }
else { & $venvPython -m uvicorn trovui_ai.app:app --app-dir (Join-Path $servicePath 'src') --host 127.0.0.1 --port 8001 }
exit $LASTEXITCODE
