package com.cybershield.dr;

import jakarta.persistence.*;

import java.time.Instant;

/** One recovery test, kept as history and audit trail: who ran it, how long recovery took, whether data matched. */
@Entity
@Table(name = "dr_tests")
public class DrTest {

    /** REAL = the restore was actually executed and timed; SIMULATED = recorded from a lab exercise, nothing restored here. */
    public enum Mode { REAL, SIMULATED }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, length = 60) private String scenario;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 10) private Mode mode;
    private int targetRtoSec;
    private long actualRtoMs;
    private long rpoDataLossSec;
    private long rowsRestored;
    private boolean integrityOk;
    @Column(nullable = false, length = 50) private String executedBy;
    @Column(nullable = false) private Instant executedAt;
    @Column(length = 500) private String details;

    protected DrTest() { }

    DrTest(String scenario, Mode mode, int targetRtoSec, long actualRtoMs, long rpoDataLossSec,
           long rowsRestored, boolean integrityOk, String executedBy, String details) {
        this.scenario = scenario; this.mode = mode; this.targetRtoSec = targetRtoSec; this.actualRtoMs = actualRtoMs;
        this.rpoDataLossSec = rpoDataLossSec; this.rowsRestored = rowsRestored; this.integrityOk = integrityOk;
        this.executedBy = executedBy; this.executedAt = Instant.now(); this.details = details;
    }

    /** Passed = data identical after restore and recovery within the target time. */
    public boolean isPassed() { return integrityOk && actualRtoMs <= targetRtoSec * 1000L; }
    public Long getId() { return id; }
    public String getScenario() { return scenario; }
    public Mode getMode() { return mode; }
    public int getTargetRtoSec() { return targetRtoSec; }
    public long getActualRtoMs() { return actualRtoMs; }
    public long getRpoDataLossSec() { return rpoDataLossSec; }
    public long getRowsRestored() { return rowsRestored; }
    public boolean isIntegrityOk() { return integrityOk; }
    public String getExecutedBy() { return executedBy; }
    public Instant getExecutedAt() { return executedAt; }
    public String getDetails() { return details; }
}
