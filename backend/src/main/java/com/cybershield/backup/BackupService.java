package com.cybershield.backup;

import com.cybershield.integration.IntegrationStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Picks the data source and labels it honestly:
 * Veeam configured -> CONNECTED, or ERROR (with no data) when it cannot be reached;
 * no Veeam but lab mode on -> SIMULATION; otherwise DISCONNECTED.
 */
@Service
public class BackupService {

    private static final Logger log = LoggerFactory.getLogger(BackupService.class);
    private final BackupProvider veeam;
    private final boolean labMode;

    public BackupService(@Value("${app.veeam.url:}") String url,
                         @Value("${app.veeam.api-version:1.2-rev0}") String apiVersion,
                         @Value("${app.veeam.user:}") String user,
                         @Value("${app.veeam.password:}") String password,
                         @Value("${app.backup.lab-mode:true}") boolean labMode) {
        this.veeam = url.isBlank() ? null : new VeeamProvider(url, apiVersion, user, password);
        this.labMode = labMode;
    }

    public BackupOverview overview() {
        if (veeam != null) {
            try {
                return BackupOverview.of(veeam.name(), IntegrationStatus.CONNECTED, null, veeam.jobs());
            } catch (RuntimeException e) {
                // Details go to the log only; the client gets a generic message, never a stack trace
                log.warn("Veeam unreachable: {}", e.toString());
                return BackupOverview.of(veeam.name(), IntegrationStatus.ERROR, "Veeam server unreachable", List.of());
            }
        }
        if (labMode) {
            var lab = new LabBackupProvider();
            return BackupOverview.of(lab.name(), IntegrationStatus.SIMULATION, "No Veeam server configured: showing lab data", lab.jobs());
        }
        return BackupOverview.of("Veeam Backup & Replication", IntegrationStatus.DISCONNECTED, "Set VEEAM_URL to connect", List.of());
    }
}
