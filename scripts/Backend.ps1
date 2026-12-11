param([ValidateSet('run','test','package')][string]$Task = 'run')
. (Join-Path $PSScriptRoot 'Common.ps1')
$env:DEBUG = 'false'
Use-ProjectJava
$maven = Find-Maven
$pom = Join-Path $ProjectRoot 'backend/pom.xml'
$repo = Join-Path $ProjectRoot '.local/m2'
if ($Task -eq 'run') { & $maven -B -ntp -f $pom "-Dmaven.repo.local=$repo" spring-boot:run }
elseif ($Task -eq 'test') { & $maven -B -ntp -f $pom "-Dmaven.repo.local=$repo" test }
else { & $maven -B -ntp -f $pom "-Dmaven.repo.local=$repo" package }
exit $LASTEXITCODE
