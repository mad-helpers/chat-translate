param(
    [switch]$Quiet,
    [switch]$KeepData,
    [string]$InstallRoot = (Join-Path $env:LOCALAPPDATA 'ChatTranslate'),
    [string]$DesktopDir = [Environment]::GetFolderPath('Desktop'),
    [string]$ProgramsDir = [Environment]::GetFolderPath('Programs'),
    [string]$TaskbarDir = (Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'),
    [string]$UninstallRegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ChatTranslate',
    [string]$TaskName = 'ChatTranslate'
)

$ErrorActionPreference = 'Stop'

# Resolve relative paths before changing directory. Refuse an unrelated or redirected target.
$root = Get-Item -LiteralPath $InstallRoot -Force
$InstallRoot = $root.FullName
$registered = Get-ItemProperty -LiteralPath $UninstallRegPath -ErrorAction SilentlyContinue
if (!$root.PSIsContainer -or !$root.Parent -or ($root.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
    $registered.DisplayName -ne 'ChatTranslate' -or $registered.InstallLocation -ne $InstallRoot -or
    !(Test-Path -LiteralPath (Join-Path $InstallRoot '.chattranslate') -PathType Leaf)) {
    throw 'InstallRoot does not match the registered ChatTranslate installation.'
}

# Move out of InstallRoot so Windows does not hold a directory handle while removing it.
Set-Location $env:TEMP

$launch = Join-Path $InstallRoot 'launch.py'
$bridge = Join-Path $InstallRoot 'bridge.py'
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$cdpPattern = '(?:^|\s)--remote-debugging-address=127\.0\.0\.1\s+--remote-debugging-port=0(?=\s|$)'
$appPaths = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\t3code\T3 Code (Beta).exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\Antigravity.exe')
)

function Say([string]$Message) {
    if (!$Quiet) { Write-Host $Message }
}

Say 'Removing ChatTranslate auto-start...'
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Remove-ItemProperty -LiteralPath $runKey -Name $TaskName -ErrorAction SilentlyContinue

Say 'Stopping ChatTranslate bridge...'
$bridgePattern = '^\s*(?:"[^"]+"|\S+)\s+"?' + [regex]::Escape($bridge) + '"?\s*$'
$prevEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
    Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'python.exe', 'pythonw.exe' -and $_.CommandLine -match $bridgePattern } | ForEach-Object {
        & taskkill.exe /PID $_.ProcessId /T /F 2>$null | Out-Null
    }
} finally {
    $ErrorActionPreference = $prevEap
}
Start-Sleep -Milliseconds 400

$shell = New-Object -ComObject WScript.Shell
Say 'Removing desktop shortcuts...'
foreach ($name in 'T3 Code + Translate', 'Antigravity + Translate') {
    $file = Join-Path $DesktopDir ($name + '.lnk')
    if (Test-Path -LiteralPath $file -PathType Leaf) {
        try {
            if ($shell.CreateShortcut($file).Arguments.Contains($launch)) {
                Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue
            }
        } catch {}
    }
}

Say 'Restoring patched app shortcuts...'
$candidates = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
$manifestPath = Join-Path $InstallRoot 'patched-shortcuts.json'
if (Test-Path -LiteralPath $manifestPath -PathType Leaf) {
    try {
        $recorded = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($p in @($recorded)) { if ($p) { [void]$candidates.Add([string]$p) } }
    } catch {}
}
foreach ($lnk in $candidates) {
    if ($lnk -notlike '*.lnk' -or !(Test-Path -LiteralPath $lnk -PathType Leaf)) { continue }
    try {
        $sc = $shell.CreateShortcut($lnk)
        if ($sc.TargetPath -in $appPaths -and $sc.Arguments -match $cdpPattern) {
            $sc.Arguments = ([regex]::Replace($sc.Arguments, $cdpPattern, '')).Trim()
            $sc.Save()
            Say ("Restored: " + $lnk)
        }
    } catch {}
}

Remove-Item -LiteralPath $UninstallRegPath -Recurse -Force -ErrorAction SilentlyContinue

if (Test-Path -LiteralPath $InstallRoot) {
    if ($KeepData) {
        Say 'Removing app files (preserving cache, settings, and keys)...'
        foreach ($item in 'launch.py', 'quota.py', 'token_counts.py', 'bridge.py', 'translate.py', 'chat.js', 'uninstall.ps1', 'patched-shortcuts.json', 'status.json', 'bridge.log', 'venv', '__pycache__') {
            $target = Join-Path $InstallRoot $item
            if (Test-Path -LiteralPath $target) {
                Remove-Item -LiteralPath $target -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
    } else {
        Say 'Removing ChatTranslate directory...'
        for ($i = 0; $i -lt 3; $i++) {
            try {
                Remove-Item -LiteralPath $InstallRoot -Recurse -Force -ErrorAction Stop
                break
            } catch {
                Start-Sleep -Milliseconds 350
            }
        }
        if (Test-Path -LiteralPath $InstallRoot) {
            # Brief delayed cleanup if a handle is still closing right as the process exits.
            $escapedRoot = $InstallRoot.Replace("'", "''")
            Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-WindowStyle', 'Hidden', '-Command', "Start-Sleep -Seconds 2; Remove-Item -LiteralPath '$escapedRoot' -Recurse -Force -ErrorAction SilentlyContinue") -WindowStyle Hidden
        }
    }
}

Say 'ChatTranslate uninstalled.'
