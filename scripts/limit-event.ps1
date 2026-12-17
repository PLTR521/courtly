# Accept current Codex CLI quota or a Claude Code stream-json rate-limit event.
param(
  [ValidateSet('codex','claude')][string]$Source,
  [ValidatePattern('^[a-zA-Z0-9_-]{1,48}$')][string]$Run,
  [switch]$StartWorker
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
$quotaResult = node scripts/codex-usage.mjs
$quota = if ($LASTEXITCODE -eq 0 -and $quotaResult) { $quotaResult | ConvertFrom-Json -DateKind String }
$codexReset = $quota.windows | Where-Object { $_.used -ge 100 -and $_.reset } | Sort-Object reset | Select-Object -Last 1 -ExpandProperty reset
if ($Source -eq 'codex') {
  if ($quota.allowed -ne $false -or !$codexReset) { throw 'No confirmed Codex usage-limit window.' }
  & "$PSScriptRoot/resume.ps1" -Mode Capture -Run $Run -Provider codex -CodexReset $codexReset
} else {
  $claudeReset = $null
  foreach ($line in $input) {
    try { $event = $line | ConvertFrom-Json -ErrorAction Stop } catch { continue }
    if ($event.type -ne 'rate_limit_event' -or $event.rate_limit_info.status -ne 'rejected') { continue }
    [long]$epoch = 0
    if ([long]::TryParse([string]$event.rate_limit_info.resetsAt, [ref]$epoch) -and $epoch -gt 0 -and $epoch -lt 4102444800) {
      $claudeReset = [datetimeoffset]::FromUnixTimeSeconds($epoch).ToString('o')
      break
    }
  }
  if (!$claudeReset) { throw 'No confirmed Claude Code reset event.' }
  if ($quota.allowed -eq $false -and $codexReset) {
    & "$PSScriptRoot/resume.ps1" -Mode Capture -Run $Run -BothLimited -CodexReset $codexReset -ClaudeReset $claudeReset
  } else {
    & "$PSScriptRoot/resume.ps1" -Mode Capture -Run $Run -Provider claude -ClaudeReset $claudeReset
  }
}
if ($StartWorker) { & "$PSScriptRoot/resume.ps1" -Mode Start -Run $Run }
