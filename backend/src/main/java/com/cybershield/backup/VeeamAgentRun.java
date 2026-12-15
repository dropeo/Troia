package com.cybershield.backup;

import jakarta.persistence.*;

import java.time.Instant;

/**
 * One finished Veeam Agent for Windows job, read from the Windows event log (event 190) on the protected
 * machine and sent by automation/powershell/Send-VeeamAgentRuns.ps1. Only metadata: no file content leaves the machine.
 */
@Entity
@Table(name = "veeam_agent_runs", uniqueConstraints = @UniqueConstraint(columnNames = {"host", "event_id"}))
public class VeeamAgentRun {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, length = 63) private String host;
    @Column(nullable = false, length = 100) private String job;
    /** SUCCESS, WARNING or FAILED, as Veeam wrote it in the event */
    @Column(nullable = false, length = 10) private String result;
    @Column(nullable = false) private Instant finishedAt;
    private Long durationSec;
    @Column(length = 300) private String details;
    /** Windows event RecordId: with the host it makes a resend idempotent */
    @Column(name = "event_id", nullable = false) private Long eventId;
    @Column(nullable = false) private Instant receivedAt;

    protected VeeamAgentRun() { }

    VeeamAgentRun(VeeamAgentController.RunReport r) {
        host = r.host(); job = r.job(); result = r.result(); finishedAt = r.finishedAt(); durationSec = r.durationSec();
        details = r.details(); eventId = r.eventId(); receivedAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getHost() { return host; }
    public String getJob() { return job; }
    public String getResult() { return result; }
    public Instant getFinishedAt() { return finishedAt; }
    public Long getDurationSec() { return durationSec; }
    public String getDetails() { return details; }
    public Instant getReceivedAt() { return receivedAt; }
}
