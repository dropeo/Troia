package com.cybershield.backup;

import com.cybershield.integration.IntegrationStatus;
import java.time.Instant;
import java.util.List;

/** What the Backup page renders: the source, its state, the jobs and the totals derived from them. */
public record BackupOverview(
        String source, IntegrationStatus status, String message, Instant checkedAt,
        List<BackupJob> jobs, int success, int warning, int failed, int rpoBreaches) {

    static BackupOverview of(String source, IntegrationStatus status, String message, List<BackupJob> jobs) {
        Instant now = Instant.now();
        return new BackupOverview(source, status, message, now, jobs,
                count(jobs, "SUCCESS"), count(jobs, "WARNING"), count(jobs, "FAILED"),
                (int) jobs.stream().filter(j -> j.rpoBreached(now)).count());
    }

    private static int count(List<BackupJob> jobs, String result) {
        return (int) jobs.stream().filter(j -> result.equals(j.lastResult())).count();
    }
}
