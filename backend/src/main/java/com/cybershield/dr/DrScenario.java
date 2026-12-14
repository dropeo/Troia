package com.cybershield.dr;

import java.util.List;

/**
 * A failure scenario with its objectives and runbook.
 * @param runnable true when the platform can execute the test itself (and time it); otherwise it is a lab runbook
 */
public record DrScenario(String id, String name, int targetRpoMin, int targetRtoMin, boolean runnable, List<String> runbook) {

    static final List<DrScenario> CATALOG = List.of(
        new DrScenario("accidental-deletion", "Accidental deletion of records", 0, 1, true, List.of(
            "Confirm scope: which table/files and since when",
            "Stop writes to the affected data set",
            "Restore from the latest restore point into place",
            "Verify integrity (row count + checksum) against the backup",
            "Reopen writes and record the test result")),
        new DrScenario("service-failure", "Service failure (API container down)", 15, 10, false, List.of(
            "Detect: health check /actuator/health fails (Zabbix / automation check)",
            "docker compose ps / logs to find the cause",
            "docker compose up -d backend; confirm health UP",
            "Escalate if it fails twice; record timeline")),
        new DrScenario("server-unavailable", "Server unavailable", 60, 60, false, List.of(
            "Confirm outage from monitoring (ping, agent, SNMP)",
            "Fail over to the replica / redeploy on the standby host",
            "Repoint DNS or load balancer",
            "Validate application and data, then record RTO")),
        new DrScenario("backup-job-failure", "Backup job failure", 1440, 60, false, List.of(
            "Read the job session log (Veeam: Last Result + session details)",
            "Check repository free space and source availability",
            "Fix the cause and re-run the job (Active Full if the chain is broken)",
            "Confirm the new restore point and RPO back within target")),
        new DrScenario("vm-recovery", "Virtual machine recovery", 1440, 120, false, List.of(
            "Choose the restore point (latest good, before the incident)",
            "Instant VM Recovery or full VM restore to an isolated network",
            "Boot, check services and data, then migrate to production",
            "Record actual RTO and lessons learned")));
}
