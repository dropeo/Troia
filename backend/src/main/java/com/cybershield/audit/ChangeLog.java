package com.cybershield.audit;

import jakarta.persistence.*;

import java.time.Instant;

/** Change control: every configuration change records who, what, before/after and why. Rows are never updated. */
@Entity
@Table(name = "change_log")
public class ChangeLog {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false) private Instant at;
    @Column(nullable = false, length = 50) private String actor;
    /** Area of the platform, e.g. BACKUP_POLICY, ON_CALL, USER. */
    @Column(nullable = false, length = 30) private String area;
    @Column(nullable = false, length = 100) private String target;
    @Column(nullable = false, length = 20) private String action;
    @Column(name = "value_before", length = 1000) private String before;
    @Column(name = "value_after", length = 1000) private String after;
    @Column(nullable = false, length = 300) private String reason;

    protected ChangeLog() { }

    ChangeLog(String actor, String area, String target, String action, String before, String after, String reason) {
        this.at = Instant.now(); this.actor = actor; this.area = area; this.target = target;
        this.action = action; this.before = before; this.after = after; this.reason = reason;
    }

    public Long getId() { return id; }
    public Instant getAt() { return at; }
    public String getActor() { return actor; }
    public String getArea() { return area; }
    public String getTarget() { return target; }
    public String getAction() { return action; }
    public String getBefore() { return before; }
    public String getAfter() { return after; }
    public String getReason() { return reason; }
}
