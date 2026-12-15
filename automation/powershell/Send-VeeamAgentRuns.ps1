<#
.SYNOPSIS
  Sends the results of Veeam Agent for Windows backup jobs to CyberShield's Backup page.

.DESCRIPTION
  The free Veeam Agent has no REST API, so this script reads the "job finished" events (ID 190) from the
  Windows "Veeam Agent" event log and posts, for each one: job name, result (SUCCESS/WARNING/FAILED),
  finish time, duration (from the matching "job started" event 110) and Veeam's one-line details.
  No file names or file content leave the machine; the user profile path is masked in the details, and the
  machine is reported under an alias (-HostName, default PC-LAB), never its real computer name.
  Sending again is safe: the API stores each event once (host + event RecordId).
  Needs SHIELD_URL and SHIELD_AGENT_KEY. -DryRun prints the JSON instead of sending it.

.EXAMPLE
  $env:SHIELD_URL = 'https://shield-v2-tau.vercel.app'; $env:SHIELD_AGENT_KEY = '<AGENT_KEY from Render>'
  .\Send-VeeamAgentRuns.ps1 -Days 7
#>
param([ValidateRange(1, 90)][int]$Days = 7, [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$')][string]$HostName = 'PC-LAB', [switch]$DryRun)

$Log = 'Veeam Agent'

# "Veeam Agent 'Job' finished with Success.  Job details: ..." -> job, result, details (or $null if not a job result)
function ConvertFrom-VeeamText([string]$Text) {
    if ($Text -notmatch "Veeam Agent '(?<job>[^']+)' finished with (?<result>Success|Warning|Failed)\b") { return $null }
    $job = $Matches.job; $result = $Matches.result.ToUpper()
    $details = if ($Text -match 'Job details:\s*(?<d>.+)') { ($Matches.d -replace '\s+', ' ').Trim() } else { $null }
    if ($details -and $env:USERPROFILE) { $details = $details.Replace($env:USERPROFILE, '%USERPROFILE%') }
    if ($details -and $details.Length -gt 300) { $details = $details.Substring(0, 300) }
    [pscustomobject]@{ job = $job; result = $result; details = $details }
}

# The readable text is in Message, or (when the message DLL is missing) in one of the event's properties
function Get-EventText($e) {
    if ($e.Message) { return $e.Message }
    ($e.Properties | Where-Object { "$($_.Value)" -match 'finished with|has been started' } | Select-Object -First 1).Value
}

# Writes the JSON of each run in -DryRun; returns nothing. Sets $script:ExitCode: 0 ok, 1 not configured, 2 some runs not sent.
function Send-Runs {
    $script:ExitCode = 0
    if (-not (Get-WinEvent -ListLog $Log -ErrorAction SilentlyContinue)) { Write-Host "No '$Log' event log: Veeam Agent is not installed."; return }
    if (-not $DryRun -and -not ($env:SHIELD_URL -and $env:SHIELD_AGENT_KEY)) { Write-Host 'Set SHIELD_URL and SHIELD_AGENT_KEY (or use -DryRun).'; $script:ExitCode = 1; return }

    $events = @(Get-WinEvent -FilterHashtable @{ LogName = $Log; Id = 110, 190; StartTime = (Get-Date).AddDays(-$Days) } -ErrorAction SilentlyContinue |
        Sort-Object TimeCreated)
    $started = @{}; $sent = 0; $failed = 0
    foreach ($e in $events) {
        $text = Get-EventText $e
        if ($e.Id -eq 110) { if ($text -match "Veeam Agent '(?<job>[^']+)' has been started") { $started[$Matches.job] = $e.TimeCreated }; continue }
        $run = ConvertFrom-VeeamText $text
        if (-not $run) { continue }
        $duration = if ($started[$run.job]) { [long][math]::Max(0, ($e.TimeCreated - $started[$run.job]).TotalSeconds) } else { $null }
        $body = [ordered]@{ host = $HostName; job = $run.job; result = $run.result; finishedAt = $e.TimeCreated.ToUniversalTime().ToString('o')
                            durationSec = $duration; details = $run.details; eventId = $e.RecordId } | ConvertTo-Json -Compress
        if ($DryRun) { $body; $sent++; continue }
        try {
            Invoke-RestMethod -Method Post -Uri ($env:SHIELD_URL.TrimEnd('/') + '/api/backup/agent-runs') -Body $body `
                -ContentType 'application/json' -Headers @{ 'X-Agent-Key' = $env:SHIELD_AGENT_KEY } -TimeoutSec 60 | Out-Null
            $sent++
        } catch { Write-Warning "Could not send '$($run.job)' at $($e.TimeCreated): $($_.Exception.Message)"; $failed++ }
    }
    Write-Host "Veeam Agent runs: $sent $(if ($DryRun) { 'listed' } else { 'sent' }), $failed failed (last $Days days)."
    if ($failed) { $script:ExitCode = 2 }
}

# Dot-sourcing (the self-test) only loads the functions
if ($MyInvocation.InvocationName -ne '.') { Send-Runs; exit $script:ExitCode }
