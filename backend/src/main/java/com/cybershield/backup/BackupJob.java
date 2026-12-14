package com.cybershield.backup;

import java.time.Instant;

/**
 * One backup job, in a shape independent of the backup product (Veeam today, others later).
 *
 * @param method        FULL, INCREMENTAL or DIFFERENTIAL (how the restore points are built)
 * @param lastResult    SUCCESS, WARNING, FAILED or NONE (never ran)
 * @param retention     restore points kept by the job's retention policy
 * @param rpoHours      target Recovery Point Objective: max acceptable age of the last good backup
 * @param repository    where the restore points are stored
 */
public record BackupJob(
        String name, String workload, String platform, String method, String repository,
        String lastResult, Instant lastRun, Instant lastSuccess, Instant nextRun,
        Long durationSec, Double sizeGb, Integer retention, Integer rpoHours) {

    /** True when the last good backup is older than the RPO target, i.e. data loss would exceed the objective. */
    public boolean rpoBreached(Instant now) {
        return rpoHours != null && (lastSuccess == null || lastSuccess.isBefore(now.minusSeconds(rpoHours * 3600L)));
    }
}
