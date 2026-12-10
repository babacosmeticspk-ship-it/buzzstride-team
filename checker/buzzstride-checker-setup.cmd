@echo off
title Buzzstride office checker setup
color 0A
echo.
echo  ============================================
echo     BUZZSTRIDE  -  Office Wi-Fi checker setup
echo  ============================================
echo.
set "D=%USERPROFILE%\Buzzstride"
if not exist "%D%" mkdir "%D%"
echo  Installing the checker into %D% ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText('%~f0'); function cut($a,$b){ $i=$t.LastIndexOf($a)+$a.Length; $j=$t.IndexOf($b,$i); return $t.Substring($i,$j-$i).Trim() }; $d=Join-Path $env:USERPROFILE 'Buzzstride'; [IO.File]::WriteAllText((Join-Path $d 'office-checker.ps1'),(cut ':::PS1:::' ':::END-PS1:::'),(New-Object Text.UTF8Encoding $true)); [IO.File]::WriteAllText((Join-Path $d 'run-hidden.vbs'),(cut ':::VBS:::' ':::END-VBS:::'))"
if not exist "%D%\office-checker.ps1" (
  echo.
  echo  Could not install the checker. Please send a screenshot of this window.
  pause
  exit /b 1
)
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%D%\office-checker.ps1" -Setup
echo.
echo  You can close this window now.
pause
exit /b 0
:::PS1:::
# Buzzstride Team Board - office Wi-Fi checker
# Runs on one office computer every 2 minutes. It looks at which team phones are on the
# office Wi-Fi and saves the time, so attendance is recorded even when the app is closed.
# First time: double-click setup-checker.cmd (it asks for the checker password once).
param([switch]$Setup,[switch]$Test)
$ErrorActionPreference = 'Stop'
$Dir      = Split-Path -Parent $MyInvocation.MyCommand.Path
$Self     = $MyInvocation.MyCommand.Path
$ApiKey   = 'AIzaSyAsYcJjqJ3XexSTWBZJ88y7xd-1i4CCuec'   # public Firebase web key (same as the app)
$Project  = 'buzzstride-team'
$Email    = 'office-checker@buzzstride.team'
$PassFile = Join-Path $Dir 'checker.key'
$LogFile  = Join-Path $Dir 'checker.log'
$TaskName = 'Buzzstride Office Checker'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls11 } catch {}
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Enum]::Parse([Net.SecurityProtocolType], 'Tls13') } catch {}
$Curl = (Get-Command curl.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source

# Web calls go through Windows' own curl.exe when it is there (it works on more networks than PowerShell's web client)
function Call($Method, $Url, $Body = $null, $Token = $null) {
  if ($Curl) {
    $a = @('-s', '-S', '--connect-timeout', '20', '-X', $Method, '-w', "`n%{http_code}", '-H', 'Content-Type: application/json')
    if ($Token) { $a += @('-H', "Authorization: Bearer $Token") }
    $tmp = $null
    if ($Body) { $tmp = [IO.Path]::GetTempFileName(); [IO.File]::WriteAllText($tmp, $Body, (New-Object Text.UTF8Encoding $false)); $a += @('--data-binary', "@$tmp") }
    $out = (& $Curl @a $Url 2>&1 | Out-String).TrimEnd()
    if ($tmp) { Remove-Item $tmp -ErrorAction SilentlyContinue }
    $i = $out.LastIndexOf("`n"); $code = 0; [int]::TryParse($out.Substring($i + 1).Trim(), [ref]$code) | Out-Null
    $txt = if ($i -gt 0) { $out.Substring(0, $i) } else { '' }
    if ($code -lt 200 -or $code -ge 300) { throw "HTTP $code $txt $(if ($code -eq 0) { $out })" }
    if ($txt.Trim()) { return ($txt | ConvertFrom-Json) } else { return $null }
  }
  $h = @{}; if ($Token) { $h.Authorization = "Bearer $Token" }
  try {
    if ($Body) { return Invoke-RestMethod -Method $Method -Uri $Url -Headers $h -ContentType 'application/json' -Body $Body -UseBasicParsing }
    return Invoke-RestMethod -Method $Method -Uri $Url -Headers $h -UseBasicParsing
  } catch { throw "HTTP $($_.Exception.Message) $($_.ErrorDetails.Message)" }
}

function Log($m) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $m"
  Add-Content -Path $LogFile -Value $line
  if ($Setup -or $Test) { Write-Host $m }
  if ((Get-Item $LogFile).Length -gt 1MB) { Get-Content $LogFile -Tail 2000 | Set-Content $LogFile }
}

if ($Setup) {
  Write-Host ''
  Write-Host 'Buzzstride office checker setup' -ForegroundColor Green
  Write-Host 'Choose a password for the office checker (at least 8 letters). Keep it safe.'
  $p = Read-Host 'Checker password' -AsSecureString
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p))
  if ($plain.Length -lt 8) { Write-Host 'The password must have at least 8 letters. Run setup again.' -ForegroundColor Red; exit 1 }
  $body = @{ email = $Email; password = $plain; returnSecureToken = $true } | ConvertTo-Json
  try {
    $null = Call 'POST' "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=$ApiKey" $body
    Write-Host 'Checker login created.' -ForegroundColor Green
  } catch {
    $msg = "$($_.Exception.Message)"
    if ($msg -match 'EMAIL_EXISTS') {
      try { $null = Call 'POST' "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$ApiKey" $body; Write-Host 'Checker login found.' -ForegroundColor Green }
      catch { Write-Host 'A checker login already exists with a different password. Run setup again and type that password.' -ForegroundColor Red; exit 1 }
    } else { Write-Host "Could not create the checker login: $msg" -ForegroundColor Red; exit 1 }
  }
  $p | ConvertFrom-SecureString | Set-Content $PassFile
  # Run every 2 minutes. First try a normal Windows scheduled task (no admin needed),
  # and if Windows does not allow it, start a small hidden loop at login instead.
  $vbs = Join-Path $Dir 'run-hidden.vbs'
  $ok = $false
  try {
    $tr = "wscript.exe `"$vbs`""
    $null = & schtasks.exe /Create /F /SC MINUTE /MO 2 /TN $TaskName /TR $tr 2>&1
    if ($LASTEXITCODE -eq 0) { $ok = $true; Write-Host 'Scheduled task added.' -ForegroundColor Green }
  } catch {}
  if (-not $ok) {
    $loop = Join-Path $Dir 'checker-loop.vbs'
    $code = "Set sh = CreateObject(""WScript.Shell"")`r`nDo`r`n  sh.Run ""powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """"$Self"""""", 0, True`r`n  WScript.Sleep 120000`r`nLoop"
    Set-Content -Path $loop -Value $code -Encoding ASCII
    $startup = [Environment]::GetFolderPath('Startup')
    Copy-Item $loop (Join-Path $startup 'Buzzstride checker.vbs') -Force
    Get-CimInstance Win32_Process -Filter "Name='wscript.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'checker' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Process wscript.exe -ArgumentList "`"$(Join-Path $startup 'Buzzstride checker.vbs')`""
    Write-Host 'Checker loop started (it also starts by itself when this computer turns on).' -ForegroundColor Green
  }
  Write-Host 'Saved. The checker will now run every 2 minutes while this computer is on.' -ForegroundColor Green
  Write-Host 'Running a first check now...'
  $Test = $true
}

$now = Get-Date
if (-not $Test) {
  if ($now.DayOfWeek -eq 'Sunday' -or $now.Hour -lt 7 -or $now.Hour -ge 20) { exit 0 }
}
try {
  if (-not (Test-Path $PassFile)) { Log 'No password saved yet. Run setup-checker.cmd first.'; exit 1 }
  $sec = Get-Content $PassFile | ConvertTo-SecureString
  $pw  = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  $auth = Call 'POST' "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$ApiKey" (@{ email = $Email; password = $pw; returnSecureToken = $true } | ConvertTo-Json)
  $Tok  = $auth.idToken
  $root = "projects/$Project/databases/(default)/documents"
  $base = "https://firestore.googleapis.com/v1/$root"

  # Which phone belongs to whom (set by the admin in the app)
  $mem = Call 'GET' "$base/members?pageSize=300" $null $Tok
  $map = @{}
  foreach ($d in $mem.documents) {
    $u = ($d.name -split '/')[-1]
    $vals = $d.fields.macs.arrayValue.values
    foreach ($v in $vals) { if ($v.stringValue) { $map[(($v.stringValue -replace '-', ':').Trim().ToUpper())] = $u } }
  }

  # Wake up every device on the office network, then read who answered
  $cfg = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1
  if (-not $cfg) { Log 'This computer is not connected to a network.'; exit 1 }
  $ip  = ($cfg.IPv4Address | Select-Object -First 1).IPAddress
  $net = ($ip -split '\.')[0..2] -join '.'
  for ($round = 0; $round -lt 2; $round++) {
    $jobs = @()
    foreach ($i in 1..254) { $jobs += (New-Object System.Net.NetworkInformation.Ping).SendPingAsync("$net.$i", 800) }
    try { [Threading.Tasks.Task]::WaitAll($jobs) } catch {}
    Start-Sleep -Milliseconds 600
  }
  $nb = Get-NetNeighbor -AddressFamily IPv4 -InterfaceIndex $cfg.InterfaceIndex -ErrorAction SilentlyContinue |
        Where-Object { $_.State -in 'Reachable', 'Delay', 'Probe' -and $_.LinkLayerAddress -and $_.LinkLayerAddress -notmatch '^(00-){5}00$|^(FF-){5}FF$' -and $_.IPAddress -like "$net.*" }
  $macs  = @($nb | ForEach-Object { ($_.LinkLayerAddress -replace '-', ':').ToUpper() } | Sort-Object -Unique)
  $users = @($macs | Where-Object { $map.ContainsKey($_) } | ForEach-Object { $map[$_] } | Sort-Object -Unique)
  $other = @($macs | Where-Object { -not $map.ContainsKey($_) } | Select-Object -First 40)

  $day = $now.ToString('yyyy-MM-dd'); $month = $now.ToString('yyyy-MM')
  $ms  = [string][DateTimeOffset]::Now.ToUnixTimeMilliseconds()
  $writes = @()
  foreach ($u in $users) {
    $writes += @{
      update = @{ name = "$root/wifiseen/${day}_$u"; fields = @{ u = @{ stringValue = $u }; date = @{ stringValue = $day }; month = @{ stringValue = $month } } }
      updateMask = @{ fieldPaths = @('u', 'date', 'month') }
      updateTransforms = @(
        @{ fieldPath = 'slots'; appendMissingElements = @{ values = @(@{ integerValue = $ms }) } },
        @{ fieldPath = 'first'; minimum = @{ integerValue = $ms } },
        @{ fieldPath = 'last';  maximum = @{ integerValue = $ms } }
      )
    }
  }
  $writes += @{ update = @{ name = "$root/checker/status"; fields = @{
      at = @{ integerValue = $ms }; seen = @{ integerValue = [string]$users.Count }; devices = @{ integerValue = [string]$macs.Count }
      users = @{ arrayValue = @{ values = @($users | ForEach-Object { @{ stringValue = $_ } }) } }
      other = @{ arrayValue = @{ values = @($other | ForEach-Object { @{ stringValue = $_ } }) } }
      pc = @{ stringValue = $env:COMPUTERNAME }; net = @{ stringValue = "$net.x" }; login = @{ booleanValue = $true } } } }
  $body = @{ writes = $writes } | ConvertTo-Json -Depth 14
  $null = Call 'POST' "${base}:commit" $body $Tok
  Log ("OK  network $net.x  devices $($macs.Count)  team phones: " + ($(if ($users.Count) { $users -join ', ' } else { 'none' })))
} catch {
  Log "Error: $($_.Exception.Message)"
  if ($Setup -or $Test) { Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red }
  if ($Setup -or $Test) { Write-Host 'Something went wrong. Check the password, the internet, and checker.log in this folder.' -ForegroundColor Red }
  exit 1
}
:::END-PS1:::
:::VBS:::
' Starts the Buzzstride office checker without showing a window
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & dir & "\office-checker.ps1""", 0, False
:::END-VBS:::
