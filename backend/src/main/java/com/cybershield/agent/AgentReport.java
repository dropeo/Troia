package com.cybershield.agent;

import jakarta.persistence.*;

import java.time.Instant;

/** Latest metrics sent by the C# agent running on a real Windows machine (one row per host, overwritten each report). */
@Entity
@Table(name = "agent_reports")
public class AgentReport {

    @Id @Column(length = 63) private String hostname;
    @Column(length = 100) private String os;
    @Column(length = 45) private String ip;
    private Double cpuPct;
    private Double memPct;
    private Double diskPct;
    private Double uptimeHours;
    /** "Name=1;Other=0" (1 = running); small fixed list chosen on the agent side. */
    @Column(length = 2000) private String services;
    @Column(nullable = false) private Instant lastSeen;

    protected AgentReport() { }

    AgentReport(String hostname) { this.hostname = hostname; }

    void update(AgentController.ReportRequest r) {
        os = r.os(); ip = r.ip(); cpuPct = r.cpuPct(); memPct = r.memPct(); diskPct = r.diskPct(); uptimeHours = r.uptimeHours();
        services = String.join(";", r.services().stream().map(s -> s.name().replace(";", "").replace("=", "") + "=" + (s.running() ? 1 : 0)).toList());
        lastSeen = Instant.now();
    }

    public String getHostname() { return hostname; }
    public String getOs() { return os; }
    public String getIp() { return ip; }
    public Double getCpuPct() { return cpuPct; }
    public Double getMemPct() { return memPct; }
    public Double getDiskPct() { return diskPct; }
    public Double getUptimeHours() { return uptimeHours; }
    public String getServices() { return services; }
    public Instant getLastSeen() { return lastSeen; }
}
