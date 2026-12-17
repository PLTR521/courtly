# Adapted from AccountFlow's mutex, claim marker and checkpoint worker.
param(
  [ValidateSet('Capture','Start','Watch','Mock','Probe')][string]$Mode = 'Watch',
  [ValidatePattern('^[a-zA-Z0-9_-]{1,48}$')][string]$Run = 'courtly',
  [ValidateSet('Watch','Mock','Probe')][string]$Worker = 'Watch',
  [ValidateSet('codex','claude')][string]$Provider,
  [switch]$BothLimited,
  [string]$CodexReset,
  [string]$ClaudeReset,
  [ValidateRange(1,168)][int]$MaxWaitHours = 168
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
$runPath = Join-Path (Join-Path $PWD '.resume') $Run
[void][IO.Directory]::CreateDirectory($runPath)
$shellPath = (Get-Process -Id $PID).Path
$signal = Join-Path $runPath 'signal.json'

function Write-State([string]$Phase, [string]$Detail = '') {
  $state = [ordered]@{ phase = $Phase; detail = $Detail; utc = [datetimeoffset]::UtcNow.ToString('o'); pid = $PID }
  $tempFile = Join-Path $runPath "state-$PID.tmp"
  [IO.File]::WriteAllText($tempFile, ($state | ConvertTo-Json))
  [IO.File]::Move($tempFile, (Join-Path $runPath 'state.json'), $true)
  Add-Content -LiteralPath (Join-Path $runPath 'events.log') -Value ($state.utc + ' ' + $Phase + ' ' + $Detail)
}

function Save-Checkpoint {
  Copy-Item -LiteralPath 'HANDOFF.md' -Destination (Join-Path $runPath 'HANDOFF.md') -Force
  git status --short | Set-Content -LiteralPath (Join-Path $runPath 'git-status.txt')
  git log -1 --format=%H 2>$null | Set-Content -LiteralPath (Join-Path $runPath 'commit.txt')
}

function Parse-Reset([string]$Value) {
  if ($Value -notmatch '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$') { return }
  $at = [datetimeoffset]::MinValue
  if ([datetimeoffset]::TryParse($Value, [ref]$at)) { $at.ToUniversalTime() }
}

if ($Mode -eq 'Capture') {
  if (!$BothLimited -and !$Provider -or $BothLimited -and $Provider) { throw 'Specify one limited provider or confirm both.' }
  $codex = Parse-Reset $CodexReset
  $claude = Parse-Reset $ClaudeReset
  if ($BothLimited -and !$codex -and !$claude) { throw 'A confirmed provider reset timestamp is required.' }
  if (Test-Path -LiteralPath $signal) { throw 'This run already has a captured event.' }
  Save-Checkpoint
  $event = @{
    single = $Provider
    codex = if ($codex) { $codex.ToString('o') } else { '' }
    claude = if ($claude) { $claude.ToString('o') } else { '' }
    maxWaitHours = $MaxWaitHours
  }
  $tempFile = Join-Path $runPath "signal-$PID.tmp"
  [IO.File]::WriteAllText($tempFile, ($event | ConvertTo-Json))
  [IO.File]::Move($tempFile, $signal)
  Write-State 'CHECKPOINT'
  return
}
if ($Mode -eq 'Start') {
  if ($Worker -eq 'Probe' -and !$Provider) { throw 'Select a provider for the probe.' }
  $arguments = '-NoProfile -NonInteractive -File "' + $PSCommandPath + '" -Mode ' + $Worker + ' -Run ' + $Run
  if ($Provider) { $arguments += ' -Provider ' + $Provider }
  (Start-Process -FilePath $shellPath -ArgumentList $arguments -WindowStyle Hidden -WorkingDirectory $PWD.Path -PassThru).Id
  return
}

$mutex = [Threading.Mutex]::new($false, 'Local\COURTLY-Resume')
try { $owns = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $owns = $true }
if (!$owns) { $mutex.Dispose(); Write-Output 'DUPLICATE'; return }
$claim = Join-Path $runPath 'claim'
try {
  if (Test-Path -LiteralPath $claim) { Write-Output 'ALREADY_HANDLED'; return }
  if (Test-Path -LiteralPath (Join-Path $runPath 'stop')) { Write-State 'STOPPED'; return }
  if ($Mode -eq 'Probe') {
    if (!$Provider) { throw 'Select a provider for the probe.' }
    Save-Checkpoint
    $target = $Provider
  } else {
    if (!(Test-Path -LiteralPath $signal)) { Write-State 'NO_CONFIRMED_LIMIT'; return }
    $event = Get-Content $signal -Raw | ConvertFrom-Json -DateKind String
    if ($event.single) {
      $target = if ($event.single -eq 'codex') { 'claude' } else { 'codex' }
    } else {
      $next = foreach ($candidate in 'codex','claude') {
        $time = Parse-Reset $event.$candidate
        if ($time) { [pscustomobject]@{ provider = $candidate; at = $time } }
      }
      $first = $next | Sort-Object at | Select-Object -First 1
      if (!$first -or $first.at -gt [datetimeoffset]::UtcNow.AddHours([int]$event.maxWaitHours)) { Write-State 'RESET_OUT_OF_RANGE'; return }
      $target = $first.provider
      Write-State 'WAITING_FOR_RESET' ($target + ' ' + $first.at.ToString('o'))
      while ([datetimeoffset]::UtcNow -lt $first.at) {
        if (Test-Path -LiteralPath (Join-Path $runPath 'stop')) { Write-State 'STOPPED'; return }
        Start-Sleep -Seconds 2
      }
    }
  }
  [IO.File]::Open($claim, 'CreateNew', 'Write', 'None').Dispose()
  Write-State 'RESUMING' $target
  if ($Mode -eq 'Mock') { Write-State 'MOCK_RESUME' $target; return }
  $driver = Join-Path $PSScriptRoot 'resume-worker.ps1'
  $arguments = '-NoProfile -NonInteractive -File "' + $driver + '" -Provider ' + $target + ' -Run ' + $Run + ' -Mode ' + $Mode
  $stdout = Join-Path $runPath 'stdout.txt'
  $stderr = Join-Path $runPath 'stderr.txt'
  $process = Start-Process -FilePath $shellPath -ArgumentList $arguments -WindowStyle Hidden -WorkingDirectory $PWD.Path -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
  $deadline = [datetimeoffset]::UtcNow.AddMinutes(20)
  while (!$process.WaitForExit(750)) {
    if ([datetimeoffset]::UtcNow -ge $deadline -or (Test-Path -LiteralPath (Join-Path $runPath 'stop'))) {
      $process.Kill($true)
      Write-State 'STOPPED' $target
      return
    }
  }
  if ($process.ExitCode -ne 0) { Write-State 'BLOCKED' ($target + ' exit ' + $process.ExitCode); return }
  if ($Mode -eq 'Probe' -and !(Select-String -LiteralPath $stdout -Pattern 'COURTLY_RESUME_OK' -Quiet)) {
    Write-State 'BLOCKED' ($target + ' probe was not acknowledged')
    return
  }
  Write-State 'COMPLETE' $target
} finally {
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}
