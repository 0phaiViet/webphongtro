$ErrorActionPreference = 'Stop'
$ProjectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
function Import-ProjectEnvironment {
    foreach ($envPath in @((Join-Path $ProjectRoot '.local/app.env'), (Join-Path $ProjectRoot '.env.local'))) {
        if (Test-Path -LiteralPath $envPath) {
            foreach ($line in [IO.File]::ReadAllLines($envPath)) {
                if ($line -match '^([A-Z][A-Z0-9_]*)=(.*)$') {
                    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim('"'), 'Process')
                }
            }
        }
    }
}
function Find-Maven {
    $command = Get-Command mvn.cmd -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $bundled = 'C:/Program Files/Apache NetBeans/java/maven/bin/mvn.cmd'
    if (Test-Path -LiteralPath $bundled) { return $bundled }
    throw 'Không tìm thấy Maven. Cài Maven 3.9+ (khuyến nghị cho Java 25) và thêm mvn.cmd vào PATH.'
}
function Use-ProjectJava {
    $projectPom = [IO.File]::ReadAllText((Join-Path $ProjectRoot 'backend/pom.xml'))
    $versionMatch = [regex]::Match($projectPom, '<java\.version>\s*(\d+)\s*</java\.version>')
    if (!$versionMatch.Success) { throw 'Cannot determine Java version from backend/pom.xml.' }
    $requiredMajor = [int]$versionMatch.Groups[1].Value
    $candidates = New-Object 'System.Collections.Generic.List[string]'
    if ($env:JAVA_HOME) { $candidates.Add($env:JAVA_HOME) }
    $compiler = Get-Command javac.exe -ErrorAction SilentlyContinue
    if ($compiler) { $candidates.Add([IO.Path]::GetDirectoryName([IO.Path]::GetDirectoryName($compiler.Source))) }
    $candidates.Add('C:/Program Files/Apache NetBeans/jdk')
    $localToolchains = Join-Path $ProjectRoot '.local/toolchains'
    if (Test-Path -LiteralPath $localToolchains) {
        Get-ChildItem -LiteralPath $localToolchains -Filter release -File -Recurse | ForEach-Object { $candidates.Add($_.DirectoryName) }
    }
    $available = foreach ($candidate in ($candidates | Select-Object -Unique)) {
        $releasePath = Join-Path $candidate 'release'
        if (!(Test-Path -LiteralPath $releasePath) -or !(Test-Path -LiteralPath (Join-Path $candidate 'bin/javac.exe'))) { continue }
        $versionLine = [IO.File]::ReadAllLines($releasePath) | Where-Object { $_ -match '^JAVA_VERSION=' } | Select-Object -First 1
        if ($versionLine -match '^JAVA_VERSION="(\d+)') { [PSCustomObject]@{ Home=$candidate; Major=[int]$Matches[1] } }
    }
    $selectedJava = $available | Where-Object { $_.Major -ge $requiredMajor } | Sort-Object Major | Select-Object -First 1
    if (!$selectedJava) { throw "Java $requiredMajor or later is required. Install a matching JDK or set JAVA_HOME." }
    $env:JAVA_HOME = $selectedJava.Home
    $env:PATH = (Join-Path $selectedJava.Home 'bin') + [IO.Path]::PathSeparator + $env:PATH
}
function Stop-OwnedProcess([int]$ProcessId) {
    try { $runningProcess = [Diagnostics.Process]::GetProcessById($ProcessId) }
    catch [ArgumentException] { return }
    $runningProcess.Kill()
    if (!$runningProcess.WaitForExit(10000)) { throw "Tiến trình $ProcessId chưa dừng." }
}
Import-ProjectEnvironment
