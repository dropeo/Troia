// CyberShield monitoring agent for Windows.
// Every N seconds it reads CPU, memory, system-disk usage, uptime and the state of a few services,
// and sends them to the CyberShield API (POST /api/agents/report, header X-Agent-Key).
// Written in C# 5 on purpose: it compiles both as a .NET 8 app (ShieldAgent.csproj) and inside Windows PowerShell
// (Start-Agent.ps1 uses Add-Type), so it runs on machines where unsigned .exe files are blocked.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.ServiceProcess;
using System.Text;
using System.Threading;
using Microsoft.Win32;

namespace ShieldAgent
{
    public static class Program
    {
        [StructLayout(LayoutKind.Sequential)]
        struct FILETIME { public uint Low; public uint High; }

        [StructLayout(LayoutKind.Sequential)]
        class MEMORYSTATUSEX
        {
            public uint dwLength = (uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));
            public uint dwMemoryLoad;
            public ulong ullTotalPhys, ullAvailPhys, ullTotalPageFile, ullAvailPageFile, ullTotalVirtual, ullAvailVirtual, ullAvailExtendedVirtual;
        }

        [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out FILETIME idle, out FILETIME kernel, out FILETIME user);
        [DllImport("kernel32.dll")] static extern bool GlobalMemoryStatusEx([In, Out] MEMORYSTATUSEX buffer);
        [DllImport("kernel32.dll")] static extern ulong GetTickCount64();

        static readonly string[] DefaultServices = { "EventLog", "Winmgmt", "WinDefend", "Dnscache", "LanmanWorkstation" };

        public static void Main(string[] args) { Environment.Exit(Run(args)); }

        /// <summary>Options: --url URL, --interval SECONDS, --once, --dry-run (print the JSON, send nothing),
        /// --services A,B,C. The key comes from the SHIELD_AGENT_KEY environment variable, never from arguments.</summary>
        public static int Run(string[] args)
        {
            string url = Environment.GetEnvironmentVariable("SHIELD_URL") ?? "http://localhost:8080";
            int interval = 60;
            bool once = false, dryRun = false;
            string[] services = DefaultServices;
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--url" && i + 1 < args.Length) url = args[++i];
                else if (args[i] == "--interval" && i + 1 < args.Length) interval = Math.Max(15, int.Parse(args[++i], CultureInfo.InvariantCulture));
                else if (args[i] == "--services" && i + 1 < args.Length) services = args[++i].Split(',');
                else if (args[i] == "--once") once = true;
                else if (args[i] == "--dry-run") dryRun = true;
            }
            string key = Environment.GetEnvironmentVariable("SHIELD_AGENT_KEY");
            if (!dryRun && string.IsNullOrEmpty(key)) { Console.Error.WriteLine("Set SHIELD_AGENT_KEY first."); return 1; }
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;

            while (true)
            {
                string json = BuildReport(services);
                if (dryRun) { Console.WriteLine(json); return 0; }
                try
                {
                    using (var client = new WebClient())
                    {
                        client.Headers[HttpRequestHeader.ContentType] = "application/json";
                        client.Headers["X-Agent-Key"] = key;
                        client.UploadString(url.TrimEnd('/') + "/api/agents/report", json);
                    }
                    Console.WriteLine(DateTime.Now.ToString("s") + " report sent to " + url);
                }
                catch (WebException e)
                {
                    // Keep running: the API may be asleep (free hosting) or the network down; next round retries
                    Console.Error.WriteLine(DateTime.Now.ToString("s") + " send failed: " + e.Message);
                    if (once) return 2;
                }
                if (once) return 0;
                Thread.Sleep(interval * 1000);
            }
        }

        public static string BuildReport(string[] serviceNames)
        {
            var sb = new StringBuilder("{");
            Field(sb, "hostname", Environment.GetEnvironmentVariable("SHIELD_AGENT_NAME") ?? Environment.MachineName); sb.Append(',');
            Field(sb, "os", OsName()); sb.Append(',');
            Field(sb, "ip", LocalIPv4()); sb.Append(',');
            Number(sb, "cpuPct", CpuPercent()); sb.Append(',');
            Number(sb, "memPct", MemoryPercent()); sb.Append(',');
            Number(sb, "diskPct", SystemDiskPercent()); sb.Append(',');
            Number(sb, "uptimeHours", GetTickCount64() / 3600000.0); sb.Append(",\"services\":[");
            bool first = true;
            foreach (string name in serviceNames)
            {
                bool? running = ServiceRunning(name.Trim());
                if (running == null) continue;   // not installed on this machine
                if (!first) sb.Append(',');
                first = false;
                sb.Append("{\"name\":\"").Append(Escape(name.Trim())).Append("\",\"running\":").Append(running.Value ? "true" : "false").Append('}');
            }
            return sb.Append("]}").ToString();
        }

        /// <summary>CPU busy % over one second, from two GetSystemTimes samples (kernel time includes idle time).</summary>
        static double CpuPercent()
        {
            FILETIME i1, k1, u1, i2, k2, u2;
            GetSystemTimes(out i1, out k1, out u1);
            Thread.Sleep(1000);
            GetSystemTimes(out i2, out k2, out u2);
            double idle = Ticks(i2) - Ticks(i1), total = (Ticks(k2) - Ticks(k1)) + (Ticks(u2) - Ticks(u1));
            return total <= 0 ? 0 : Math.Round(100.0 * (1 - idle / total), 1);
        }

        static double Ticks(FILETIME t) { return ((ulong)t.High << 32) | t.Low; }

        static double MemoryPercent()
        {
            var m = new MEMORYSTATUSEX();
            if (!GlobalMemoryStatusEx(m) || m.ullTotalPhys == 0) return 0;
            return Math.Round(100.0 * (m.ullTotalPhys - m.ullAvailPhys) / m.ullTotalPhys, 1);
        }

        static double SystemDiskPercent()
        {
            var d = new DriveInfo(Path.GetPathRoot(Environment.SystemDirectory));
            return Math.Round(100.0 * (d.TotalSize - d.AvailableFreeSpace) / d.TotalSize, 1);
        }

        static bool? ServiceRunning(string name)
        {
            try { using (var sc = new ServiceController(name)) return sc.Status == ServiceControllerStatus.Running; }
            catch (InvalidOperationException) { return null; }
        }

        /// <summary>Product name from the registry; Windows 11 still reports "Windows 10" there, so the build number decides.</summary>
        static string OsName()
        {
            using (var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion"))
            {
                if (k == null) return "Windows";
                string name = Convert.ToString(k.GetValue("ProductName", "Windows"));
                int build;
                int.TryParse(Convert.ToString(k.GetValue("CurrentBuild", "0")), out build);
                if (build >= 22000) name = name.Replace("Windows 10", "Windows 11");
                return name + " (build " + build + ")";
            }
        }

        static string LocalIPv4()
        {
            foreach (IPAddress a in Dns.GetHostAddresses(Dns.GetHostName()))
                if (a.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(a)) return a.ToString();
            return null;
        }

        static void Field(StringBuilder sb, string name, string value)
        {
            sb.Append('"').Append(name).Append("\":");
            if (value == null) sb.Append("null"); else sb.Append('"').Append(Escape(value)).Append('"');
        }

        static void Number(StringBuilder sb, string name, double value)
        {
            sb.Append('"').Append(name).Append("\":").Append(Math.Round(value, 1).ToString(CultureInfo.InvariantCulture));
        }

        static string Escape(string s)
        {
            var sb = new StringBuilder();
            foreach (char c in s)
            {
                if (c == '"' || c == '\\') sb.Append('\\').Append(c);
                else if (c < ' ') sb.Append("\\u").Append(((int)c).ToString("x4"));
                else sb.Append(c);
            }
            return sb.ToString();
        }
    }
}
