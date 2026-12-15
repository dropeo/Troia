package com.cybershield.backup;

import jakarta.persistence.*;

/**
 * A backup policy: what is protected, how restore points are built, when, for how long, and where.
 * Changes are made only through BackupPolicyService, which writes them to the change log.
 */
@Entity
@Table(name = "backup_policies")
public class BackupPolicy {

    public enum Method { FULL, INCREMENTAL, DIFFERENTIAL }
    /** Hours between runs, used to check the schedule can meet the RPO. */
    public enum Frequency {
        HOURLY(1), DAILY(24), WEEKLY(168), MONTHLY(744);
        final int hours;
        Frequency(int hours) { this.hours = hours; }
    }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, unique = true, length = 80) private String name;
    @Column(nullable = false, length = 150) private String workload;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 12) private Method method;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 8) private Frequency frequency;
    @Column(nullable = false, length = 5) private String runAt;
    private int retentionPoints;
    private int rpoHours;
    @Column(nullable = false, length = 80) private String repository;
    /** Copy kept on immutable / offsite storage (the "1" in the 3-2-1 rule), protects against ransomware. */
    private boolean immutableCopy;
    private boolean enabled;

    protected BackupPolicy() { }

    BackupPolicy(String name, String workload) { this.name = name; this.workload = workload; }

    /** A job that runs less often than the RPO can never meet it: the newest point may already be too old. */
    public boolean isMeetsRpo() { return frequency.hours <= rpoHours; }

    /** Short text for the change log. */
    String describe() {
        return "%s %s %s, keep %d, RPO %dh, %s%s%s".formatted(method, frequency, runAt, retentionPoints, rpoHours, repository,
                immutableCopy ? ", immutable copy" : "", enabled ? "" : ", DISABLED");
    }

    void apply(BackupPolicyController.PolicyRequest r) {
        method = r.method(); frequency = r.frequency(); runAt = r.runAt(); retentionPoints = r.retentionPoints();
        rpoHours = r.rpoHours(); repository = r.repository(); immutableCopy = r.immutableCopy(); enabled = r.enabled();
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getWorkload() { return workload; }
    public Method getMethod() { return method; }
    public Frequency getFrequency() { return frequency; }
    public String getRunAt() { return runAt; }
    public int getRetentionPoints() { return retentionPoints; }
    public int getRpoHours() { return rpoHours; }
    public String getRepository() { return repository; }
    public boolean isImmutableCopy() { return immutableCopy; }
    public boolean isEnabled() { return enabled; }
}
