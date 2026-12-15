package com.cybershield.incident;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Incident tracking for both roles; only ADMIN changes the on-call rota. */
@RestController
@RequestMapping("/api/incidents")
public class IncidentController {

    public record OpenRequest(@NotBlank @Size(max = 150) String title, @Size(max = 1000) String description,
                              @NotBlank @Pattern(regexp = "INFRA|BACKUP|ALERT|MANUAL") String source,
                              @Size(max = 100) String sourceRef, @NotNull Incident.Priority priority) { }
    public record TextRequest(@NotBlank @Size(max = 1000) String text) { }
    public record OnCallRequest(@NotBlank @Size(max = 50) String username, @NotBlank @Size(max = 300) String reason) { }

    private final IncidentService service;

    public IncidentController(IncidentService service) { this.service = service; }

    @GetMapping
    public List<Incident> list() { return service.list(); }

    @GetMapping("/{id}")
    public IncidentService.Detail get(@PathVariable Long id) { return service.get(id); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Incident open(@Valid @RequestBody OpenRequest req, Authentication auth) { return service.open(req, auth.getName()); }

    @PostMapping("/{id}/ack")
    public Incident ack(@PathVariable Long id, Authentication auth) { return service.acknowledge(id, auth.getName()); }

    @PostMapping("/{id}/notes")
    public Incident note(@PathVariable Long id, @Valid @RequestBody TextRequest req, Authentication auth) {
        return service.note(id, req.text(), auth.getName());
    }

    @PostMapping("/{id}/escalate")
    public Incident escalate(@PathVariable Long id, @Valid @RequestBody TextRequest req, Authentication auth) {
        return service.escalate(id, req.text(), auth.getName());
    }

    @PostMapping("/{id}/resolve")
    public Incident resolve(@PathVariable Long id, @Valid @RequestBody TextRequest req, Authentication auth) {
        return service.resolve(id, req.text(), auth.getName());
    }

    @GetMapping("/on-call")
    public List<OnCall> rota() { return service.rota(); }

    @PutMapping("/on-call/{level}")
    @PreAuthorize("hasRole('ADMIN')")
    public OnCall setOnCall(@PathVariable int level, @Valid @RequestBody OnCallRequest req, Authentication auth) {
        return service.setOnCall(level, req.username(), req.reason(), auth.getName());
    }
}
