package com.cybershield.backup;

import java.time.Instant;
import java.util.List;

import static java.time.temporal.ChronoUnit.HOURS;
import static java.time.temporal.ChronoUnit.MINUTES;

/**
 * Lab data for the public demo. Always reported as SIMULATION, never as a real server.
 * It covers the cases an administrator must recognise: success, warning, a failed job and an RPO breach,
 * on Linux, Windows and VM workloads, with full, incremental and differential methods.
 */
class LabBackupProvider implements BackupProvider {

    @Override public String name() { return "Lab data (simulated)"; }

    @Override
    public List<BackupJob> jobs() {
        Instant now = Instant.now().truncatedTo(MINUTES);
        return List.of(
            new BackupJob("VM - Domain Controller", "VM", "Windows Server 2022", "INCREMENTAL", "Repo-Primary",
                "SUCCESS", now.minus(3, HOURS), now.minus(3, HOURS), now.plus(21, HOURS), 412L, 38.3, 14, 24),
            new BackupJob("VM - ERP Database", "VM", "Ubuntu 24.04", "INCREMENTAL", "Repo-Primary",
                "SUCCESS", now.minus(5, HOURS), now.minus(5, HOURS), now.plus(1, HOURS), 958L, 112.6, 14, 6),
            new BackupJob("File Server - Shares", "Files", "Windows Server 2019", "DIFFERENTIAL", "Repo-Primary",
                "WARNING", now.minus(9, HOURS), now.minus(9, HOURS), now.plus(15, HOURS), 1874L, 640.0, 30, 24),
            new BackupJob("Web Server - Agent", "Agent", "Ubuntu 22.04", "INCREMENTAL", "Repo-Secondary",
                "FAILED", now.minus(2, HOURS), now.minus(52, HOURS), now.plus(22, HOURS), 61L, 0.0, 7, 24),
            new BackupJob("PostgreSQL - Shield", "Application", "Linux (Docker)", "FULL", "Repo-Secondary",
                "SUCCESS", now.minus(1, HOURS), now.minus(1, HOURS), now.plus(23, HOURS), 18L, 0.4, 7, 24),
            new BackupJob("Weekly Full - Offsite", "VM", "Mixed", "FULL", "Cloud-Object",
                "SUCCESS", now.minus(60, HOURS), now.minus(60, HOURS), now.plus(108, HOURS), 7420L, 820.5, 4, 168));
    }
}
