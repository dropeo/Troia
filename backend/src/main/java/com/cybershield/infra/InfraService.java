package com.cybershield.infra;

import com.cybershield.agent.AgentReport;
import com.cybershield.agent.AgentReportRepository;
import com.cybershield.integration.IntegrationStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Same honesty rule as backups: real Zabbix -> CONNECTED or ERROR (no data); otherwise labelled lab data or DISCONNECTED. */
@Service
public class InfraService {

    private static final Logger log = LoggerFactory.getLogger(InfraService.class);
    private final ZabbixClient zabbix;
    private final boolean labMode;
    private final AgentReportRepository agents;
    static final int STALE_MIN = 5;
    static final double DISK_HIGH = 90;

    public InfraService(@Value("${app.zabbix.url:}") String url, @Value("${app.zabbix.token:}") String token,
                        @Value("${app.backup.lab-mode:true}") boolean labMode, AgentReportRepository agents) {
        this.zabbix = url.isBlank() ? null : new ZabbixClient(url, token);
        this.labMode = labMode;
        this.agents = agents;
    }

    public InfraOverview overview() {
        InfraOverview base = monitored();
        List<InfraOverview.AgentHost> hosts = new ArrayList<>();
        List<Problem> problems = new ArrayList<>();
        Instant staleBefore = Instant.now().minusSeconds(STALE_MIN * 60L);
        for (AgentReport r : agents.findAll()) {
            boolean stale = r.getLastSeen().isBefore(staleBefore);
            List<HostMetrics.Service> services = r.getServices() == null || r.getServices().isBlank() ? List.of()
                    : Arrays.stream(r.getServices().split(";")).map(x -> x.split("=", 2))
                        .map(x -> new HostMetrics.Service(x[0], x.length > 1 && x[1].equals("1"))).toList();
            hosts.add(new InfraOverview.AgentHost(new HostMetrics(r.getHostname(), r.getOs(), r.getIp(), !stale,
                    r.getCpuPct(), r.getMemPct(), r.getDiskPct(), services), r.getUptimeHours(), r.getLastSeen(), stale));
            // Same triggers a Zabbix template would raise
            if (stale) problems.add(new Problem(r.getHostname(), "HIGH", "No agent data for more than " + STALE_MIN + " minutes", r.getLastSeen()));
            else {
                if (r.getDiskPct() != null && r.getDiskPct() > DISK_HIGH) problems.add(new Problem(r.getHostname(), "HIGH", "Disk space is critically low (used > 90%)", r.getLastSeen()));
                services.stream().filter(sv -> !sv.running()).forEach(sv ->
                        problems.add(new Problem(r.getHostname(), "AVERAGE", "Service " + sv.name() + " is not running", r.getLastSeen())));
            }
        }
        return base.withAgents(hosts, problems);
    }

    private InfraOverview monitored() {
        if (zabbix != null) {
            try {
                return InfraOverview.of("Zabbix", IntegrationStatus.CONNECTED, null, zabbix.hosts(), zabbix.problems());
            } catch (RuntimeException e) {
                log.warn("Zabbix unreachable: {}", e.toString());
                return InfraOverview.of("Zabbix", IntegrationStatus.ERROR, "Zabbix server unreachable", List.of(), List.of());
            }
        }
        if (labMode) {
            return InfraOverview.of("Lab data (simulated)", IntegrationStatus.SIMULATION,
                    "No Zabbix server configured: showing lab data", LabInfra.hosts(), LabInfra.problems());
        }
        return InfraOverview.of("Zabbix", IntegrationStatus.DISCONNECTED, "Set ZABBIX_URL and ZABBIX_TOKEN to connect", List.of(), List.of());
    }
}
