# Runs one authenticated CLI invocation in a dedicated PowerShell process.
param(
  [ValidateSet('codex','claude')][string]$Provider,
  [ValidatePattern('^[a-zA-Z0-9_-]{1,48}$')][string]$Run,
  [ValidateSet('Watch','Probe')][string]$Mode
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
if ($env:OPENAI_API_KEY -or $env:ANTHROPIC_API_KEY -or $env:ANTHROPIC_AUTH_TOKEN -or
    $env:CLAUDE_CODE_USE_BEDROCK -or $env:CLAUDE_CODE_USE_VERTEX -or $env:CLAUDE_CODE_USE_FOUNDRY) {
  throw 'This worker uses an existing first-party subscription.'
}
$runPath = Join-Path '.resume' $Run
$checkpoint = Get-Content -LiteralPath (Join-Path $runPath 'HANDOFF.md') -Raw
if ($Mode -eq 'Probe') {
  $prompt = "Reply COURTLY_RESUME_OK and the project name from the pasted checkpoint. Do not call tools or modify files."
} else {
  $prompt = 'Continue one incomplete local task from the checkpoint. Stay in the files assigned to your role, verify your change, update HANDOFF.md, and stop. No external publishing, paid actions, secret handling, or additional workers. Stop on a usage limit and retain its unmodified reset time in the result.'
}
$inputText = $prompt + [Environment]::NewLine + $checkpoint
if ($Provider -eq 'codex') {
  $login = codex.cmd login status 2>&1 | Out-String
  if ($login -notmatch 'Logged in using ChatGPT') { throw 'Codex subscription login unavailable.' }
  $rawQuota = node scripts/codex-usage.mjs
  if ($LASTEXITCODE -ne 0 -or !$rawQuota) { throw 'Codex included usage could not be checked.' }
  $quota = $rawQuota | ConvertFrom-Json
  if ($quota.allowed -ne $true) { throw 'Codex included usage is unavailable.' }
  $sandbox = if ($Mode -eq 'Probe') { 'read-only' } else { 'workspace-write' }
  $inputText | codex.cmd --ask-for-approval never exec --ephemeral --sandbox $sandbox --output-last-message (Join-Path $runPath 'result.txt') -
} else {
  $auth = claude.cmd auth status | ConvertFrom-Json
  if (!$auth.loggedIn -or $auth.authMethod -ne 'claude.ai' -or $auth.planTier -notin 'pro','max') { throw 'Claude subscription login unavailable.' }
  if ($Mode -eq 'Probe') {
    $inputText | claude.cmd -p --model sonnet --no-session-persistence --setting-sources '' --tools ''
  } else {
    $inputText | claude.cmd -p --model sonnet --no-session-persistence --setting-sources '' --tools 'Read,Glob,Grep,Edit,Write' --allowedTools 'Read,Glob,Grep,Edit,Write'
  }
}
exit $LASTEXITCODE
