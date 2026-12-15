<#
.SYNOPSIS
  Runs the C# monitoring agent through Windows PowerShell (compiles Agent.cs in memory with Add-Type).

.EXAMPLE
  $env:SHIELD_AGENT_KEY = '<key from the API>'
  .\Start-Agent.ps1 -Url http://localhost:8080          # every 60 s until Ctrl+C
  .\Start-Agent.ps1 -DryRun                             # print what would be sent, send nothing
#>
param(
    [string]$Url = $(if ($env:SHIELD_URL) { $env:SHIELD_URL } else { 'http://localhost:8080' }),
    [ValidateRange(15, 3600)][int]$Interval = 60,
    [switch]$Once,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
Add-Type -Path (Join-Path $PSScriptRoot 'Agent.cs') -ReferencedAssemblies System.ServiceProcess
$arguments = @('--url', $Url, '--interval', "$Interval")
if ($Once) { $arguments += '--once' }
if ($DryRun) { $arguments += '--dry-run' }
exit [ShieldAgent.Program]::Run([string[]]$arguments)
