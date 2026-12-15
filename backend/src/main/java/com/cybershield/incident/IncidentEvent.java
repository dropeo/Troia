package com.cybershield.incident;

import jakarta.persistence.*;

import java.time.Instant;

/** One line of an incident's timeline (opened, acknowledged, note, escalated, resolved). Append-only. */
@Entity
@Table(name = "incident_events")
public class IncidentEvent {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false) private Long incidentId;
    @Column(nullable = false) private Instant at;
    @Column(nullable = false, length = 50) private String author;
    @Column(nullable = false, length = 15) private String kind;
    @Column(length = 1000) private String text;

    protected IncidentEvent() { }

    IncidentEvent(Long incidentId, String author, String kind, String text) {
        this.incidentId = incidentId; this.at = Instant.now(); this.author = author; this.kind = kind; this.text = text;
    }

    public Instant getAt() { return at; }
    public String getAuthor() { return author; }
    public String getKind() { return kind; }
    public String getText() { return text; }
}
