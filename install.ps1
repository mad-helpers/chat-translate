param(
    [string]$InstallRoot = (Join-Path $env:LOCALAPPDATA 'ChatTranslate'),
    [string]$DesktopDir = [Environment]::GetFolderPath('Desktop'),
    [string]$ProgramsDir = [Environment]::GetFolderPath('Programs'),
    [string]$TaskbarDir = (Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'),
    [string]$UninstallRegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ChatTranslate',
    [string]$TaskName = 'ChatTranslate',
    [string]$SourceDir = '',
    [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
$appVersion = '1.2.0'
$repoArchiveUrl = 'https://github.com/mad-helpers/chat-translate/archive/refs/heads/main.zip'
$runtimeFiles = @('launch.py', 'bridge.py', 'translate.py', 'token_counts.py', 'chat.js', 'uninstall.ps1')
$requiredFiles = $runtimeFiles + @('requirements.txt')
$cdpFlag = '--remote-debugging-address=127.0.0.1 --remote-debugging-port=0'

function Test-SourceDir([string]$Path) {
    if (!$Path -or !(Test-Path -LiteralPath $Path -PathType Container)) { return $false }
    foreach ($f in $requiredFiles) {
        if (!(Test-Path -LiteralPath (Join-Path $Path $f) -PathType Leaf)) { return $false }
    }
    return $true
}

function Invoke-NativeCapture([string]$FilePath, [string[]]$Arguments) {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $out = & $FilePath @Arguments 2>$null
        return @{ Code = $LASTEXITCODE; Out = $out }
    } finally {
        $ErrorActionPreference = $prev
    }
}

function Find-BasePython([string]$ExcludeRoot) {
    $candidates = New-Object System.Collections.Generic.List[string]
    foreach ($cmd in @(Get-Command python.exe -All -ErrorAction SilentlyContinue)) {
        if ($cmd.Source) { $candidates.Add($cmd.Source) }
    }
    $pyLauncher = Get-Command py.exe -ErrorAction SilentlyContinue
    if ($pyLauncher) {
        $r = Invoke-NativeCapture $pyLauncher.Source @('-3', '-c', 'import sys; print(sys.executable)')
        if ($r.Code -eq 0 -and $r.Out) { $candidates.Add((@($r.Out)[0]).Trim()) }
    }
    foreach ($pattern in @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python3*\python.exe'),
        (Join-Path $env:LOCALAPPDATA 'Python\pythoncore-3.*\python.exe'),
        (Join-Path $env:ProgramFiles 'Python3*\python.exe')
    )) {
        foreach ($item in @(Get-Item -Path $pattern -ErrorAction SilentlyContinue | Sort-Object FullName -Descending)) {
            $candidates.Add($item.FullName)
        }
    }
    $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $venvPrefix = (Join-Path $ExcludeRoot 'venv') + '\'
    foreach ($exe in $candidates) {
        if (!$exe -or !$seen.Add($exe)) { continue }
        if ($exe -like '*\WindowsApps\*') { continue }
        if ($exe.StartsWith($venvPrefix, [StringComparison]::OrdinalIgnoreCase)) { continue }
        if (!(Test-Path -LiteralPath $exe -PathType Leaf)) { continue }
        $r = Invoke-NativeCapture $exe @('-c', "import sys, venv; print(sys.base_prefix if sys.version_info >= (3, 10) else '')")
        if ($r.Code -ne 0 -or !$r.Out) { continue }
        $prefix = (@($r.Out)[0]).Trim()
        if (!$prefix) { continue }
        $basePy = Join-Path $prefix 'python.exe'
        $basePyw = Join-Path $prefix 'pythonw.exe'
        if ((Test-Path -LiteralPath $basePy -PathType Leaf) -and (Test-Path -LiteralPath $basePyw -PathType Leaf)) {
            return $basePy
        }
    }
    return $null
}

$tempDir = $null
try {
    $InstallRoot = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($InstallRoot)
    if (Test-Path -LiteralPath $InstallRoot) {
        $root = Get-Item -LiteralPath $InstallRoot -Force
        $InstallRoot = $root.FullName
        $registered = Get-ItemProperty -LiteralPath $UninstallRegPath -ErrorAction SilentlyContinue
        $upgrade = $registered.DisplayName -eq 'ChatTranslate' -and $registered.InstallLocation -eq $InstallRoot
        if (!$root.PSIsContainer -or !$root.Parent -or ($root.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
            (!$upgrade -and !(Test-Path -LiteralPath (Join-Path $InstallRoot '.chattranslate') -PathType Leaf) -and
             (Get-ChildItem -LiteralPath $InstallRoot -Force | Select-Object -First 1))) {
            throw 'Choose an empty directory or an existing ChatTranslate installation.'
        }
    }
    # Ensure TLS 1.2 for older Windows PowerShell 5.1 defaults.
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    Write-Host '[1/5] Checking Python 3.10+...'
    $basePython = Find-BasePython $InstallRoot
    if (!$basePython) {
        $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
        if (!$winget) {
            throw 'Python 3.10+ was not found and winget is unavailable. Install Python 3.10+ from https://www.python.org/downloads/windows/ and re-run.'
        }
        Write-Host '      Python 3.10+ not found. Installing Python 3.12 via winget (per-user)...'
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            & $winget.Source install --id Python.Python.3.12 -e --scope user --silent --accept-package-agreements --accept-source-agreements
            $wingetExit = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevEap
        }
        if ($wingetExit -ne 0) {
            throw 'Automatic Python installation failed. Install Python 3.10+ from https://www.python.org/downloads/windows/ and re-run.'
        }
        $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
        $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
        $env:Path = "$userPath;$machinePath"
        $basePython = Find-BasePython $InstallRoot
        if (!$basePython) {
            throw 'Python installed, but python.exe/pythonw.exe could not be located. Open a new PowerShell window and re-run.'
        }
    }

    if (!$SourceDir -and $PSScriptRoot -and (Test-SourceDir $PSScriptRoot)) {
        $SourceDir = $PSScriptRoot
    }
    if (!(Test-SourceDir $SourceDir)) {
        Write-Host '[2/5] Downloading ChatTranslate...'
        $tempDir = Join-Path $env:TEMP ('ChatTranslate-install-' + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Force -Path $tempDir | Out-Null
        $zipPath = Join-Path $tempDir 'chat-translate.zip'
        $extractDir = Join-Path $tempDir 'src'
        Invoke-WebRequest -UseBasicParsing -Uri $repoArchiveUrl -OutFile $zipPath
        Expand-Archive -LiteralPath $zipPath -DestinationPath $extractDir -Force
        $foundDir = Get-ChildItem -LiteralPath $extractDir -Directory | Where-Object { Test-SourceDir $_.FullName } | Select-Object -First 1
        if (!$foundDir) { throw 'Downloaded archive is missing required ChatTranslate files.' }
        $SourceDir = $foundDir.FullName
    } else {
        Write-Host '[2/5] Using local ChatTranslate source...'
    }

    $InstallRoot = (New-Item -ItemType Directory -Force -Path $InstallRoot).FullName
    [IO.File]::WriteAllText((Join-Path $InstallRoot '.chattranslate'), 'ChatTranslate')
    $launch = Join-Path $InstallRoot 'launch.py'
    $bridge = Join-Path $InstallRoot 'bridge.py'
    $uninstallPath = Join-Path $InstallRoot 'uninstall.ps1'

    $shell = New-Object -ComObject WScript.Shell
    $links = @(
        @('T3 Code + Translate', 't3', 't3code\T3 Code (Beta).exe'),
        @('Antigravity + Translate', 'agy', 'Antigravity\Antigravity.exe')
    )
    foreach ($entry in $links) {
        $file = Join-Path $DesktopDir ($entry[0] + '.lnk')
        if ((Test-Path -LiteralPath $file) -and !$shell.CreateShortcut($file).Arguments.Contains($launch)) {
            throw "Shortcut exists $file"
        }
    }

    Write-Host '[3/5] Preparing isolated Python environment...'
    $venvDir = Join-Path $InstallRoot 'venv'
    $venvPy = Join-Path $venvDir 'Scripts\python.exe'
    $venvPyw = Join-Path $venvDir 'Scripts\pythonw.exe'
    $venvReady = $false
    if ((Test-Path -LiteralPath $venvPy -PathType Leaf) -and (Test-Path -LiteralPath $venvPyw -PathType Leaf)) {
        $r = Invoke-NativeCapture $venvPy @('-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)')
        if ($r.Code -eq 0) { $venvReady = $true }
    }
    if (!$venvReady) {
        if (Test-Path -LiteralPath $venvDir) { Remove-Item -LiteralPath $venvDir -Recurse -Force }
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            & $basePython -m venv $venvDir
            $venvExit = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevEap
        }
        if ($venvExit -ne 0 -or !(Test-Path -LiteralPath $venvPyw -PathType Leaf)) {
            throw 'Failed to create isolated Python virtual environment.'
        }
    }

    $depCheck = "import psutil, requests, win32crypt, markdown_it, tiktoken, inspect, sys; from websockets.asyncio.client import connect; sys.exit(sys.version_info < (3, 10) or 'proxy' not in inspect.signature(connect).parameters)"
    $depResult = Invoke-NativeCapture $venvPy @('-c', $depCheck)
    if ($depResult.Code -ne 0) {
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            & $venvPy -m pip install --disable-pip-version-check --prefer-binary --quiet -r (Join-Path $SourceDir 'requirements.txt')
            $pipExit = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevEap
        }
        if ($pipExit -ne 0) { throw 'Failed to install ChatTranslate Python dependencies.' }
        $depVerify = Invoke-NativeCapture $venvPy @('-c', $depCheck)
        if ($depVerify.Code -ne 0) { throw 'Dependency verification failed inside ChatTranslate virtual environment.' }
    }

    $tokenizer = Invoke-NativeCapture $venvPy @((Join-Path $SourceDir 'token_counts.py'), '--prepare')
    if ($tokenizer.Code -ne 0) { Write-Warning 'Token comparison unavailable. Run setup again when online.' }

    # Stop any running bridge for this install root only after the new dependencies are ready.
    $bridgePattern = '^\s*(?:"[^"]+"|\S+)\s+"?' + [regex]::Escape($bridge) + '"?\s*$'
    Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'python.exe', 'pythonw.exe' -and $_.CommandLine -match $bridgePattern } | ForEach-Object {
        [void](Invoke-NativeCapture 'taskkill.exe' @('/PID', "$($_.ProcessId)", '/T', '/F'))
    }
    Start-Sleep -Milliseconds 400

    Write-Host '[4/5] Installing files, shortcuts, auto-start, and Apps entry...'
    foreach ($name in $runtimeFiles) {
        $source = Join-Path $SourceDir $name
        Copy-Item -Force -LiteralPath $source -Destination $InstallRoot
        if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath (Join-Path $InstallRoot $name)).Hash) {
            throw "Copy failed $name"
        }
    }

    if (!(Test-Path -LiteralPath $DesktopDir)) { New-Item -ItemType Directory -Force -Path $DesktopDir | Out-Null }
    foreach ($entry in $links) {
        $file = Join-Path $DesktopDir ($entry[0] + '.lnk')
        $link = $shell.CreateShortcut($file)
        $link.TargetPath = $venvPyw
        $link.Arguments = '"' + $launch + '" ' + $entry[1]
        $link.WorkingDirectory = $InstallRoot
        $link.IconLocation = (Join-Path $env:LOCALAPPDATA ('Programs\' + $entry[2])) + ',0'
        $link.Save()
        $saved = $shell.CreateShortcut($file)
        if ($saved.TargetPath -ne $venvPyw -or $saved.Arguments -ne $link.Arguments) {
            throw "Shortcut verification failed $file"
        }
        Write-Output $file
    }

    # Register ChatTranslate bridge as a parallel AtLogOn scheduled task so heavy HKCU\Run apps cannot delay startup.
    $runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
    $taskOk = $false
    try {
        $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
        $action = New-ScheduledTaskAction -Execute $venvPyw -Argument "`"$bridge`"" -WorkingDirectory $InstallRoot
        $trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
        $trigger.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)).Repetition
        $trigger.Repetition.StopAtDurationEnd = $false
        $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
        Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description 'ChatTranslate companion bridge for T3 Code and Antigravity' -Force | Out-Null
        Remove-ItemProperty -LiteralPath $runKey -Name $TaskName -ErrorAction SilentlyContinue
        $taskOk = $true
    } catch {
        Write-Warning ("Scheduled task registration failed, falling back to HKCU Run: " + $_.Exception.Message)
    }
    if (!$taskOk) {
        if (!(Test-Path -LiteralPath $runKey)) { New-Item -Path $runKey -Force | Out-Null }
        Set-ItemProperty -Path $runKey -Name $TaskName -Value "`"$venvPyw`" `"$bridge`""
    }

    # Add local-only CDP flags to standard T3 Code / Antigravity shortcuts so normal launches auto-attach after reboot.
    $manifestPath = Join-Path $InstallRoot 'patched-shortcuts.json'
    $patchedSet = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    if (Test-Path -LiteralPath $manifestPath -PathType Leaf) {
        try {
            $prev = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
            foreach ($p in @($prev)) { if ($p) { [void]$patchedSet.Add([string]$p) } }
        } catch {}
    }
    $appPaths = foreach ($linkEntry in $links) { Join-Path $env:LOCALAPPDATA ('Programs\' + $linkEntry[2]) }
    foreach ($entry in @(@($DesktopDir, $false), @($ProgramsDir, $true), @($TaskbarDir, $false))) {
        $dir = $entry[0]; $rec = $entry[1]
        if (!$dir -or !(Test-Path -LiteralPath $dir)) { continue }
        $items = if ($rec) { Get-ChildItem -LiteralPath $dir -Recurse -Filter '*.lnk' -ErrorAction SilentlyContinue } else { Get-ChildItem -LiteralPath $dir -Filter '*.lnk' -ErrorAction SilentlyContinue }
        $items | ForEach-Object {
            try {
                $sc = $shell.CreateShortcut($_.FullName)
                if ($sc.TargetPath -in $appPaths) {
                    if ($sc.Arguments -notmatch '--remote-debugging-(port|address)') {
                        $sc.Arguments = ($sc.Arguments.Trim() + ' ' + $cdpFlag).Trim()
                        $sc.Save()
                        [void]$patchedSet.Add($_.FullName)
                        Write-Output ("Patched: " + $_.FullName)
                    }
                }
            } catch {
                Write-Warning ("Skipped shortcut: " + $_.FullName)
            }
        }
    }
    $patchedArray = @($patchedSet)
    [System.IO.File]::WriteAllText($manifestPath, (ConvertTo-Json -InputObject $patchedArray), [System.Text.UTF8Encoding]::new($false))

    # Register in Windows Settings -> Apps (per-user HKCU) for 1-click uninstall.
    if (!(Test-Path -LiteralPath $UninstallRegPath)) { New-Item -Path $UninstallRegPath -Force | Out-Null }
    $iconExe = $appPaths | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    if (!$iconExe) { $iconExe = $venvPyw }
    $totalBytes = (Get-ChildItem -LiteralPath $InstallRoot -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $sizeKb = [int][Math]::Max(1024, [Math]::Ceiling(($totalBytes + 0) / 1024))
    Set-ItemProperty -LiteralPath $UninstallRegPath -Name 'DisplayName' -Value 'ChatTranslate'
    Set-ItemProperty -LiteralPath $UninstallRegPath -Name 'DisplayVersion' -Value $appVersion
    Set-ItemProperty -LiteralPath $UninstallRegPath -Name 'Publisher' -Value 'ChatTranslate Contributors'
    Set-ItemProperty -LiteralPath $UninstallRegPath -Name 'URLInfoAbout' -Value 'https://github.com/mad-helpers/chat-translate'
    Set-ItemProperty -LiteralPath $UninstallRegPath -Name 'InstallLocation' -Value $InstallRoot
    Set-ItemProperty -LiteralPath $UninstallRegPath -Name 'DisplayIcon' -Value ($iconExe + ',0')
    $uninstallArgs = '-File "{0}" -InstallRoot "{1}" -DesktopDir "{2}" -UninstallRegPath "{3}" -TaskName "{4}"' -f $uninstallPath, $InstallRoot, $DesktopDir, $UninstallRegPath, $TaskName
    Set-ItemProperty -LiteralPath $UninstallRegPath -Name 'UninstallString' -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass $uninstallArgs"
    Set-ItemProperty -LiteralPath $UninstallRegPath -Name 'QuietUninstallString' -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden $uninstallArgs -Quiet"
    New-ItemProperty -LiteralPath $UninstallRegPath -Name 'NoModify' -Value 1 -PropertyType DWord -Force | Out-Null
    New-ItemProperty -LiteralPath $UninstallRegPath -Name 'NoRepair' -Value 1 -PropertyType DWord -Force | Out-Null
    New-ItemProperty -LiteralPath $UninstallRegPath -Name 'EstimatedSize' -Value $sizeKb -PropertyType DWord -Force | Out-Null

    if ($NoStart) {
        Write-Host '[5/5] Skipping bridge start (-NoStart).'
    } else {
        Write-Host '[5/5] Starting ChatTranslate bridge...'
        $started = $false
        if ($taskOk) {
            try {
                Start-ScheduledTask -TaskName $TaskName -ErrorAction Stop
                for ($i = 0; $i -lt 15; $i++) {
                    Start-Sleep -Milliseconds 250
                    if (Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'python.exe', 'pythonw.exe' -and $_.CommandLine -match $bridgePattern }) {
                        $started = $true
                        break
                    }
                }
            } catch {
                Write-Warning ("Start-ScheduledTask failed, using direct launch: " + $_.Exception.Message)
            }
        }
        if (!$started) {
            $result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = "`"$venvPyw`" `"$bridge`""; CurrentDirectory = $InstallRoot }
            if ($result.ReturnValue -ne 0) { throw "Bridge start failed with code $($result.ReturnValue)" }
        }
    }

    Write-Host ''
    Write-Host "ChatTranslate $appVersion installed."
    Write-Host 'Next: open "T3 Code + Translate" or "Antigravity + Translate" from your Desktop (quit any already-open instance first).'
    Write-Host 'Uninstall anytime from Windows Settings -> Apps -> ChatTranslate.'
} finally {
    if ($tempDir -and (Test-Path -LiteralPath $tempDir)) {
        Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
