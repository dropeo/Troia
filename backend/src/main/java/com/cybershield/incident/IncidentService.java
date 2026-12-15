package com.cybershield.incident;

import com.cybershield.audit.ChangeLogService;
import com.cybershield.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

/**
 * Incident lifecycle: open -> acknowledge -> (escalate to level 2/3) -> resolve.
 * Every step is written to the incident timeline; on-call changes go to the change log.
 */
@Service
public class IncidentService {

    static final int MAX_LEVEL = 3;
    private static final Set<Incident.Status> ACTIVE = Set.of(Incident.Status.OPEN, Incident.Status.ACKNOWLEDGED);

    private final IncidentRepository incidents;
    private final IncidentEventRepository events;
    private final OnCallRepository onCall;
    private final UserRepository users;
    private final ChangeLogService changes;

    IncidentService(IncidentRepository incidents, IncidentEventRepository events, OnCallRepository onCall,
                    UserRepository users, ChangeLogService changes) {
        this.incidents = incidents; this.events = events; this.onCall = onCall; this.users = users; this.changes = changes;
    }

    public record Detail(Incident incident, List<IncidentEvent> timeline) { }

    public List<Incident> list() { return incidents.findTop100ByOrderByOpenedAtDesc(); }

    public Detail get(Long id) { return new Detail(find(id), events.findByIncidentIdOrderByAtAsc(id)); }

    /** Opens an incident assigned to the level-1 on-call person. Refuses a duplicate for a source still being handled. */
    @Transactional
    public Incident open(IncidentController.OpenRequest req, String user) {
        if (req.sourceRef() != null && incidents.existsBySourceRefAndStatusIn(req.sourceRef(), ACTIVE)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An incident for this problem is already open");
        }
        Incident i = incidents.save(new Incident(req.title(), req.description(), req.source(), req.sourceRef(),
                req.priority(), user, onCallFor(1)));
        log(i, user, "OPENED", req.priority() + (i.getAssignee() != null ? ", assigned to " + i.getAssignee() : ""));
        return i;
    }

    @Transactional
    public Incident acknowledge(Long id, String user) {
        Incident i = active(id);
        i.acknowledge(user);
        log(i, user, "ACKNOWLEDGED", null);
        return i;
    }

    @Transactional
    public Incident note(Long id, String text, String user) {
        Incident i = find(id);
        log(i, user, "NOTE", text);
        return i;
    }

    /** Moves the incident one support level up and hands it to that level's on-call person. */
    @Transactional
    public Incident escalate(Long id, String reason, String user) {
        Incident i = active(id);
        if (i.getLevel() >= MAX_LEVEL) throw new ResponseStatusException(HttpStatus.CONFLICT, "Already at the last support level");
        i.escalate(onCallFor(i.getLevel() + 1));
        log(i, user, "ESCALATED", "Level " + i.getLevel() + (i.getAssignee() != null ? " (" + i.getAssignee() + ")" : "") + ": " + reason);
        return i;
    }

    @Transactional
    public Incident resolve(Long id, String resolution, String user) {
        Incident i = active(id);
        i.resolve();
        log(i, user, "RESOLVED", resolution);
        return i;
    }

    public List<OnCall> rota() { return onCall.findAllByOrderByLevelAsc(); }

    /** Changes who is on call for a level; recorded in the change log with the reason. */
    @Transactional
    public OnCall setOnCall(int level, String username, String reason, String actor) {
        if (level < 1 || level > MAX_LEVEL) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Level must be 1 to 3");
        if (!users.existsByUsername(username)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown user");
        OnCall row = onCall.findById(level).orElse(null);
        String before = row == null ? null : row.getUsername();
        if (row == null) row = new OnCall(level, username); else row.setUsername(username);
        onCall.save(row);
        changes.record(actor, "ON_CALL", "Level " + level, "UPDATE", before, username, reason);
        return row;
    }

    /** Fills an empty rota at start-up so a fresh install can route incidents. */
    @Transactional
    public void seedRota(String level1, String level2and3) {
        if (onCall.count() > 0) return;
        onCall.save(new OnCall(1, level1));
        onCall.save(new OnCall(2, level2and3));
        onCall.save(new OnCall(3, level2and3));
    }

    private String onCallFor(int level) { return onCall.findById(level).map(OnCall::getUsername).orElse(null); }

    private Incident find(Long id) {
        return incidents.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Incident not found"));
    }

    private Incident active(Long id) {
        Incident i = find(id);
        if (!ACTIVE.contains(i.getStatus())) throw new ResponseStatusException(HttpStatus.CONFLICT, "Incident is already resolved");
        return i;
    }

    private void log(Incident i, String user, String kind, String text) { events.save(new IncidentEvent(i.getId(), user, kind, text)); }
}
