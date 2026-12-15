package com.cybershield.incident;

import jakarta.persistence.*;

import java.time.Duration;
import java.time.Instant;

/** An incident followed from detection to resolution, with support level (1-3) and response SLA. */
@Entity
@Table(name = "incidents")
public class Incident {

    public enum Status { OPEN, ACKNOWLEDGED, RESOLVED }

    /** P1 = service down, P4 = minor. The SLA is the time allowed to resolve. */
    public enum Priority {
        P1(1), P2(4), P3(24), P4(72);
        final int slaHours;
        Priority(int slaHours) { this.slaHours = slaHours; }
    }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, length = 150) private String title;
    @Column(length = 1000) private String description;
    /** Where it came from: INFRA, BACKUP, ALERT or MANUAL. */
    @Column(nullable = false, length = 10) private String source;
    /** Id of the problem/job/alert in the source, used to avoid opening the same incident twice. */
    @Column(length = 100) private String sourceRef;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 2) private Priority priority;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 12) private Status status;
    private int level;
    @Column(length = 50) private String assignee;
    @Column(nullable = false, length = 50) private String openedBy;
    @Column(nullable = false) private Instant openedAt;
    private Instant resolvedAt;

    protected Incident() { }

    Incident(String title, String description, String source, String sourceRef, Priority priority, String openedBy, String assignee) {
        this.title = title; this.description = description; this.source = source; this.sourceRef = sourceRef;
        this.priority = priority; this.status = Status.OPEN; this.level = 1; this.openedBy = openedBy;
        this.assignee = assignee; this.openedAt = Instant.now();
    }

    public Instant getDueAt() { return openedAt.plus(Duration.ofHours(priority.slaHours)); }
    /** Still open past its SLA. */
    public boolean isOverdue() { return status != Status.RESOLVED && Instant.now().isAfter(getDueAt()); }

    void acknowledge(String user) { status = Status.ACKNOWLEDGED; assignee = user; }
    void escalate(String toUser) { level++; status = Status.OPEN; assignee = toUser; }
    void resolve() { status = Status.RESOLVED; resolvedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public String getSource() { return source; }
    public String getSourceRef() { return sourceRef; }
    public Priority getPriority() { return priority; }
    public Status getStatus() { return status; }
    public int getLevel() { return level; }
    public String getAssignee() { return assignee; }
    public String getOpenedBy() { return openedBy; }
    public Instant getOpenedAt() { return openedAt; }
    public Instant getResolvedAt() { return resolvedAt; }
}
