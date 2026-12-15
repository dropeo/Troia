# C# monitoring agent

Sends the real state of a Windows machine to CyberShield every 60 seconds: CPU, memory, system-disk usage, uptime and a few key services (`EventLog`, `Winmgmt`, `WinDefend`, `Dnscache`, `LanmanWorkstation`). The machine appears on the Infrastructure page as **CONNECTED**, next to the lab data. The API raises the same problems a Zabbix template would: disk above 90 %, a stopped service, and no data for 5 minutes.

| How it measures | API used |
|---|---|
| CPU % | `GetSystemTimes` sampled 1 s apart (kernel32) |
| Memory % | `GlobalMemoryStatusEx` |
| System disk % | `DriveInfo` on the Windows drive |
| Uptime | `GetTickCount64` |
| Services | `ServiceController` |
| OS name | Registry `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion`. Windows 11 still says "Windows 10" there, so the build number (22000 or higher) decides |

The agent only reads. It authenticates with a shared key (`X-Agent-Key`, the `AGENT_KEY` of the API) read from the `SHIELD_AGENT_KEY` environment variable, so the key never appears in the process list.

## Run

```powershell
$env:SHIELD_AGENT_KEY = '<AGENT_KEY of the API>'
.\Start-Agent.ps1 -Url http://localhost:8080     # every 60 s until Ctrl+C
.\Start-Agent.ps1 -DryRun                        # print the JSON, send nothing
```

`Start-Agent.ps1` compiles `Agent.cs` in memory with `Add-Type`, so it runs where unsigned `.exe` files are blocked (Smart App Control). `Agent.cs` is kept to C# 5 syntax for that reason. The same file also builds as a .NET 8 app:

```powershell
dotnet build ShieldAgent.csproj -c Release      # bin\Release\net8.0-windows\shield-agent.exe
```

To run it as a scheduled task at start-up: Task Scheduler → "At startup" → `powershell -ExecutionPolicy Bypass -File C:\...\Start-Agent.ps1`, with the key set as a system environment variable.
