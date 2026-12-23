$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'ChatTranslate'
$desktop = [Environment]::GetFolderPath('Desktop')
$programs = [Environment]::GetFolderPath('Programs')
$taskbar = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
$console = (Get-Command python.exe).Source
$python = Join-Path (Split-Path $console) 'pythonw.exe'
if (!(Test-Path -LiteralPath $python)) { throw 'pythonw.exe missing' }
& $console -c "import psutil, requests, win32crypt, inspect, sys; from websockets.asyncio.client import connect; sys.exit(sys.version_info < (3, 10) or 'proxy' not in inspect.signature(connect).parameters)"
if ($LASTEXITCODE -ne 0) { throw 'Install dependencies with python -m pip install -r requirements.txt first.' }
New-Item -ItemType Directory -Force -Path $root | Out-Null
$launch = Join-Path $root 'launch.py'
$bridge = Join-Path $root 'bridge.py'
$shell = New-Object -ComObject WScript.Shell
$links = @(
    @('T3 Code + Translate','t3','t3code\T3 Code (Beta).exe'),
    @('Antigravity + Translate','agy','Antigravity\Antigravity.exe')
)
foreach ($entry in $links) {
    $file = Join-Path $desktop ($entry[0]+'.lnk')
    if ((Test-Path -LiteralPath $file) -and !$shell.CreateShortcut($file).Arguments.Contains($launch)) { throw "Shortcut exists $file" }
}
foreach ($name in 'launch.py','quota.py','bridge.py','translate.py','chat.js') {
    $source = Join-Path $PSScriptRoot $name
    Copy-Item -Force -LiteralPath $source -Destination $root
    if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath (Join-Path $root $name)).Hash) { throw "Copy failed $name" }
}
foreach ($entry in $links) {
    $file = Join-Path $desktop ($entry[0]+'.lnk')
    $link = $shell.CreateShortcut($file)
    $link.TargetPath = $python
    $link.Arguments = '"' + $launch + '" ' + $entry[1]
    $link.WorkingDirectory = $root
    $link.IconLocation = (Join-Path $env:LOCALAPPDATA ('Programs\'+$entry[2])) + ',0'
    $link.Save()
    $saved = $shell.CreateShortcut($file)
    if ($saved.TargetPath -ne $python -or $saved.Arguments -ne $link.Arguments) { throw "Shortcut verification failed $file" }
    Write-Output $file
}
# Register ChatTranslate bridge as a parallel AtLogOn scheduled task so heavy HKCU\Run apps cannot delay startup.
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$taskOk = $false
try {
    $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $action = New-ScheduledTaskAction -Execute $python -Argument "`"$bridge`"" -WorkingDirectory $root
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
    $trigger.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)).Repetition
    $trigger.Repetition.StopAtDurationEnd = $false
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName 'ChatTranslate' -Action $action -Trigger $trigger -Settings $settings -Description 'ChatTranslate companion bridge for T3 Code and Antigravity' -Force | Out-Null
    Remove-ItemProperty -LiteralPath $runKey -Name 'ChatTranslate' -ErrorAction SilentlyContinue
    $taskOk = $true
} catch {
    Write-Warning ("Scheduled task registration failed, falling back to HKCU Run: " + $_.Exception.Message)
}
if (!$taskOk) {
    if (!(Test-Path -LiteralPath $runKey)) { New-Item -Path $runKey -Force | Out-Null }
    Set-ItemProperty -Path $runKey -Name 'ChatTranslate' -Value "`"$python`" `"$bridge`""
}
# Add local-only CDP flags to standard T3 Code / Antigravity shortcuts so normal launches auto-attach after reboot.
$cdpFlag = '--remote-debugging-address=127.0.0.1 --remote-debugging-port=0'
$appPaths = foreach ($linkEntry in $links) { Join-Path $env:LOCALAPPDATA ('Programs\' + $linkEntry[2]) }
foreach ($entry in @(@($desktop, $false), @($programs, $true), @($taskbar, $false))) {
    $dir = $entry[0]; $rec = $entry[1]
    if (!(Test-Path -LiteralPath $dir)) { continue }
    $items = if ($rec) { Get-ChildItem -LiteralPath $dir -Recurse -Filter '*.lnk' -ErrorAction SilentlyContinue } else { Get-ChildItem -LiteralPath $dir -Filter '*.lnk' -ErrorAction SilentlyContinue }
    $items | ForEach-Object {
        try {
            $sc = $shell.CreateShortcut($_.FullName)
            if ($sc.TargetPath -in $appPaths -and $sc.Arguments -notmatch '--remote-debugging-(port|address)') {
                $sc.Arguments = ($sc.Arguments.Trim() + ' ' + $cdpFlag).Trim()
                $sc.Save()
                Write-Output ("Patched: " + $_.FullName)
            }
        } catch {
            Write-Warning ("Skipped shortcut: " + $_.FullName)
        }
    }
}
$bridgePattern = '^\s*(?:"[^"]+"|\S+)\s+"?' + [regex]::Escape($bridge) + '"?\s*$'
Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'python.exe','pythonw.exe' -and $_.CommandLine -match $bridgePattern } | ForEach-Object {
    & taskkill /PID $_.ProcessId /T /F 2>$null | Out-Null
}
Start-Sleep -Milliseconds 400
$started = $false
if ($taskOk) {
    try {
        Start-ScheduledTask -TaskName 'ChatTranslate' -ErrorAction Stop
        for ($i = 0; $i -lt 15; $i++) {
            Start-Sleep -Milliseconds 250
            if (Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'python.exe','pythonw.exe' -and $_.CommandLine -match $bridgePattern }) {
                $started = $true
                break
            }
        }
    } catch {
        Write-Warning ("Start-ScheduledTask failed, using direct launch: " + $_.Exception.Message)
    }
}
if (!$started) {
    $result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = "`"$python`" `"$bridge`""; CurrentDirectory = $root }
    if ($result.ReturnValue -ne 0) { throw "Bridge start failed with code $($result.ReturnValue)" }
}
