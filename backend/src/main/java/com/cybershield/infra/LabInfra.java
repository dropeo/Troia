package com.cybershield.infra;

import java.time.Instant;
import java.util.List;

import static java.time.temporal.ChronoUnit.MINUTES;

/**
 * Lab hosts for the public demo, always reported as SIMULATION. Includes the cases an administrator
 * must react to: a disk almost full, a stopped service and an unreachable server.
 */
final class LabInfra {
    private LabInfra() { }

    static List<HostMetrics> hosts() {
        return List.of(
            host("dc01", "Windows Server 2022", "10.0.10.10", true, 18.4, 61.0, 47.2, "NTDS", true, "DNS", true),
            host("fs01", "Windows Server 2019", "10.0.10.20", true, 9.7, 44.3, 93.6, "LanmanServer", true, "VeeamAgent", true),
            host("vbr01", "Windows Server 2022", "10.0.10.30", true, 32.1, 72.8, 68.0, "VeeamBackupSvc", true, "VeeamNFSSvc", true),
            host("erp-db01", "Ubuntu 24.04", "10.0.20.10", true, 56.8, 77.5, 71.3, "postgresql", true, "zabbix-agent2", true),
            host("web01", "Ubuntu 22.04", "10.0.20.20", true, 23.5, 38.9, 52.4, "nginx", false, "zabbix-agent2", true),
            host("app02", "Debian 12", "10.0.20.30", false, null, null, null, "docker", false, "zabbix-agent2", false));
    }

    static List<Problem> problems() {
        Instant now = Instant.now().truncatedTo(MINUTES);
        return List.of(
            new Problem("app02", "HIGH", "Host unreachable (no agent data for 5m)", now.minus(42, MINUTES)),
            new Problem("fs01", "HIGH", "Disk C: space is critically low (used > 90%)", now.minus(95, MINUTES)),
            new Problem("web01", "AVERAGE", "Service nginx is not running", now.minus(12, MINUTES)));
    }

    private static HostMetrics host(String name, String os, String ip, boolean up, Double cpu, Double mem, Double disk,
                                    String s1, boolean r1, String s2, boolean r2) {
        return new HostMetrics(name, os, ip, up, cpu, mem, disk,
                List.of(new HostMetrics.Service(s1, r1), new HostMetrics.Service(s2, r2)));
    }
}
