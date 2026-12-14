package com.cybershield.infra;

import com.cybershield.integration.IntegrationStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;

/** Same honesty rule as backups: real Zabbix -> CONNECTED or ERROR (no data); otherwise labelled lab data or DISCONNECTED. */
@Service
public class InfraService {

    private static final Logger log = LoggerFactory.getLogger(InfraService.class);
    private final ZabbixClient zabbix;
    private final boolean labMode;

    public InfraService(@Value("${app.zabbix.url:}") String url, @Value("${app.zabbix.token:}") String token,
                        @Value("${app.backup.lab-mode:true}") boolean labMode) {
        this.zabbix = url.isBlank() ? null : new ZabbixClient(url, token);
        this.labMode = labMode;
    }

    public InfraOverview overview() {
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
